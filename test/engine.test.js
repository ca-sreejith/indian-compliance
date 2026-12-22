import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addDays,addMonths,todayIST,validDate,inWindow,calendar,occurrence,applicability,eventResults,directory,feedHealth,deadlineNotice,nextOccurrences,sortDirectory} from '../site/engine.js';
const data=JSON.parse(readFileSync(new URL('../site/data/rules.json',import.meta.url)));
const audited='2026-12-05';
const find=id=>data.rules.find(rule=>rule.id===id);

test('IST midnight is 18:30 UTC year-round',()=>{
  assert.equal(todayIST(new Date('2026-12-04T18:29:59Z')),'2026-12-04');
  assert.equal(todayIST(new Date('2026-12-04T18:30:00Z')),'2026-12-05');
});
test('today and day seven inclusive',()=>{
  for(const date of ['2026-12-05','2026-12-12'])assert.ok(inWindow(date,audited));
  for(const date of ['2026-12-04','2026-12-13'])assert.ok(!inWindow(date,audited));
});
test('calendar arithmetic validates leap dates and crosses year boundaries',()=>{
  assert.equal(addDays('2024-02-28',1),'2024-02-29');
  assert.equal(addDays('2026-12-31',1),'2027-01-01');
  for(const date of ['2025-02-29','2026-04-31','2026-1-01',undefined]) assert.ok(!validDate(date));
});
test('monthly, quarterly and annual periods resolve with separate scope IDs',()=>{
  const items=calendar(data,'2027-01-11','2027-01-24',audited).filter(item=>['gst-gstr-1','gst-gstr-1-qrmp-national','gst-gstr-3b','gst-gstr-3b-qrmp-group-a','gst-gstr-3b-qrmp-group-b'].includes(item.rule.id));
  assert.deepEqual(items.map(item=>[item.rule.form,item.period,item.due]),[
    ['GSTR-1','2026-12','2027-01-11'],['GSTR-1','2026-Q4','2027-01-13'],
    ['GSTR-3B','2026-12','2027-01-20'],['GSTR-3B','2026-Q4','2027-01-22'],['GSTR-3B','2026-Q4','2027-01-24']]);
  assert.equal(new Set(items.map(item=>item.id)).size,items.length);
  assert.equal(calendar(data,'2027-05-31','2027-05-31',audited)[0].period,'FY 2026–2027');
});
test('real January 2025 orders move only the matching filing period and group',()=>{
  const items=calendar(data,'2025-01-10','2025-01-31',audited);
  assert.deepEqual(items.map(item=>item.due),['2025-01-13','2025-01-15','2025-01-22','2025-01-24','2025-01-26']);
  assert.equal(items[0].original,'2025-01-11');
  assert.equal(items[0].history.length,1);
  assert.equal(calendar(data,'2025-02-01','2025-02-28',audited).length,0);
  assert.equal(calendar(data,'2025-01-11','2025-01-11','2025-01-09')[0].due,'2025-01-11');
});
test('test-only candidate, wrong scope, fee waiver and newer extension maintain precedence',()=>{
  const first=data.amendments[0], rule=find(first.ruleId);
  const fixture={...first,id:'test-only',due:'2025-01-17',sequence:2};
  const resolve=changes=>occurrence(rule,first.period,first.original,changes,audited);
  assert.equal(resolve([first,{...fixture,status:'candidate'}]).due,first.due);
  assert.equal(resolve([first,{...fixture,kind:'waiver'}]).due,first.due);
  assert.equal(resolve([first,{...fixture,scope:'different'}]).due,first.due);
  assert.equal(resolve([fixture,first]).due,fixture.due);
  assert.equal(resolve([fixture,first]).history.length,2);
});
test('only confirmed event facts produce dates, and government ownership excludes board route',()=>{
  const event={trigger:'Company registration',date:'2026-11-05',facts:{entity:'Company'}};
  const baseline=eventResults(data,event,audited);
  assert.equal(baseline.find(result=>result.rule.id==='mca-first-auditor').item,null);
  assert.equal(baseline.find(result=>result.rule.id==='mca-registered-office').item.due,audited);
  assert.equal(eventResults(data,{...event,facts:{entity:'Company',governmentControlled:true}},audited).length,1);
  assert.equal(eventResults(data,{...event,facts:{entity:'Company',governmentControlled:false}},audited).length,2);
  assert.deepEqual(eventResults(data,{...event,date:'2026-11-31'},audited),[]);
});
test('Kerala establishment dates require statutory coverage and matching location',()=>{
  const event={trigger:'Establishment starts work',date:'2026-10-06',facts:{state:'Kerala',coveredKeralaShop:true}};
  assert.equal(eventResults(data,event,audited)[0].item.due,audited);
  assert.equal(applicability(find('kl-shops-registration'),{state:'Kerala'}),'potential');
  assert.deepEqual(eventResults(data,{...event,facts:{state:'Outside Kerala'}},audited),[]);
});
test('directory filters add classifications without duplicates and support central-only and full directory',()=>{
  assert.equal(directory(data.rules).length,data.rules.filter(r=>r.classification==='common').length);
  assert.equal(directory(data.rules,{all:true}).length,data.rules.length);
  assert.equal(directory(data.rules,{query:'fssai D-1'})[0].id,'fssai-d1');
  assert.equal(directory(data.rules,{query:'kerala shops',state:'central'}).length,0);
  const results=directory(data.rules,{industries:['Retail and wholesale','IT and software'],state:'Kerala'});
  assert.equal(results.filter(rule=>rule.id==='kl-shops-registration').length,1);
});
test('monitor status distinguishes awaiting, failed, current and stale',()=>{
  const now=new Date('2026-12-05T06:00:00Z');
  assert.equal(feedHealth({},now),'Awaiting first check');
  assert.equal(feedHealth({error:'HTTP 500',lastSuccess:'2026-12-05T05:00:00Z'},now),'Failed');
  assert.equal(feedHealth({lastSuccess:'2026-12-05T05:59:59Z'},now),'Current');
  assert.equal(feedHealth({lastSuccess:'2026-12-05T00:00:00Z'},now),'Stale');
});

