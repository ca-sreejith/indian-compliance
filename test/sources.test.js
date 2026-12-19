import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collect,mergeArticles,officialDocument,parseFeed,readFeed,sources} from '../scripts/sources.js';

const time='2026-12-05T00:00:00.000Z', source=sources[0];
// Test-only feed payloads. These notices do not exist.
const item=(title,link='https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=123&amp;Mode=0',description='')=>
  '<item><title>'+title+'</title><description><![CDATA['+description+']]></description><link>'+link+'</link><pubDate>Fri, 04 Dec 2026 17:40:00</pubDate></item>';
const rss=(...items)=>'<rss><channel>'+items.join('')+'</channel></rss>';

test('parses plain metadata, preserves publication calendar date, detects proposal and withholding',()=>{
  const feed = rss(item('<![CDATA[<b>Draft deadline extension</b>]]>',undefined,'<p>RBI/2026-27/123</p>'),
    item('Do not publish','https://rbi.org.in.example.com/scripts/NotificationUser.aspx?Id=123'));
  const {articles:[article],invalid}=parseFeed(feed,source,time);
  assert.equal(article.title,'Draft deadline extension');
  assert.equal(article.date,'2026-12-04');
  assert.equal(article.number,'RBI/2026-27/123');
  assert.equal(article.candidate,'Possible proposal');
  assert.equal(invalid,1);
});
test('rejects spoofed lookalikes, credentials, arbitrary paths, XML entities and empty extraction',()=>{
  for(const link of ['https://x@rbi.org.in/scripts/NotificationUser.aspx?Id=2','https://rbi.org.in/home',
    'http://rbi.org.in/scripts/NotificationUser.aspx?Id=2','https://rbi.org.in.example.com/scripts/NotificationUser.aspx?Id=2']){
    assert.throws(()=>officialDocument(link));
  }
  for(const input of ['<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+rss(),'<!doctype html><html></html>',rss()]){
    assert.throws(()=>parseFeed(input,source,time));
  }
});
test('canonical duplicates collapse, richer duplicate wins, and corrections are stable',()=>{
  const initial=parseFeed(rss(item('Test title'),item('Test title',undefined,'<b>RBI/2026-27/123</b>')),source,time).articles;
  const previous=mergeArticles([],initial,time);
  assert.equal(previous.length,1);
  assert.equal(previous[0].number,'RBI/2026-27/123');
  assert.deepEqual(mergeArticles(previous,initial,time),previous);
  const current=mergeArticles(previous,parseFeed(rss(item('Test correction')),source,time).articles,time);
  assert.equal(current[0].corrections[0].title,'Test title');
  assert.equal(current[0].number,previous[0].number);
});
test('failed retrieval retries with backoff and keeps last successful check',async()=>{
  let count=0;
  const pauses=[];
  const result=await collect(source,{lastSuccess:time,failureCount:2},{now:new Date('2026-12-05T03:00:00Z'),
    read:async()=>{count++;throw new Error('HTTP 503');},pause:async ms=>pauses.push(ms)});
  assert.equal(count,3);
  assert.deepEqual(pauses,[1000,2000]);
  assert.equal(result.status.lastSuccess,time);
  assert.equal(result.status.failureCount,3);
  assert.deepEqual(result.articles,[]);
});
test('fetch rejects HTTP error and requests no redirects',async()=>{
  await assert.rejects(readFeed(source.url,async (url,options)=>{
    assert.equal(url,source.url);
    assert.equal(options.redirect,'manual');
    return new Response('unavailable',{status:403});
  }),/HTTP 403/);
});

test('SEBI adapter keeps regulatory releases and excludes enforcement and malformed attachment entries',()=>{
  const links=[
    'https://www.sebi.gov.in/legal/circulars/dec-2026/test-only_123.html',
    'https://www.sebi.gov.in/enforcement/recovery-proceedings/dec-2026/test-only_124.html',
    'https://www.sebi.gov.in/https://www.sebi.gov.in/sebi_data/attachdocs/test-only.pdf'
  ];
  const input=rss(...links.map(link=>item('Test-only notice',link))).replaceAll('Fri, 04 Dec 2026 17:40:00','04 Dec, 2026 +0530');
  const result=parseFeed(input,sources[2],time);
  assert.equal(result.invalid,0);
  assert.deepEqual(result.articles.map(article=>[article.id,article.type,article.date]),[['sebi-123','Circular','2026-12-04']]);
});


test('CBDT adapter accepts official content but rejects cross-authority and arbitrary links',()=>{
 const cbdt=sources.find(s=>s.id==='cbdt-circulars');
 const link='https://www.incometaxindia.gov.in/w/test-only-circular';
 const parsed=parseFeed(rss(item('Extension of filing deadline (test-only)',link)),cbdt,time);
 assert.equal(parsed.articles[0].authority,'Central Board of Direct Taxes');assert.match(parsed.articles[0].id,/^cbdt-[a-f0-9]{32}$/);assert.equal(parsed.articles[0].candidate,'Possible timing change');
 assert.deepEqual(officialDocument(parsed.articles[0].url),{id:parsed.articles[0].id,url:parsed.articles[0].url});
 assert.throws(()=>parseFeed(rss(item('Wrong authority',link)),source,time));
 for(const url of ['https://www.incometaxindia.gov.in.evil.test/w/test-only','https://www.incometaxindia.gov.in/home','https://www.incometaxindia.gov.in/w/../home'])assert.throws(()=>officialDocument(url));
});


test('CBDT canonical document path includes notice-number year and punctuation',()=>{
 for(const url of ['https://wm.incometaxindia.gov.in/w/notification-no.-47/2026-f.-no.-370142/7/2026-tpl-/-g.s.r.-228-e-','https://www.incometaxindia.gov.in/w/circular-no.-7/2026-extension-of-timelines-for-filing-of-various-reports-of-audit-and-income-tax-returns-itrs-for-the-assessment-year-2026-27']){const result=officialDocument(url);assert.ok(result.id.startsWith('cbdt-'));assert.equal(result.url,url);}
});

test('all CBDT subscription URLs use the published wm host',()=>{
  const cbdt=sources.filter(s=>s.id.startsWith('cbdt-'));
  assert.equal(cbdt.length,3);
  for(const s of cbdt) assert.equal(new URL(s.url).hostname,'wm.incometaxindia.gov.in');
});
test('redirect diagnostic never follows or discloses the raw destination',async()=>{
  let calls=0;
  await assert.rejects(readFeed(source.url,async(url,options)=>{
    calls++;
    assert.equal(options.redirect,'manual');
    return new Response(null,{status:302,headers:{location:'https://untrusted.example/private?token=secret'}});
  }),{message:'HTTP 302 redirect blocked (different host)'});
  assert.equal(calls,1);
});
test('network diagnostics use bounded known codes and no raw messages',async()=>{
  await assert.rejects(readFeed(source.url,async()=>{
    throw new TypeError('private response body',{cause:{code:'ENOTFOUND'}});
  }),{message:'Network or TLS failure (ENOTFOUND)'});
  await assert.rejects(readFeed(source.url,async()=>{
    throw new Error('private response body');
  }),{message:'Network request failed'});
});
test('invalid RSS and malformed XML are distinguishable without leaking response text',async()=>{
  const options={now:new Date(time),pause:async()=>{}};
  for(const [payload,expected] of [
    ['<html>private challenge</html>','No valid announcements parsed (HTTP 200; content type HTML)'],
    ['<rss><channel>private','XML parsing failed (HTTP 200; content type HTML)'],
    ['<!DOCTYPE rss><rss/>','Forbidden XML document type (HTTP 200; content type HTML)']
  ]){
    const result=await collect(source,{lastSuccess:time,failureCount:2},{...options,
      read:(url,report)=>readFeed(url,async()=>new Response(payload,{headers:{'content-type':'text/html'}}),report)});
    assert.equal(result.status.error,expected);
    assert.equal(result.status.failureCount,3);
    assert.equal(result.status.lastSuccess,time);
    assert.deepEqual(result.articles,[]);
  }
});


test('RBI bank-specific supervisory period extensions are not calendar candidates',()=>{
  const bank='Directions under Section 35A read with Section 56 of the Banking Regulation Act, 1949 – Test-only Co-operative Bank Ltd. – Extension of period';
  const rbi=sources.find(s=>s.id==='rbi-press');
  const testLink='https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=123';
  const [notice]=parseFeed(rss(item(bank,testLink)),rbi,time).articles;
  assert.equal(notice.candidate,null);
  assert.equal(parseFeed(rss(item('Extension of deadline for submission of reports',testLink)),rbi,time).articles[0].candidate,'Possible timing change');
  assert.equal(parseFeed(rss(item('Extension of period for filing returns',testLink)),rbi,time).articles[0].candidate,'Possible timing change');
  const old={...notice,candidate:'Possible timing change'};
  assert.deepEqual(mergeArticles([old],[],time),[notice]);
  assert.deepEqual(mergeArticles([old],[notice],time),[notice]);
});

test('CBDT RSS redirects may relocate the exact advertised feed once to an official host',async()=>{
  const cbdt=sources.find(s=>s.id==='cbdt-circulars'), endpoint=new URL(cbdt.url);
  const target='https://www.incometaxindia.gov.in/en'+endpoint.pathname;
  const seen=[];
  const payload=rss(item('Test-only notification','https://www.incometaxindia.gov.in/w/test-only'));
  const xml=await readFeed(cbdt.url,async(url,options)=>{
    seen.push(url);
    assert.equal(options.redirect,'manual');
    return url===cbdt.url ? new Response(null,{status:302,headers:{location:target}}) :
      new Response(payload,{headers:{'content-type':'application/rss+xml'}});
  });
  assert.deepEqual(seen,[cbdt.url,target]);
  assert.equal(parseFeed(xml,cbdt,time).articles.length,1);
});

test('CBDT RSS redirect never follows authentication, different feeds, unrelated paths or a second redirect',async()=>{
  const cbdt=sources.find(s=>s.id==='cbdt-circulars'), endpoint=new URL(cbdt.url);
  const valid='https://www.incometaxindia.gov.in'+endpoint.pathname;
  for(const location of [
    'https://www.incometaxindia.gov.in/login','https://www.incometaxindia.gov.in/',
    valid+'?token=secret',valid+'#fragment','https://www.incometaxindia.gov.in.evil.test'+endpoint.pathname,
    valid.replace('circular-rss-feed','notification-rss-feed'),
    valid.replace('https://','http://'),valid.replace('https://','https://x@')
  ]){
    let count=0;
    await assert.rejects(readFeed(cbdt.url,async()=>{count++;return new Response(null,{status:302,headers:{location}});}),/redirect blocked/);
    assert.equal(count,1);
  }
  let count=0;
  await assert.rejects(readFeed(cbdt.url,async()=>{count++;return new Response(null,{status:302,headers:{location:valid}});}),/redirect blocked/);
  assert.equal(count,2);
});


test('CBDT redirect diagnostics reveal no query values or unrecognised sensitive path segments',async()=>{
  const cbdt=sources.find(s=>s.id==='cbdt-circulars');
  for (const path of ['/arbitrary-sensitive-value/test-secret','/web/guest?token=private-secret']) {
    await assert.rejects(readFeed(cbdt.url,async()=>new Response(null,{status:302,headers:{location:'https://www.incometaxindia.gov.in'+path}})),error=>{
      assert.match(error.message,/redirect blocked/);
      assert.doesNotMatch(error.message,/arbitrary-sensitive-value|test-secret|private-secret/);
      return true;
    });
  }
});


test('ordinary CBDT feed relocation with duplicate separators stays on the exact equivalent path',async()=>{
  const cbdt=sources.find(s=>s.id==='cbdt-notifications'), endpoint=new URL(cbdt.url);
  const target='https://www.incometaxindia.gov.in/'+endpoint.pathname;
  const seen=[];
  await readFeed(cbdt.url,async url=>{
    seen.push(url);
    return url===cbdt.url?new Response(null,{status:302,headers:{location:target}}):new Response('<rss/>');
  });
  assert.deepEqual(seen,[cbdt.url,target]);
});


test('paused CBDT sources make no network calls and preserve history without pretending success',async()=>{
  for(const cbdt of sources.filter(s=>s.id.startsWith('cbdt-'))){
    const prior={lastAttempt:time,lastSuccess:null,error:'HTTP 403',failureCount:24};
    const result=await collect(cbdt,prior,{now:new Date('2026-12-19T06:00:00Z'),read:async()=>assert.fail('Paused source was fetched'),pause:async()=>assert.fail('Paused source retried')});
    assert.equal(result.status.paused,true);assert.match(result.status.pauseReason,/paused/i);
    for(const key of Object.keys(prior))assert.equal(result.status[key],prior[key]);
    assert.deepEqual(result.articles,[]);
    const fresh=await collect(cbdt,undefined,{read:async()=>assert.fail('Paused source was fetched')});
    assert.equal(fresh.status.lastAttempt,null);assert.equal(fresh.status.lastSuccess,null);
  }
});
