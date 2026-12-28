import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findRules,trackKey,makeTracked,validTracked,trackedOccurrence} from '../site/discovery.js';
import {nextOccurrences} from '../site/engine.js';
const data=JSON.parse(readFileSync(new URL('../site/data/rules.json',import.meta.url),'utf8'));
test('search recognises plain-language alias and statutory section',()=>{
 assert.ok(findRules(data.rules,{query:'ITR'}).some(r=>r.id==='it-return-other'));
 assert.ok(findRules(data.rules,{query:'section 139'}).some(r=>r.id==='mca-first-auditor'));
});
test('narrow filters exclude explicit conflicts and retain generic records',()=>{
 const results=findRules(data.rules,{entity:'Individual',narrow:true});
 assert.ok(results.some(r=>r.id==='it-return-other'));
 assert.ok(!results.some(r=>r.id==='mca-first-auditor'||r.id==='llp-form-8'));
 assert.ok(findRules(data.rules,{authority:'CBIC / GST Network',kind:'monthly'}).every(r=>r.authority==='CBIC / GST Network'&&r.formula.kind==='monthly'));
});
test('tracked identity is period + scope, refreshed using canonical dates',()=>{
 const item=nextOccurrences(data,'2026-12-05').get('gst-gstr-1');
 const record=makeTracked(item);
 assert.ok(validTracked(record));
 assert.equal(trackKey(item),record.key);
 assert.equal(trackedOccurrence(data,record,'2026-12-30').due,item.due);
 assert.equal(trackedOccurrence(data,{...record,scope:'unknown'},'2026-12-30'),null);
 assert.notEqual(trackKey(nextOccurrences(data,'2026-12-30').get('gst-gstr-1')),record.key);
});

test('profile discovery prioritises positive facts and retains unresolved obligations',async()=>{
 const {profileDiscovery,regulatoryTone}=await import('../site/discovery.js');
 const p=profileDiscovery(data.rules,{entity:'Individual',state:'Kerala',gst:'none',returnCategory:'other',returnRequired:'yes'});
 assert.ok(p.matched.some(r=>r.id==='it-return-other'));
 assert.ok(!p.matched.some(r=>r.authority==='CBIC / GST Network'));
 assert.ok(p.excluded.some(r=>r.id==='mca-first-auditor'));
 assert.ok(p.excluded.some(r=>r.id==='gst-gstr-1'));
 assert.equal(p.matched.length+p.additional.length+p.excluded.length,data.rules.length);
 const unknown=profileDiscovery(data.rules,{entity:'Individual',state:'Kerala'});
 assert.ok(unknown.additional.some(r=>r.id==='it-return-other'));
 const qrmp=profileDiscovery(data.rules,{entity:'Sole proprietor',state:'Kerala',gst:'qrmp'});
 assert.ok(qrmp.matched.some(r=>r.id==='gst-pmt-06-qrmp'));
 assert.ok(!qrmp.matched.some(r=>r.id==='gst-gstr-1'));
 assert.equal(regulatoryTone('CBIC / GST Network'),'gst');
 assert.equal(regulatoryTone('Income Tax Department / CBDT'),'income');
});

test('calendar snapshot: deduplicated, stable identity, all-day end, escaping and alarm',async()=>{
 const {calendarSnapshot}=await import('../site/discovery.js');
 const item=nextOccurrences(data,'2026-12-05').get('gst-gstr-1');
 const now=new Date('2026-12-05T00:00:00Z');
 const snapshot=calendarSnapshot([item,item],{alarmDays:7,now});
 const unfolded=snapshot.replaceAll('\r\n ','');
 assert.equal((snapshot.match(/BEGIN:VEVENT/g)||[]).length,1);
 assert.match(snapshot,/DTSTART;VALUE=DATE:20261211/);
 assert.match(snapshot,/DTEND;VALUE=DATE:20261212/);
 assert.match(snapshot,/TRIGGER:-P7D/);
 const changed=calendarSnapshot([{...item,due:'2026-12-14'}],{now}).replaceAll('\r\n ','');
 assert.equal(unfolded.match(/UID:.*\r\n/)[0],changed.match(/UID:.*\r\n/)[0]);
 assert.ok(snapshot.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
 assert.throws(()=>calendarSnapshot([item],{alarmDays:0}));
});

test('occupation never implies a legal entity or filing obligation; aliases preserve statutory search',async()=>{
 const {profileDiscovery,plainTitle}=await import('../site/discovery.js');
 const unknown=profileDiscovery(data.rules,{});
 const salaried=profileDiscovery(data.rules,{occupation:'salaried'});
 assert.deepEqual(salaried,unknown);
 assert.equal(plainTitle(data.rules.find(r=>r.id==='gst-gstr-9')),'Annual GST return');
 assert.ok(findRules(data.rules,{query:'GSTR-9'}).some(r=>r.id==='gst-gstr-9'));
 assert.ok(findRules(data.rules,{query:'annual GST return'}).some(r=>r.id==='gst-gstr-9'));
});

test('occurrence links preserve rule, scope and selected period, rejecting malformed or mismatched links',async()=>{
 const {occurrenceToken,resolveOccurrence}=await import('../site/discovery.js');
 const {calendar}=await import('../site/engine.js');
 const items=calendar(data,'2026-12-28','2027-03-28','2026-12-28').filter(i=>i.rule.id==='gst-gstr-1');
 assert.ok(items.length>=3);
 for(const item of items){const resolved=resolveOccurrence(data,occurrenceToken(item),'2026-12-28');assert.equal(resolved?.due,item.due);assert.equal(trackKey(resolved),trackKey(item));}
 assert.notEqual(occurrenceToken(items[0]),occurrenceToken(items[1]));
 assert.equal(resolveOccurrence(data,'bad%','2026-12-28'),null);
 assert.equal(resolveOccurrence(data,encodeURIComponent(JSON.stringify([items[0].rule.id,'incorrect',items[0].period,items[0].original])),'2026-12-28'),null);
});