test('LLP uses 60 days from March close and IEC uses June close',()=>{
  const obligations=calendar(data,'2027-05-30','2027-06-30',audited);
  assert.equal(obligations.find(item=>item.rule.id==='llp-annual-return').due,'2027-05-30');
  assert.equal(obligations.find(item=>item.rule.id==='dgft-iec-confirmation').period,'2027');
  assert.equal(obligations.find(item=>item.rule.id==='dgft-iec-confirmation').due,'2027-06-30');
});

test('new statutory payment and annual-return dates preserve distinct periods and March exception',()=>{
 const dates=calendar(data,'2026-12-05','2026-12-12',audited);
 for(const [id,due] of [['it-tds-tcs-monthly','2026-12-07'],['gst-gstr-7','2026-12-10'],['gst-gstr-8','2026-12-10']])assert.equal(dates.find(x=>x.rule.id===id).due,due);
 const march=calendar(data,'2027-04-01','2027-04-30',audited);
 assert.equal(march.find(x=>x.rule.id==='it-tds-tcs-march').due,'2027-04-30');
 assert.ok(!march.some(x=>x.rule.id==='it-tds-tcs-monthly'));
 assert.equal(march.find(x=>x.rule.id==='it-gov-challan-monthly').due,'2027-04-07');
 assert.equal(calendar(data,'2026-12-15','2026-12-15',audited).find(x=>x.rule.id==='it-advance-12').due,'2026-12-15');
 assert.equal(calendar(data,'2026-12-31','2026-12-31',audited).find(x=>x.rule.id==='gst-gstr-9').period,'FY 2025–2026');
});
test('deadline notices exclude routine rate changes and proposals',()=>{
 assert.ok(deadlineNotice({title:'Extension of due date for filing return'}));
 assert.ok(deadlineNotice({title:'Extension of timeline for submission of statement'}));
 assert.ok(!deadlineNotice({title:'Liquidity Adjustment Facility - Change in rates'}));
 assert.ok(!deadlineNotice({title:'Draft proposal to extend filing deadline'}));
});


