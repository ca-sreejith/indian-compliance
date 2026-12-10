import {SaxesParser} from 'saxes';
import {createHash} from 'node:crypto';
import {validDate} from '../site/engine.js';

export const sources = [
  {id:'rbi-notifications',label:'RBI notifications',type:'Notification',authority:'Reserve Bank of India',url:'https://rbi.org.in/notifications_rss.xml'},
  {id:'rbi-press',label:'RBI press releases',type:'Press release',authority:'Reserve Bank of India',url:'https://rbi.org.in/pressreleases_rss.xml'},
  {id:'sebi-publications',label:'SEBI circulars and press releases',authority:'Securities and Exchange Board of India',url:'https://www.sebi.gov.in/sebirss.xml'},
  {"id":"cbdt-circulars","label":"CBDT circulars","type":"Circular","authority":"Central Board of Direct Taxes","url":"https://wm.incometaxindia.gov.in/circular-rss-feed/-/asset_publisher/bxhj/rss"},
  {"id":"cbdt-notifications","label":"CBDT notifications","type":"Notification","authority":"Central Board of Direct Taxes","url":"https://wm.incometaxindia.gov.in/notification-rss-feed/-/asset_publisher/bxhj/rss"},
  {"id":"cbdt-press","label":"Income Tax Department press releases","type":"Press release","authority":"Central Board of Direct Taxes","url":"https://www.incometaxindia.gov.in/press-release-rss-feed/-/asset_publisher/bxhj/rss"}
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

function candidate(title) {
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
            retrievedAt,type,number,candidate:candidate(title),corrections:[]});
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
  const items = new Map(previous.map(item=>[item.id,item]));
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

export async function readFeed(url, fetcher = fetch) {
  const response = await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(20_000),
    headers:{accept:'application/rss+xml, application/xml, text/xml'}});
  if (!response.ok) throw new Error('HTTP '+response.status);
  if (!response.body) throw new Error('Empty response');
  let size = 0;
  const decoder = new TextDecoder(), chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 10_000_000) throw new Error('Feed exceeds size limit');
    chunks.push(decoder.decode(chunk,{stream:true}));
  }
  return chunks.join('')+decoder.decode();
}

export async function collect(source, previous, {read = readFeed, now = new Date(), pause = ms => new Promise(resolve => setTimeout(resolve,ms))} = {}) {
  const lastAttempt = now.toISOString();
  let error;
  for(let attempt=0;attempt<3;attempt++){
    try{
      const result = parseFeed(await read(source.url),source,lastAttempt);
      return {status:{id:source.id,label:source.label,lastAttempt,lastSuccess:lastAttempt,
        error:result.invalid ? result.invalid+' entries could not be verified and were withheld.' : null,
        failureCount:0},articles:result.articles};
    }catch(cause){
      error = /^HTTP \d{3}$/.test(cause.message) ? cause.message : 'Fetch or validation failed';
      if (attempt<2) await pause(1000 * 2**attempt);
    }
  }
  return {status:{id:source.id,label:source.label,lastAttempt,lastSuccess:previous?.lastSuccess ?? null,
    error,failureCount:(previous?.failureCount ?? 0)+1},articles:[]};
}
