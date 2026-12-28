// UI-only discovery; never changes the legal dataset or computes eligibility.
import {directory, calendar, addDays, validDate} from './engine.js';
const aliases = {
 'it-return-other':'Income tax return for salaried and other eligible individuals (ITR)',
 'it-return-business':'Income tax return for eligible non-audit businesses and partners (ITR)',
 'it-return-audit':'Income tax return for companies and audit cases (ITR)',
 'it-return-tp':'Income tax return for transfer pricing cases (ITR)',
 'gst-pmt-06-qrmp':'Monthly GST deposit under QRMP',
 'gst-gstr-1':'Report sales under GST (GSTR-1)',
 'gst-gstr-3b':'Monthly GST return and tax payment (GSTR-3B)',
 'gst-cmp-08':'Quarterly composition scheme tax payment (CMP-08)',
 'gst-gstr-9':'Annual GST return',
 'gst-gstr-9c':'Annual GST reconciliation statement',
 'gst-gstr-4':'Annual GST composition return',
 'gst-gstr-7':'GST tax deducted at source return',
 'gst-gstr-8':'GST tax collected at source statement',
 'gst-gstr-6':'GST input service distributor return',
 'gst-gstr-1-qrmp-national':'Report GST sales quarterly',
 'gst-gstr-3b-qrmp-group-a':'Quarterly GST return and payment · Group A',
 'gst-gstr-3b-qrmp-group-b':'Quarterly GST return and payment · Group B',
 'it-form-141':'Transaction-specific TDS payment and statement',
 'mca-dpt3':'Annual company deposit and specified receipts return',
 'mca-dir12-ordinary':'Report director appointment or designation change (non-IFSC)',
 'mca-dir12-ifsc':'Report director appointment or designation change (IFSC)',
 'mca-adt1-ordinary':'Report auditor appointment at AGM (non-IFSC)',
 'mca-adt1-ifsc':'Report auditor appointment at AGM (IFSC)',
 'mca-msme1':'Report outstanding micro and small supplier payments',
 'rbi-fla':'Annual foreign liabilities and assets return',
};
export const plainTitle = rule => aliases[rule.id] || rule.title;
export function findRules(rules,{query='',entity='',state='',industries=[],all=false,authority='',kind='',narrow=false}={}){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const pool=directory(rules,{entity,state,industries,all:all||!!query||!!authority||!!kind||narrow});
 return pool.filter(r=>{
  if(authority&&r.authority!==authority||kind&&r.formula.kind!==kind)return false;
  if(narrow){
   if(entity&&r.entities.length&&!r.entities.includes(entity))return false;
   if(state&&state!=='central'&&r.state&&r.state!==state)return false;
   if(industries.length&&r.industries.length&&!r.industries.some(x=>industries.includes(x)))return false;
  }
  const hay=[plainTitle(r),r.title,r.form,r.law,r.authority,r.reference,r.purpose,r.conditions,r.appliesTo,...r.entities,...r.industries,...r.registrations,r.state].join(' ').toLowerCase();
  return terms.every(t=>hay.includes(t));
 });
}
// Stored records identify one period and scope, not the form alone. Refresh
// dates against the canonical engine, retaining a warning if a record disappears.
export const trackKey = item => JSON.stringify([item.rule.id,item.period,item.rule.scope]);
export function trackedOccurrence(data,record,today){
 if(!record||!validDate(record.original)||!validDate(record.due))return null;
 const rule=data.rules.find(r=>r.id===record.ruleId&&r.scope===record.scope);
 if(!rule)return null;
 const candidates=calendar(data,addDays(record.original,-1),addDays(record.original,366),today);
 return candidates.find(x=>trackKey(x)===record.key)||null;
}
// A record link identifies the exact occurrence; date is re-derived, never trusted from the URL.
export function occurrenceToken(item){
 return encodeURIComponent(JSON.stringify([item.rule.id,item.rule.scope,item.period,item.original]));
}
export function resolveOccurrence(data,token,today){
 try{
  const values=JSON.parse(decodeURIComponent(token));
  if(!Array.isArray(values)||values.length!==4||!values.every(v=>typeof v==='string'))return null;
  const [ruleId,scope,period,original]=values;
  if(!validDate(original))return null;
  const record={ruleId,scope,period,original,due:original,key:JSON.stringify([ruleId,period,scope])};
  const item=trackedOccurrence(data,record,today);
  return item&&item.original===original?item:null;
 }catch{return null;}
}
export function makeTracked(item){
 return {key:trackKey(item),ruleId:item.rule.id,scope:item.rule.scope,period:item.period,original:item.original,due:item.due,title:item.rule.title,status:'pending'};
}
export function validTracked(r){
 return r&&typeof r.key==='string'&&typeof r.ruleId==='string'&&typeof r.scope==='string'&&typeof r.period==='string'&&typeof r.title==='string'&&validDate(r.original)&&validDate(r.due)&&['pending','completed','not-applicable'].includes(r.status)&&r.key===JSON.stringify([r.ruleId,r.period,r.scope]);
}