test('new Act quarterly statements, including March quarter in May',()=>{
 for(const n of [138,140,143,144])for(const due of ['2026-07-31','2026-10-31','2027-01-31','2027-05-31'])assert.ok(calendar(data,due,due).some(x=>x.rule.id==='it-statement-'+n));
 assert.ok(!calendar(data,'2027-04-30','2027-04-30').some(x=>x.rule.id.startsWith('it-statement-')));
});
test('new GST and LLP rules and presumptive exclusions',()=>{
 for(const [id,due] of [['gst-gstr-4','2027-06-30'],['gst-pmt-06-qrmp','2027-02-25'],['gst-pmt-06-qrmp','2027-03-25'],['llp-form-8','2027-10-30']])assert.ok(calendar(data,due,due).some(x=>x.rule.id===id));
 assert.ok(!calendar(data,'2027-04-25','2027-04-25').some(x=>x.rule.id==='gst-pmt-06-qrmp'));
 assert.equal(applicability(find('gst-pmt-06-qrmp'),{quarterlyRegularGST:true,qrmpDepositRequired:false}),'outside-scope');
 assert.equal(applicability(find('it-advance-6'),{advanceTaxLiable:true,presumptiveSection58SingleInstalment:true}),'outside-scope');
 assert.equal(applicability(find('it-advance-3'),{advanceTaxLiable:true,presumptiveSection58SingleInstalment:true}),'confirmed');
});
test('partial extraction is not a total source failure',()=>{
 const s={lastSuccess:'2026-12-10T06:00:00Z',failureCount:0,error:'7 entries withheld'};
 assert.equal(feedHealth(s,new Date('2026-12-10T07:00:00Z')),'Partial · entries withheld');
 assert.equal(feedHealth(s,new Date('2026-12-10T12:00:00Z')),'Stale');
});


test('new Act section 263 categories and tax year labels',()=>{
 for(const [id,due] of [['other','2027-07-31'],['business','2027-08-31'],['audit','2027-10-31'],['tp','2027-11-30']]){const item=calendar(data,due,due).find(x=>x.rule.id==='it-return-'+id);assert.equal(item.period,'TY 2026–2027');}
 assert.ok(!calendar(data,'2026-07-31','2026-07-31').some(x=>x.rule.id.startsWith('it-return-')));
 for(const [id,due] of [['ordinary','2027-09-30'],['tp','2027-10-31']])assert.ok(calendar(data,due,due).some(x=>x.rule.id==='it-audit-'+id));
});
test('Form 141 uses 30 calendar days after month end, not 30th of next month',()=>{
 for(const [due,period] of [['2027-03-02','2027-01'],['2027-03-30','2027-02'],['2027-04-30','2027-03']])assert.equal(calendar(data,due,due).find(x=>x.rule.id==='it-form-141').period,period);
});
test('AGM rules require route confirmation',()=>{
 const event={trigger:'Annual general meeting held',date:'2026-09-30',facts:{entity:'Company'}};
 assert.ok(eventResults(data,event).every(x=>x.item===null));
 const confirmed=eventResults(data,{...event,facts:{entity:'Company',ordinaryAdoptedFinancialStatementRoute:true,ordinaryAnnualReturnRoute:true}});
 assert.equal(confirmed.find(x=>x.rule.id==='mca-aoc-4').item.due,'2026-10-30');assert.equal(confirmed.find(x=>x.rule.id==='mca-mgt-7').item.due,'2026-11-29');
});


test('section 42 private placement routes and conditional refund',()=>{
 const e={trigger:'Private placement application money received',date:'2026-09-01',facts:{entity:'Company',section42PrivatePlacement:true}};
 const rows=eventResults(data,e);assert.equal(rows.find(x=>x.rule.id==='mca-private-allot').item.due,'2026-10-31');assert.equal(rows.find(x=>x.rule.id==='mca-private-refund').item,null);
 const refund=eventResults(data,{...e,facts:{...e.facts,notAllottedWithin60Days:true}});assert.equal(refund.find(x=>x.rule.id==='mca-private-refund').item.due,'2026-11-15');
 const pas=eventResults(data,{...e,trigger:'Private placement allotment'});assert.equal(pas.find(x=>x.rule.id==='mca-pas3-private').item.due,'2026-09-16');
});


test('Gazette rules 215, 218 and 219 added dates are route-specific',()=>{
 for(const [id,due] of [['it-cert-130','2027-06-15'],['it-statement-142','2027-01-31'],['it-statement-142','2027-05-31'],['it-form137-monthly','2026-12-15'],['it-form137-march','2027-04-30']])assert.ok(calendar(data,due,due).some(x=>x.rule.id===id));
 assert.ok(!calendar(data,'2027-04-15','2027-04-15').some(x=>x.rule.id==='it-form137-monthly'));
 assert.ok(!calendar(data,'2026-12-01','2026-12-31').some(x=>x.rule.id==='it-gov-book-adjustment'));
});

