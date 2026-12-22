const day = 86_400_000;
export const iso = date => date.toISOString().slice(0, 10);
export const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && iso(new Date(value)) === value;
export const addDays = (value, days) => iso(new Date(Date.parse(value) + days * day));
export const daysBetween = (start, end) => (Date.parse(end) - Date.parse(start)) / day;
export const todayIST = (now = new Date()) => iso(new Date(+now + 330 * 60_000));
export const inWindow = (due, today) => due >= today && due <= addDays(today, 7);
export const compare = (a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id);
export const active = (rule, date) => ['agent-checked','reviewed'].includes(rule.status) &&
  date >= rule.effectiveFrom && (!rule.effectiveTo || date <= rule.effectiveTo);

export function applicability(rule, facts) {
  const entries = Object.entries(rule.requires);
  if (entries.some(([key, value]) => facts[key] != null && facts[key] !== value)) return 'outside-scope';
  return entries.some(([key]) => facts[key] == null) ? 'potential' : 'confirmed';
}

export function occurrence(rule, period, original, amendments, asOf) {
  const history = amendments.filter(item => item.status === 'approved' && item.kind === 'extension' &&
    item.ruleId === rule.id && item.scope === rule.scope && item.period === period && item.original === original &&
    item.published <= asOf && item.effective <= asOf).sort((a, b) => a.sequence - b.sequence);
  return {id: JSON.stringify([rule.id, period, rule.scope]), rule, period, original,
    due: history.at(-1)?.due ?? original, history};
}