// Profile answers are explicit user-supplied signals, not legal determinations.
// A primary match requires a positive predicate beyond a mere location.
export function profileDiscovery(rules,profile={}){
 const facts={entity:profile.entity||null,state:profile.state||null};
 const gst=profile.gst;
 if(['none','monthly','qrmp','composition'].includes(gst)){
  facts.monthlyRegularGST=gst==='monthly';facts.quarterlyRegularGST=gst==='qrmp';facts.gstComposition=gst==='composition';
  // Only current registration-dependent rules: do not infer all GST duties
  // are absent, especially if future records include registration triggers.
 }
 if(['other','non-audit-business','audit-or-company','section-172'].includes(profile.returnCategory))facts.returnDeadlineCategory=profile.returnCategory;
 for(const key of ['returnRequired','advanceTaxLiable','ordinaryNonGovernmentWithholding','iecHolder','foodManufacturerOrImporterLicensed','coveredKeralaShop','reportableDepositReceipts','overdueMseSuppliers','flaRequired','listedMainboard','listedSme']){
  if(profile[key]==='yes'||profile[key]==='no')facts[key]=profile[key]==='yes';
 }
 const compatible=findRules(rules,{all:true,entity:profile.entity||'',state:profile.state||'',industries:profile.industry?[profile.industry]:[],narrow:true});
 const matched=[],additional=[],excluded=[];
 for(const rule of rules){
  if(!compatible.includes(rule)){excluded.push(rule);continue;}
  const entries=Object.entries(rule.requires||{});
  if(entries.some(([k,v])=>facts[k]!=null&&facts[k]!==v)){excluded.push(rule);continue;}
  // A user-supplied positive fact or matching return category can make a
  // record worth reviewing; missing predicates remain visible on its detail.
  const positive=entries.some(([k,v])=>k!=='state'&&facts[k]!=null&&facts[k]===v&&(v===true||typeof v==='string'));
  if(positive)matched.push(rule);else additional.push(rule);
 }
 return {matched,additional,excluded};
}
export function regulatoryTone(authority){
 return ({'CBIC / GST Network':'gst','Income Tax Department / CBDT':'income','Ministry of Corporate Affairs':'mca','Kerala Labour Commissionerate':'labour','Directorate General of Foreign Trade':'dgft','FSSAI':'fssai'})[authority]||(/SEBI/i.test(authority)?'sebi':/RBI|FEMA/i.test(authority)?'fema':'state');
}

// Original implementation of a portable tracked-period calendar snapshot.
// Keep UIDs tied to the statutory scope and period, not the latest due date.
export function calendarSnapshot(items,{alarmDays=3,now=new Date()}={}){
 if(![1,3,7].includes(alarmDays))throw new RangeError('Choose a 1, 3 or 7 day reminder');
 const escape=value=>String(value??'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const encoder=new TextEncoder(),fold=line=>{
  let result='',count=0;
  for(const char of line){const size=encoder.encode(char).length;if(count+size>75){result+='\r\n ';count=1;}result+=char;count+=size;}
  return result;
 };
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Indian Compliance Engine//Tracked deadlines//EN','CALSCALE:GREGORIAN'];
 const seen=new Set();
 for(const item of items){
  if(!item||!validDate(item.due)||!item.rule?.id)continue;
  const key=trackKey(item);
  if(seen.has(key))continue;seen.add(key);
  lines.push('BEGIN:VEVENT','UID:'+encodeURIComponent(key)+'@indian-compliance','DTSTAMP:'+stamp,
   'DTSTART;VALUE=DATE:'+item.due.replaceAll('-',''),'DTEND;VALUE=DATE:'+addDays(item.due,1).replaceAll('-',''),
   'SUMMARY:'+escape(item.rule.title),'DESCRIPTION:'+escape('Period: '+item.period+'\nConfirm applicability and the latest due date on the official portal.\n'+(item.rule.sources?.[0]??'')),
   'BEGIN:VALARM','TRIGGER:-P'+alarmDays+'D','ACTION:DISPLAY','DESCRIPTION:Compliance deadline reminder','END:VALARM','END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 return lines.map(fold).join('\r\n')+'\r\n';
}
