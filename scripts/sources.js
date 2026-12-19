import {SaxesParser} from 'saxes';
import {createHash} from 'node:crypto';
import {validDate, sourcePauseReason} from '../site/engine.js';

export const sources = [
  {id:'rbi-notifications',label:'RBI notifications',type:'Notification',authority:'Reserve Bank of India',url:'https://rbi.org.in/notifications_rss.xml'},
  {id:'rbi-press',label:'RBI press releases',type:'Press release',authority:'Reserve Bank of India',url:'https://rbi.org.in/pressreleases_rss.xml'},
  {id:'sebi-publications',label:'SEBI circulars and press releases',authority:'Securities and Exchange Board of India',url:'https://www.sebi.gov.in/sebirss.xml'},
  {"id":"cbdt-circulars","label":"CBDT circulars","type":"Circular","authority":"Central Board of Direct Taxes","url":"https://wm.incometaxindia.gov.in/circular-rss-feed/-/asset_publisher/bxhj/rss"},
  {"id":"cbdt-notifications","label":"CBDT notifications","type":"Notification","authority":"Central Board of Direct Taxes","url":"https://wm.incometaxindia.gov.in/notification-rss-feed/-/asset_publisher/bxhj/rss"},
  {"id":"cbdt-press","label":"Income Tax Department press releases","type":"Press release","authority":"Central Board of Direct Taxes","url":"https://wm.incometaxindia.gov.in/press-release-rss-feed/-/asset_publisher/bxhj/rss"}
];
export function officialDocument(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('Invalid document URL');
  if (['www.incometaxindia.gov.in','incometaxindia.gov.in','wm.incometaxindia.gov.in','wmstatic-prd.incometaxindia.gov.in'].includes(url.hostname)) {
    const path=url.pathname;
    // Allow official content entries and individual document URLs only; never follow arbitrary links.
    if(!/^\/(?:en\/|web\/guest\/)?w\/[a-z0-9_.%-]+(?:\/[a-z0-9_.%-]+)*\/?$/i.test(path)&&!/^\/documents\/(?:d\/guest\/[a-z0-9_-]+|\d+\/\d+\/[a-z0-9_.%-]+\/[a-f0-9-]+)\/?$/i.test(path)&&!/^\/(?:en\/)?(?:circular|notification|press-release)-rss-feed\/-\/asset_publisher\/[a-z0-9]+\/content\/[a-z0-9_-]+\/?$/i.test(path))throw new Error('Unrecognised CBDT document link');
    const canonical=url.origin+path.replace(/\/$/,'');
    return {id:'cbdt-'+createHash('sha256').update(canonical).digest('hex').slice(0,32),url:canonical};
  }
  if (url.hostname === 'www.sebi.gov.in') {
    const match = /^\/(legal\/(?:master-circulars|circulars|regulations)|media-and-notifications\/press-releases)\/[a-z]{3}-\d{4}\/[a-z0-9_-]+_(\d+)\.html$/.exec(url.pathname);
    if (!match) throw new Error('Unrecognised SEBI document link');
    return {id:'sebi-'+match[2],url:url.origin+url.pathname};
  }
  if (!['www.rbi.org.in','rbi.org.in'].includes(url.hostname)) throw new Error('Invalid document host');
  const path = url.pathname.toLowerCase();
  const key = path === '/scripts/notificationuser.aspx' ? 'id' :
    path === '/scripts/bs_pressreleasedisplay.aspx' ? 'prid' : null;
  const id = [...url.searchParams].find(([name]) => name.toLowerCase() === key)?.[1];
  if (!key || !/^\d+$/.test(id ?? '')) throw new Error('Unrecognised document link');
  const canonical = key === 'id' ? 'NotificationUser.aspx?Id=' : 'BS_PressReleaseDisplay.aspx?prid=';
  return {id:'rbi-'+key+'-'+id, url:'https://www.rbi.org.in/scripts/'+canonical+id};
}

