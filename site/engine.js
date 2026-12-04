const day = 86_400_000;
export const iso = date => date.toISOString().slice(0, 10);
export const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && iso(new Date(value)) === value;
export const addDays = (value, days) => iso(new Date(Date.parse(value) + days * day));
export const daysBetween = (start, end) => (Date.parse(end) - Date.parse(start)) / day;
export const todayIST = (now = new Date()) => iso(new Date(+now + 330 * 60_000));
export const inWindow = (due, today) => due >= today && due <= addDays(today, 7);
export const compare = (a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id);
export const active = (rule, date) => rule.status === 'verified' &&
  date >= rule.effectiveFrom && (!rule.effectiveTo || date <= rule.effectiveTo);

export function applicability(rule, facts) {
  const entries = Object.entries(rule.requires);
  if (entries.some(([key, value]) => facts[key] != null && facts[key] !== value)) return 'outside-scope';
  return entries.some(([key]) => facts[key] == null) ? 'potential' : 'confirmed';
}

export function occurrence(rule, period, original, amendments, asOf) {
  const history = amendments.filter(item => item.status === 'approved' && item.kind === 'extension' &&
    item.ruleId === rule.id && item.scope === rule.scope && item.period === period &&
    item.published <= asOf && item.effective <= asOf).sort((a, b) => a.sequence - b.sequence);
  return {id: JSON.stringify([rule.id, period, rule.scope]), rule, period, original,
    due: history.at(-1)?.due ?? original, history};
}

export function calendar(dataset, start, end, asOf = todayIST()) {
  const results = new Map();
  const overrides = dataset.amendments.filter(item => item.due >= start && item.due <= end);
  const months = new Set(overrides.map(item => item.period.slice(0, 7)));
  const cursor = new Date(start.slice(0, 7) + '-01');
  cursor.setUTCMonth(cursor.getUTCMonth() - 2);
  while (iso(cursor) <= end) {
    months.add(iso(cursor).slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  for (const rule of dataset.rules) {
    for (const month of months) {
      const formula = rule.formula;
      if (!active(rule, month + '-01')) continue;
      const next = new Date(month + '-01');
      next.setUTCMonth(next.getUTCMonth() + 1);
      let due;
      let period = month;
      if (formula.kind === 'monthly') due = addDays(iso(next), formula.day - 1);
      if (formula.kind === 'annual' && month.endsWith('-03')) {
        const year = Number(month.slice(0, 4));
        period = 'FY ' + (year - 1) + '–' + year;
        due = year + '-05-31';
      }
      if (!due) continue;
      const item = occurrence(rule, period, due, dataset.amendments, asOf);
      if (item.due >= start && item.due <= end) results.set(item.id, item);
    }
    if (rule.formula.kind !== 'annual') continue;
    for (const override of overrides.filter(item => item.ruleId === rule.id)) {
      const year = Number(override.period.slice(-4));
      if (!active(rule, year + '-03-01')) continue;
      const item = occurrence(rule, override.period, year + '-05-31', dataset.amendments, asOf);
      if (item.due >= start && item.due <= end) results.set(item.id, item);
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

export function feedHealth(source, now = new Date()) {
  if (source.error) return 'Failed';
  if (!source.lastSuccess) return 'Awaiting first check';
  return +now - Date.parse(source.lastSuccess) >= 6 * 3_600_000 ? 'Stale' : 'Current';
}
