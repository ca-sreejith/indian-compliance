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
export function makeTracked(item){
 return {key:trackKey(item),ruleId:item.rule.id,scope:item.rule.scope,period:item.period,original:item.original,due:item.due,title:item.rule.title,status:'pending'};
}
export function validTracked(r){
 return r&&typeof r.key==='string'&&typeof r.ruleId==='string'&&typeof r.scope==='string'&&typeof r.period==='string'&&typeof r.title==='string'&&validDate(r.original)&&validDate(r.due)&&['pending','completed','not-applicable'].includes(r.status)&&r.key===JSON.stringify([r.ruleId,r.period,r.scope]);
}