function publicationDate(value) {
  const parsed = /^(?:[A-Za-z]{3},\s*)?(\d{1,2}) ([A-Za-z]{3}),? (\d{4})(?:\s|$)/.exec(value);
  if (!parsed) throw new Error('Unrecognised publication date');
  const [,date,month,year] = parsed;
  const index = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(month);
  const iso = year+'-'+String(index+1).padStart(2,'0')+'-'+date.padStart(2,'0');
  if (!validDate(iso)) throw new Error('Invalid publication date');
  return iso;
}

// Narrowly exclude extensions of individual RBI supervisory directives, not filing deadlines.
// Preserve all ambiguous or explicitly compliance-related notices for review.
function supervisoryExtension(title, authority) {
  return authority === 'Reserve Bank of India' &&
    /^Directions\s+under\s+Section\s+35A\s+read\s+with\s+Section\s+56\s+of\s+the\s+Banking\s+Regulation\s+Act,?\s+1949\b/i.test(title) &&
    /\bextension\s+of\s+period\s*$/i.test(title) &&
    !/\b(?:filing|furnishing|submission|reporting|payment|return|deadline|due date|last date|fee|penalt\w*)\b/i.test(title);
}
function candidate(title, authority) {
  if (supervisoryExtension(title, authority)) return null;
  if (!/\b(exten(?:d\w*|sion)|waiv\w*|relax\w*|due date|last date|deadline)\b/i.test(title)) return null;
  if (/\b(draft|propos\w*|consultation)\b/i.test(title)) return 'Possible proposal';
  if (/\b(fee|penalt\w*|waiv\w*)\b/i.test(title)) return 'Possible waiver or fee relief';
  return 'Possible timing change';
}

export function parseFeed(xml, source, retrievedAt) {
  const parser = new SaxesParser();
  const path = [];
  const articles = [];
  let fields, channel = false, invalid = 0, excluded = 0;
  parser.on('doctype', () => { throw new Error('DOCTYPE is forbidden'); });
  parser.on('opentag', ({name}) => {
    path.push(name);
    if (path.join('/') === 'rss/channel') channel = true;
    if (path.join('/') === 'rss/channel/item') fields = {};
  });
  const append = text => {
    if (!fields || path.length !== 4) return;
    const key = path.at(-1);
    if (['title','pubDate','link','description'].includes(key)) fields[key] = (fields[key] ?? '')+text;
  };
  parser.on('text',append);
  parser.on('cdata',append);
  parser.on('closetag', () => {
    if (path.join('/') === 'rss/channel/item') {
      try {
        const href = fields.link?.trim();
        const sebi = source.id === 'sebi-publications';
        const outsideScope = sebi && /^https:\/\/www\.sebi\.gov\.in\/(?:enforcement\/|https:\/\/www\.sebi\.gov\.in\/sebi_data\/attachdocs\/)/.test(href);
        if (outsideScope) {
          excluded++;
        } else {
          const document = officialDocument(href);
          const expected=sebi?'sebi-':source.id.startsWith('cbdt-')?'cbdt-':'rbi-';
          if (!document.id.startsWith(expected)) throw new Error('Feed authority mismatch');
          const title = fields.title?.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
          if (!title || title.length > 1000 || /\b[A-Z]{5}\d{4}[A-Z]\b/i.test(title+' '+href)) {
            throw new Error('Invalid or unsupported title');
          }
          const number = fields.description?.match(/^\s*(?:<[^>]*>\s*)*(RBI\/\d{4}-\d{2}\/\d+)\b/)?.[1] ?? null;
          const type = source.type ?? (document.url.includes('/press-releases/') ? 'Press release' :
            document.url.includes('/regulations/') ? 'Regulation' : 'Circular');
          articles.push({...document,authority:source.authority,title,date:publicationDate(fields.pubDate?.trim()),
            retrievedAt,type,number,candidate:candidate(title,source.authority),corrections:[]});
        }
      } catch { invalid++; }
      fields = undefined;
    }
    path.pop();
  });
  parser.write(xml).close();
  if (!channel || (!articles.length && (!excluded || invalid))) throw new Error('No valid announcements parsed');
  return {articles, invalid};
}

