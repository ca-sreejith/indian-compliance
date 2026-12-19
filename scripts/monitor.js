import {readFile, writeFile, rename} from 'node:fs/promises';
import {sources, collect, mergeArticles} from './sources.js';

const feedPath = new URL('../site/data/feed.json',import.meta.url);
const existing = JSON.parse(await readFile(feedPath,'utf8'));
const timestamp = new Date();
const results = [];
for (const source of sources) {
  const result = await collect(source,existing.sources.find(item=>item.id===source.id),{now:timestamp});
  results.push(result);
  console.log(result.status.label + ': ' + (result.status.paused ? 'Paused; no request attempted' : result.status.error ?? result.articles.length+' entries fetched'));
}
const items = mergeArticles(existing.items,results.flatMap(result=>result.articles),timestamp.toISOString());
const state = {schemaVersion:1,sources:results.map(result=>result.status),items};
const temporary = new URL(feedPath.href+'.tmp');
await writeFile(temporary,JSON.stringify(state,null,2)+'\n');
await rename(temporary,feedPath);