test('directory next-date sort is chronological, with undated event and ongoing records last',()=>{
 const next=nextOccurrences(data,'2026-12-11');
 const rows=sortDirectory(data.rules,next);
 const dates=rows.filter(r=>next.has(r.id)).map(r=>next.get(r.id).due);
 assert.deepEqual(dates,[...dates].sort());
 assert.equal(rows.at(-1).formula.kind,'continuous');
 assert.ok(data.rules.every(r=>r.status==='agent-checked'&&r.reviewer===null&&r.appliesTo));
});


test('CBDT pause takes precedence over historical errors or successful retrieval',()=>{
  for(const id of ['cbdt-circulars','cbdt-notifications','cbdt-press']){
    assert.equal(feedHealth({id,error:'HTTP 403',failureCount:24}),'Paused');
    assert.equal(feedHealth({id,lastSuccess:'2026-12-19T06:00:00Z'}),'Paused');
  }
  assert.notEqual(feedHealth({id:'rbi-press',error:'HTTP 403',failureCount:24}),'Paused');
});

test('phase 2 TDS/TCS certificates and transfer pricing report use the statutory baseline',()=>{
 for(const n of [131,133]) for(const due of ['2026-08-15','2026-11-15','2027-02-15','2027-06-15']) assert.ok(calendar(data,due,due).some(x=>x.rule.id==='it-cert-'+n));
 assert.equal(calendar(data,'2027-03-17','2027-03-17').find(x=>x.rule.id==='it-cert-132').period,'2027-01');
 assert.ok(calendar(data,'2027-10-31','2027-10-31').some(x=>x.rule.id==='it-tp-report48'));
 assert.ok(!calendar(data,'2026-10-31','2026-10-31').some(x=>x.rule.id==='it-tp-report48'));
});
test('MSME Form I has separate half years, and only specified companies meet the predicate',()=>{
 for(const [id,due] of [['mca-msme-i-oct-mar','2027-04-30'],['mca-msme-i-apr-sep','2027-10-31']])assert.ok(calendar(data,due,due).some(x=>x.rule.id===id));
 assert.equal(applicability(find('mca-msme-i-apr-sep'),{entity:'Company',msmeFormIRequired:false}),'outside-scope');
 assert.equal(applicability(find('mca-msme-i-apr-sep'),{entity:'Company'}),'potential');
});
test('new LLP, corporate and FEMA event routes require correct facts',()=>{
 for(const [id,trigger,facts] of [
 ['llp-form3-initial','LLP incorporated',{entity:'LLP'}],
 ['llp-form3-change','LLP agreement changed',{entity:'LLP'}],
 ['llp-form4-partner','LLP partner appointed or ceased',{entity:'LLP'}],
 ['llp-form4-details','LLP partner name or address changed',{entity:'LLP'}],
 ['mca-mgt14-special','Reportable special resolution passed',{entity:'Company',reportableSpecialResolution:true}],
 ['fema-fcgpr','FDI equity instruments issued',{entity:'Company',fcgprRequired:true}],
 ['fema-llpi','LLP foreign investment remittance',{entity:'LLP',llpiRequired:true}]]) {
  const e={trigger,date:'2026-12-19',facts};assert.equal(eventResults(data,e).find(x=>x.rule.id===id).item.due,'2027-01-18');
  assert.equal(eventResults(data,{...e,facts:{}}).find(x=>x.rule.id===id).item,null);
 }
});
test('GST final return uses three calendar months, shorter-month clamp, and route confirmation',()=>{
 assert.equal(addMonths('2027-01-31',1),'2027-02-28');
 assert.equal(addMonths('2024-01-31',1),'2024-02-29');
 const e={trigger:'GST cancellation (later cancellation/order date)',date:'2026-12-31',facts:{gstr10StandardRoute:true}};
 assert.equal(eventResults(data,e)[0].item.due,'2027-03-31');
 assert.equal(eventResults(data,{...e,date:'2027-01-31'})[0].item.due,'2027-04-30');
 assert.equal(eventResults(data,{...e,facts:{}})[0].item,null);
 assert.deepEqual(eventResults(data,{...e,facts:{gstr10StandardRoute:false}}),[]);
});