export function calendar(dataset, start, end, asOf = todayIST()) {
  const results = new Map();
  const months = new Set();
  const cursor = new Date(start.slice(0, 7) + '-01');
  cursor.setUTCMonth(cursor.getUTCMonth() - 12);
  while (iso(cursor) <= end) {
    months.add(iso(cursor).slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  for (const rule of dataset.rules) {
    const formula = rule.formula;
    if (!['monthly','quarterly','half-yearly','annual'].includes(formula.kind)) continue;
    const emit = (period, original) => {
      const item = occurrence(rule,period,original,dataset.amendments,asOf);
      if (item.due >= start && item.due <= end) results.set(item.id,item);
    };
    for (const month of months) {
      if (!active(rule, month + '-01')) continue;
      const monthNumber = Number(month.slice(5));
      const year = Number(month.slice(0, 4));
      const next = new Date(month + '-01');
      next.setUTCMonth(next.getUTCMonth() + 1);
      if (formula.kind === 'monthly' && (!formula.months || formula.months.includes(monthNumber))) emit(month,formula.offsetDays!==undefined?addDays(addDays(iso(next),-1),formula.offsetDays):addDays(iso(next),formula.day - 1));
      if (formula.kind === 'quarterly' && monthNumber % 3 === 0) {
        const dueMonth=new Date(next);
        if(monthNumber===3 && formula.marchOffsetMonths) dueMonth.setUTCMonth(dueMonth.getUTCMonth()+formula.marchOffsetMonths-1);
        const afterDueMonth=new Date(dueMonth);afterDueMonth.setUTCMonth(afterDueMonth.getUTCMonth()+1);
        const dueDay=Math.min(formula.day,new Date(+afterDueMonth-day).getUTCDate());
        emit(year+'-Q'+monthNumber/3,addDays(iso(dueMonth),dueDay - 1));
      }
      // Indian FY halves end September and March. Clamp a last-day rule
      // (day 31) to the length of the following calendar month.
      if (formula.kind === 'half-yearly' && [3,9].includes(monthNumber)) {
        const afterDueMonth=new Date(next);afterDueMonth.setUTCMonth(afterDueMonth.getUTCMonth()+1);
        const dueDay=Math.min(formula.day,new Date(+afterDueMonth-day).getUTCDate());
        const fyStart=monthNumber===3?year-1:year;
        emit('FY '+fyStart+'–'+(fyStart+1)+'-H'+(monthNumber===9?1:2),addDays(iso(next),dueDay-1));
      }
      if (formula.kind === 'annual' && monthNumber === formula.anchorMonth) {
        const period = ['financial-year','tax-year'].includes(formula.basis) ? (formula.basis==='tax-year'?'TY ':'FY ')+(year-1)+'–'+year : String(year);
        const due = formula.offsetDays === undefined ?
          year+'-'+String(formula.dueMonth).padStart(2,'0')+'-'+String(formula.dueDay).padStart(2,'0') :
          addDays(addDays(iso(next),-1),formula.offsetDays);
        emit(period,due);
      }
    }
    if (!['agent-checked','reviewed'].includes(rule.status)) continue;
    for (const change of dataset.amendments) {
      if (change.ruleId === rule.id && change.scope === rule.scope &&
          (change.due >= start && change.due <= end || change.original >= start && change.original <= end)) {
        emit(change.period,change.original);
      }
    }
  }
  return [...results.values()].sort(compare);
}

export function eventResults(dataset, event, asOf = todayIST()) {
  if (!validDate(event.date)) return [];
  return dataset.rules.filter(rule => rule.formula.kind === 'event' &&
    rule.formula.trigger === event.trigger && active(rule, event.date))
    .map(rule => {
      const status = applicability(rule, event.facts);
      return {rule, status, item: status === 'confirmed' ?
        occurrence(rule, event.date, addDays(event.date, rule.formula.days), dataset.amendments, asOf) : null};
    }).filter(result => result.status !== 'outside-scope');
}

export function directory(rules, {query = '', industries = [], entity = '', state = '', all = false} = {}) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return rules.filter(rule => {
    if (state === 'central' && rule.state !== null) return false;
    const included = all || rule.classification === 'common' || query.trim() ||
      rule.industries.some(industry => industries.includes(industry)) ||
      (entity && rule.entities.includes(entity)) || (state && state === rule.state);
    const haystack = [rule.title, rule.form, rule.law, rule.authority, rule.purpose, rule.conditions,
      ...rule.industries, ...rule.entities, rule.state].join(' ').toLowerCase();
    return included && terms.every(term => haystack.includes(term));
  });
}

// A release policy, not a retrieval result. Keep the historical records and do not poll paused endpoints.
export const sourcePauseReason = id => ['cbdt-circulars','cbdt-notifications','cbdt-press'].includes(id)
  ? 'Automatic CBDT monitoring paused after official access denial (HTTP 403); check Income Tax notices manually.' : null;
export function feedHealth(source, now = new Date()) {
  if (sourcePauseReason(source.id) || source.paused === true) return 'Paused';
  if (source.error && !(source.failureCount===0 && source.lastSuccess)) return 'Failed';
  if (!source.lastSuccess) return 'Awaiting first check';
  return +now - Date.parse(source.lastSuccess) >= 6 * 3_600_000 ? 'Stale' : source.error ? 'Partial · entries withheld' : 'Current';
}

// Conservative title-based selection. A matching notice is not a verified amendment.
export function deadlineNotice(item){
  const title=String(item?.title??'');
  if(/\b(draft|consultation|proposal|proposed)\b/i.test(title))return false;
  return /\b(?:due dates?|deadlines?|last dates?|time limits?|filing dates?|payment dates?)\b/i.test(title)||(/\b(?:extension|extend(?:ed|ing)?|relaxation)\b/i.test(title)&&/\b(?:timeline|time line|filing|furnishing|submission|payment|return|statement|reporting)\b/i.test(title));
}

export function nextOccurrences(dataset,today){
 const next=new Map();
 for(const item of calendar(dataset,today,addDays(today,366),today))if(!next.has(item.rule.id))next.set(item.rule.id,item);
 return next;
}
export function sortDirectory(rules,next){
 const rank=r=>next.has(r.id)?0:r.formula.kind==='event'?2:r.formula.kind==='continuous'?3:1;
 return [...rules].sort((a,b)=>rank(a)-rank(b)||(next.get(a.id)?.due??'').localeCompare(next.get(b.id)?.due??'')||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
