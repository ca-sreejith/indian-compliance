import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validDate, sourcePauseReason} from '../site/engine.js';
import {officialDocument,sources} from './sources.js';

const read = async path => JSON.parse(await readFile(new URL('../site/data/'+path,import.meta.url)));
const data=await read('rules.json'), feed=await read('feed.json');
const string = value => typeof value==='string' && value.trim().length>0;
const unique = values => values.length===new Set(values).size;
const instant = value => typeof value==='string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value;
function official(value) {
  const url=new URL(value);
  assert.equal(url.protocol,'https:');
  assert.ok(!url.username&&!url.password&&!url.port);
  assert.match(url.hostname,/(^|\.)(gov\.in|nic\.in|rbi\.org\.in)$/);
}
assert.equal(data.schemaVersion,1);
assert.equal(feed.schemaVersion,1);
assert.ok(data.rules.length>0 && unique(data.rules.map(rule=>rule.id)));
assert.ok(data.industries.every(string) && unique(data.industries));
for(const row of data.coverage) assert.ok(row.length===4 && row.every(string));
for(const rule of data.rules){
  for(const key of ['id','title','authority','law','reference','purpose','conditions','rationale','scope']){
    assert.ok(string(rule[key]),rule.id+': '+key);
  }
  assert.match(rule.id,/^[a-z0-9-]+$/);
  assert.ok(string(rule.appliesTo),rule.id+': appliesTo');
  assert.ok(rule.reviewer===null||string(rule.reviewer));
  assert.ok(rule.reviewedOn===null||validDate(rule.reviewedOn));
  assert.ok(rule.status!=='reviewed'||(rule.reviewer&&rule.reviewedOn));
  assert.ok(Array.isArray(rule.related)&&unique(rule.related)&&rule.related.every(id=>id!==rule.id&&data.rules.some(r=>r.id===id)));
  for(const key of ['lateFee','tip','preparation'])assert.ok(rule[key]===null||string(rule[key]));
  assert.ok(['common','specialised','pending'].includes(rule.classification));
  assert.ok(['agent-checked','reviewed','pending'].includes(rule.status));
  for(const key of ['form','state','documents','consequences','portal']) assert.ok(rule[key]===null || string(rule[key]));
  for(const key of ['effectiveFrom','retrievedOn','verifiedOn']) assert.ok(validDate(rule[key]),rule.id+': '+key);
  assert.ok(rule.retrievedOn<=rule.verifiedOn);
  assert.ok(rule.effectiveTo===null || validDate(rule.effectiveTo) && rule.effectiveTo>=rule.effectiveFrom);
  assert.ok(rule.sources.length>0 && rule.industries.every(value=>data.industries.includes(value)));
  rule.sources.forEach(official);
  if(rule.portal)official(rule.portal);
  assert.ok(rule.entities.every(string) && rule.registrations.every(string));
  for(const key of ['legalEffectiveFrom','legalEffectiveTo'])assert.ok(rule[key]===null||validDate(rule[key]));
  assert.ok(rule.requires && !Array.isArray(rule.requires) && typeof rule.requires==='object');
  assert.ok(Object.values(rule.requires).every(value=>typeof value==='boolean'||string(value)));
  const formula=rule.formula;
  assert.ok(['monthly','quarterly','annual','event','continuous'].includes(formula.kind));
  if(['monthly','quarterly'].includes(formula.kind))assert.ok(Number.isInteger(formula.day)&&formula.day>=1&&formula.day<=(formula.kind==='quarterly'||formula.offsetDays!==undefined?31:28));
  if(formula.offsetMonths!==undefined)assert.ok(formula.kind==='quarterly'&&Number.isInteger(formula.offsetMonths)&&formula.offsetMonths>=1&&formula.offsetMonths<=12);
  if(formula.marchOffsetMonths!==undefined)assert.ok(formula.kind==='quarterly'&&Number.isInteger(formula.marchOffsetMonths)&&formula.marchOffsetMonths>=1&&formula.marchOffsetMonths<=12);
  if(formula.kind==='monthly'&&formula.offsetDays!==undefined)assert.ok(Number.isInteger(formula.offsetDays)&&formula.offsetDays>=1&&formula.offsetDays<=60);
  if(formula.months!==undefined && formula.kind!=='event')assert.ok(formula.kind==='monthly'&&Array.isArray(formula.months)&&formula.months.length>0&&unique(formula.months)&&formula.months.every(m=>Number.isInteger(m)&&m>=1&&m<=12));
  if(formula.kind==='annual'){
    assert.ok(['financial-year','calendar-year','tax-year'].includes(formula.basis));
    assert.ok(Number.isInteger(formula.anchorMonth)&&formula.anchorMonth>=1&&formula.anchorMonth<=12);
    if(formula.offsetDays===undefined){
      assert.ok(formula.dueMonth>=formula.anchorMonth&&formula.dueMonth<=12);
      assert.ok(validDate('2027-'+String(formula.dueMonth).padStart(2,'0')+'-'+String(formula.dueDay).padStart(2,'0')));
    }else assert.ok(Number.isInteger(formula.offsetDays)&&formula.offsetDays>=0&&formula.offsetDays<=60);
  }
  if(formula.kind==='event')assert.ok(string(formula.trigger)&&((Number.isInteger(formula.days)&&formula.days>=0&&formula.months===undefined)||(formula.days===undefined&&Number.isInteger(formula.months)&&formula.months>=1&&formula.months<=12)));
}
assert.ok(unique(data.amendments.map(item=>item.id)));
assert.ok(unique(data.amendments.map(item=>JSON.stringify([item.ruleId,item.scope,item.period,item.sequence]))));
for(const change of data.amendments){
  const rule=data.rules.find(item=>item.id===change.ruleId);
  assert.ok(rule&&rule.scope===change.scope);
  assert.ok(change.status==='approved'&&change.kind==='extension');
  assert.ok(string(change.id)&&string(change.reference)&&Number.isInteger(change.sequence)&&change.sequence>=1);
  for(const key of ['due','published','effective','original','reviewedOn'])assert.ok(validDate(change[key]));
  assert.ok(change.original<change.due&&change.published<=change.reviewedOn);
  official(change.source);
  const pattern={monthly:/^\d{4}-(0[1-9]|1[0-2])$/,quarterly:/^\d{4}-Q[1-4]$/,annual:/^((?:FY|TY) \d{4}–\d{4}|\d{4})$/,event:/^\d{4}-\d{2}-\d{2}$/}[rule.formula.kind];
  assert.ok(pattern?.test(change.period));
}
assert.deepEqual(feed.sources.map(item=>item.id),sources.map(item=>item.id));
for(const source of feed.sources){
  assert.ok(string(source.label)&&Number.isInteger(source.failureCount)&&source.failureCount>=0);
  for(const value of [source.lastAttempt,source.lastSuccess])assert.ok(value===null||instant(value));
  assert.ok(source.error===null||string(source.error));
  if (source.paused !== undefined) {
    assert.equal(source.paused,true);
    assert.equal(source.pauseReason,sourcePauseReason(source.id));
    assert.ok(string(source.pauseReason));
  }
}
assert.ok(unique(feed.items.map(item=>item.id)));
for(const item of feed.items){
  assert.deepEqual(officialDocument(item.url),{id:item.id,url:item.url});
  assert.ok(validDate(item.date)&&instant(item.retrievedAt)&&string(item.title)&&item.title.length<=1000);
  assert.ok(string(item.authority)&&typeof item.type==='string');
  assert.ok(item.number===null||string(item.number));
  assert.ok(item.candidate===null||string(item.candidate));
  for(const correction of item.corrections)assert.ok(validDate(correction.date)&&string(correction.title)&&instant(correction.replacedAt));
}
console.log('Validated '+data.rules.length+' rules, '+data.amendments.length+' amendments and '+feed.items.length+' official announcements');