export function mergeArticles(previous, incoming, timestamp) {
  // Reclassify already archived false positives without inventing corrections or
  // changing their original title, evidence, retrieval date or history.
  const items = new Map(previous.map(item=>[item.id,
    supervisoryExtension(item.title,item.authority) && item.candidate ? {...item,candidate:null} : item]));
  const batch = new Map();
  for (const item of incoming) {
    const first = batch.get(item.id);
    if (!first || (!first.number && item.number)) batch.set(item.id,item);
  }
  for (const item of batch.values()) {
    const old = items.get(item.id);
    if (!old) {items.set(item.id,item);continue;}
    const next = {...item,number:item.number ?? old.number,corrections:old.corrections};
    if (['title','date','number','type'].some(key=>old[key]!==next[key])) {
      next.corrections = [...old.corrections,{title:old.title,date:old.date,number:old.number,
        type:old.type,replacedAt:timestamp}];
      items.set(item.id,next);
    }
  }
  return [...items.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}

// Publish bounded diagnostic categories, never raw response bodies or exceptions.
class FeedFailure extends Error {}
function transportFailure(cause) {
  const code=cause?.cause?.code ?? cause?.code;
  if (cause?.name === 'TimeoutError' || cause?.name === 'AbortError') return 'Request timed out or aborted';
  const known=['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','ERR_TLS_CERT_ALTNAME_INVALID'];
  return known.includes(code) ? 'Network or TLS failure ('+code+')' : 'Network request failed';
}

function contentKind(response) {
  const type=(response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type === 'text/html') return 'HTML';
  if (['application/rss+xml','application/atom+xml','application/xml','text/xml'].includes(type)) return 'XML';
  if (type === 'text/plain') return 'plain text';
  return type ? 'other' : 'missing';
}

function redirectKind(url, location) {
  if (!location) return 'missing destination';
  try {
    const target=new URL(location,url);
    if (target.protocol !== 'https:' || target.username || target.password || target.port) return 'unsafe destination';
    if (['www.incometaxindia.gov.in','incometaxindia.gov.in','wm.incometaxindia.gov.in','wmstatic-prd.incometaxindia.gov.in'].includes(target.hostname)) {
      if (/^\/(?:en\/?|web\/guest\/?|home\/?|)$/i.test(target.pathname)) return 'CBDT landing page';
      if (/login|sign.?in|auth|challenge|captcha/i.test(target.pathname)) return 'CBDT authentication or challenge path';
      if (target.search || target.hash) return 'CBDT URL with query or fragment';
      // Report only known static path components; never expose arbitrary path
      // strings, tokens, queries, fragments or raw Location headers.
      const allowed = new Set(['en','web','guest','group','public','portal','c','o','rss','rss-feed','circular-rss-feed',
        'notification-rss-feed','press-release-rss-feed','-','asset_publisher','bxhj','home','tax-feeds','circulars','notifications','press-release']);
      const path = target.pathname.split('/').filter(Boolean).slice(0,12).map(part=>allowed.has(part)?part:'[redacted]').join('/');
      return 'CBDT host, unrecognised or repeated feed path ('+target.hostname+' /'+path+(target.pathname.includes('//')?'; duplicated separators':'')+')';
    }
    if (target.hostname === new URL(url).hostname) return 'same host';
    return 'different host';
  } catch { return 'invalid destination'; }
}

// Permit only a single ordinary redirect for a documented CBDT subscription
// endpoint, to the identical RSS resource on an explicitly official host.
// Never follow login, challenge, homepage, query-bearing or unrelated redirects.
function cbdtFeedRedirect(url, location) {
  try {
    const origin = new URL(url), target = new URL(location, origin);
    if (!location || !sources.some(source=>source.id.startsWith('cbdt-') && source.url === origin.href)) return null;
    if (target.protocol !== 'https:' || target.username || target.password || target.port || target.search || target.hash) return null;
    if (!['www.incometaxindia.gov.in','incometaxindia.gov.in','wm.incometaxindia.gov.in'].includes(target.hostname)) return null;
    // The publisher may emit duplicated slash separators. Compare only the
    // normalized path, while fetching the exact Location from the official host.
    const normalized = target.pathname.replace(/\/{2,}/g,'/').replace(/^\/(?:en\/|web\/guest\/)/, '/').replace(/\/$/, '');
    if (normalized !== origin.pathname || target.href === origin.href) return null;
    return target.href;
  } catch { return null; }
}

export async function readFeed(url, fetcher = fetch, onResponse = () => {}) {
  let response, relocated=false;
  try {
    // Inspect redirect metadata; follow only one exact, allowlisted CBDT RSS relocation.
    const options = {redirect:'manual',signal:AbortSignal.timeout(20_000),
      headers:{accept:'application/rss+xml, application/xml, text/xml'}};
    response = await fetcher(url,options);
    if ([301,302,307,308].includes(response.status)) {
      const next = cbdtFeedRedirect(url,response.headers.get('location'));
      if (next) {
        await response.body?.cancel();
        url = next;
        relocated = true;
        response = await fetcher(url,options);
      }
    }
  } catch(cause) { throw new FeedFailure(transportFailure(cause)); }
  onResponse('HTTP '+response.status+'; content type '+contentKind(response)+(relocated?'; after one approved RSS relocation':''));
  if ([301,302,303,307,308].includes(response.status)) {
    throw new FeedFailure('HTTP '+response.status+' redirect blocked ('+redirectKind(url,response.headers.get('location'))+')');
  }
  if (!response.ok) throw new FeedFailure('HTTP '+response.status);
  if (!response.body) throw new FeedFailure('Empty response');
  let size = 0;
  const decoder = new TextDecoder(), chunks = [];
  try {
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 10_000_000) throw new FeedFailure('Feed exceeds size limit');
      chunks.push(decoder.decode(chunk,{stream:true}));
    }
  } catch(cause) {
    if (cause instanceof FeedFailure) throw cause;
    throw new FeedFailure('Response body read failed: '+transportFailure(cause));
  }
  return chunks.join('')+decoder.decode();
}

export async function collect(source, previous, {read = (url, report) => readFeed(url,fetch,report), now = new Date(), pause = ms => new Promise(resolve => setTimeout(resolve,ms))} = {}) {
  const pauseReason = sourcePauseReason(source.id);
  if (pauseReason) return {status:{id:source.id,label:source.label,paused:true,pauseReason,
    lastAttempt:previous?.lastAttempt ?? null,lastSuccess:previous?.lastSuccess ?? null,
    error:previous?.error ?? null,failureCount:previous?.failureCount ?? 0},articles:[]};
  const lastAttempt = now.toISOString();
  let error;
  for(let attempt=0;attempt<3;attempt++){
    let phase='fetch', responseInfo='';
    try{
      const xml=await read(source.url, info => {responseInfo=info;});
      phase='parse';
      const result = parseFeed(xml,source,lastAttempt);
      return {status:{id:source.id,label:source.label,lastAttempt,lastSuccess:lastAttempt,
        error:result.invalid ? result.invalid+' entries could not be verified and were withheld.' : null,
        failureCount:0},articles:result.articles};
    }catch(cause){
      if (phase === 'parse') {
        const reason=cause?.message === 'No valid announcements parsed' ? 'No valid announcements parsed' :
          cause?.message === 'DOCTYPE is forbidden' ? 'Forbidden XML document type' : 'XML parsing failed';
        error=reason+(responseInfo ? ' ('+responseInfo+')' : '');
      } else {
        error=cause instanceof FeedFailure || /^HTTP \d{3}$/.test(cause?.message ?? '') ? cause.message : transportFailure(cause);
        if (responseInfo) error+=' ('+responseInfo+')';
      }
      if (attempt<2) await pause(1000 * 2**attempt);
    }
  }
  return {status:{id:source.id,label:source.label,lastAttempt,lastSuccess:previous?.lastSuccess ?? null,
    error,failureCount:(previous?.failureCount ?? 0)+1},articles:[]};
}
