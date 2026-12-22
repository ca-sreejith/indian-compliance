import {plainTitle,findRules,trackKey,trackedOccurrence,makeTracked,validTracked} from './discovery.js';
import {validDate, addDays, todayIST, inWindow, daysBetween, calendar, directory, eventResults, compare, feedHealth, sourcePauseReason, deadlineNotice, nextOccurrences, sortDirectory} from './engine.js';

const main = document.querySelector('main');
const repo = 'https://github.com/ca-sreejith/indian-compliance';
const fmt = date => new Intl.DateTimeFormat('en-IN', {weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date));
const esc = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
const tag = value => '<span class="tag">'+esc(value)+'</span>';
const link = (href, label) => '<a href="'+esc(href)+'">'+esc(label)+'</a>';
const scopeLabels = rule => [...new Set([rule.state,rule.localAuthority,...rule.industries,...rule.entities,...rule.registrations,
  rule.requires?.principalPlaceGroup==='group-a'?'QRMP · Group A states/UTs':rule.requires?.principalPlaceGroup==='group-b'?'QRMP · Group B states/UTs':null].filter(Boolean))];
const pills = rule => (scopeLabels(rule).length?scopeLabels(rule):['Central']).map(tag).join('');
const states=['Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'];
const entities=['Individual','HUF','Sole proprietor','Partnership','LLP','Company','Private limited company','Public limited company','One Person Company','Trust','Society'];
const companyTypes=new Set(['Private limited company','Public limited company','One Person Company']);
const directoryEntity=value=>companyTypes.has(value)?'Company':value;
const periodLabel=item=>{
 if(item.rule.formula.kind==='event')return 'Event: '+fmt(item.period);
 if(/^\d{4}-\d{2}$/.test(item.period))return new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(item.period+'-01'));
 const quarter=/^(\d{4})-Q([1-4])$/.exec(item.period);
 if(quarter)return ['Jan–Mar','Apr–Jun','Jul–Sep','Oct–Dec'][Number(quarter[2])-1]+' '+quarter[1];
 return item.period;
};
const frequency=rule=>rule.id.startsWith('it-advance-')?'Instalment':({monthly:'Monthly',quarterly:'Quarterly',annual:'Annual',event:'On event',continuous:'Ongoing'})[rule.formula.kind];
const dueText=(item,today)=>{const n=daysBetween(today,item.due);return n===0?'Due today':n===1?'1 day left':n<0?'Past date':n+' days left';};
const urgency=(item,today)=>daysBetween(today,item.due)<=2?'urgent':daysBetween(today,item.due)<=5?'soon':'later';
const portalButton=rule=>rule.portal?'<a class="button file-button" href="'+esc(rule.portal)+'" target="_blank" rel="noopener noreferrer">File on '+esc(shortAuthority(rule))+' portal</a>':'';
const applies=rule=>rule.appliesTo||rule.conditions;
let nextByRule=new Map();

const get = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('ice:'+key)) ?? fallback; } catch { return fallback; }
};
function set(key, value) {
  try { localStorage.setItem('ice:'+key,JSON.stringify(value)); return true; } catch { return false; }
}

const theme = document.querySelector('#theme');
function applyTheme(value) {
  document.documentElement.dataset.theme = value;
  theme.textContent = value === 'dark' ? 'Light mode' : 'Dark mode';
}
applyTheme(get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
theme.onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  set('theme', next);
};

const empty = message => '<p class="empty muted">'+esc(message)+'</p>';
const heading = (title, description) => '<h1>'+esc(title)+'</h1><p class="muted">'+esc(description)+'</p>';
const option = value => '<option>'+esc(value)+'</option>';
let data, feed, lastDay, stopCarousel=()=>{};
let tracked=get('tracked',[]);
tracked=Array.isArray(tracked)?tracked.filter(validTracked):[];
const trackedButton=(item)=>item?'<button type="button" class="track-button" data-track="'+esc(item.rule.id)+'" data-period="'+esc(item.period)+'"'+(tracked.some(r=>r.key===trackKey(item))?' disabled':'')+'>'+ (tracked.some(r=>r.key===trackKey(item))?'Tracked':'Track deadline')+'</button>':'';
const coverageNotice=()=>'<p class="notice coverage-warning"><strong>Partial coverage · '+data.rules.length+' source-linked records.</strong> Missing records do not mean no obligation. CBDT monitoring paused; extensions may be missing. '+link('#about','Coverage')+' · '+link('#updates','Source status')+'</p>';
function csvDownload(filename,rows){
 const csvCell=value=>{let str=String(value??'');if(/^[=+@\-\t\r]/.test(str))str="'"+str;return '"'+str.replaceAll('"','""')+'"';};
 const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function quickSearch(){return '<form id="quick-search" class="quick-search"><label for="quick-query">Find a compliance</label><div class="tools"><input id="quick-query" type="search" placeholder="e.g. ITR, GSTR-1, section 139" required><button type="submit">Search</button></div></form>';}
function searchSetup(){main.querySelector('#quick-search')?.addEventListener('submit',e=>{e.preventDefault();location.hash='#compliances/search/'+encodeURIComponent(main.querySelector('#quick-query').value.trim());});}
main.addEventListener('click',e=>{
 const exportButton=e.target.closest('.calendar-export');if(exportButton){reminder(exportButton.dataset.title,exportButton.dataset.due);return;}
 const button=e.target.closest('[data-track]');if(!button)return;
 const item=nextByRule.get(button.dataset.track);
 if(!item||item.period!==button.dataset.period){button.textContent='Date changed; reopen record';return;}
 if(tracked.some(r=>r.key===trackKey(item)))return;
 const next=[...tracked,makeTracked(item)];
 if(!set('tracked',next)){button.textContent='Unable to save on this browser';return;}
 tracked=next;button.disabled=true;button.textContent='Tracked';
 main.querySelectorAll('[data-track]').forEach(b=>{if(b.dataset.track===item.rule.id&&b.dataset.period===item.period){b.disabled=true;b.textContent='Tracked';}});
});
let saved = get('events', []);
if (!Array.isArray(saved)) saved = [];
saved = saved.filter(event => event && typeof event.id === 'string' && validDate(event.date) && event.facts && typeof event.facts === 'object');

function detail(rule,today){
 const item=nextByRule.get(rule.id);
 const next=item?'<p class="detail-date"><strong>'+esc(fmt(item.due))+'</strong><br><span>For '+esc(periodLabel(item))+'</span></p>': '<p class="detail-date">'+esc(frequency(rule)==='On event'?formulaText(rule):frequency(rule)==='Ongoing'?'Ongoing':'No upcoming date in supported period')+'</p>';
 return '<div class="record-detail"><p>'+esc(rule.purpose)+'</p>'+next+
 (item?.history.length?'<p class="extension-note">Extended from '+esc(fmt(item.original))+' to '+esc(fmt(item.due))+' · '+link(item.history.at(-1).source,'Notice')+'</p>':'')+
 '<h3>Applies to</h3><p>'+esc(applies(rule))+'</p>'+
 (applies(rule)!==rule.conditions?'<details class="legal-conditions"><summary>Full applicability and exceptions</summary><p>'+esc(rule.conditions)+'</p></details>':'')+
 '<div class="tools">'+portalButton(rule)+trackedButton(item)+(item?'<button type="button" class="calendar-export" data-due="'+esc(item.due)+'" data-title="'+esc(rule.title)+'">Calendar reminder (.ics)</button>':'')+'</div><p class="detail-source">'+rule.sources.map((s,i)=>link(s,i===0?'Official source':'Source '+(i+1))).join(' · ')+' · Checked on '+esc(fmt(rule.verifiedOn))+(rule.reviewer?' · Reviewed by '+esc(rule.reviewer):' · Not independently reviewed')+'<br>'+esc(rule.reference)+'</p></div>';
}
function directoryRow(rule,today){
 const item=nextByRule.get(rule.id),label=item?dueText(item,today):rule.formula.kind==='event'?'On event':rule.formula.kind==='continuous'?'Ongoing':'No upcoming date';
 return '<details class="rule directory-row" id="rule-'+esc(rule.id)+'"><summary><span class="directory-main"><strong>'+esc(plainTitle(rule))+'</strong>'+(plainTitle(rule)!==rule.title?'<small>'+esc(rule.title)+'</small>':'')+'<small>'+esc(shortAuthority(rule))+' · '+esc(frequency(rule))+(Object.keys(rule.requires||{}).length>1?' · Conditional':'')+'</small>'+(item?'<small>'+esc(fmt(item.due))+'</small>':'')+'</span><span class="due-pill '+(item?urgency(item,today):'')+'">'+esc(label)+'</span><span aria-hidden="true" class="row-chevron">›</span></summary>'+detail(rule,today)+'</details>';
}

function formulaText(rule) {
  const formula = rule.formula;
  if(formula.kind==='event') return formula.days+' calendar days after '+formula.trigger.toLowerCase();
  if(formula.kind==='monthly'&&formula.offsetDays!==undefined) return formula.offsetDays+' calendar days after month end';
  if(formula.kind==='monthly') return 'Day '+formula.day+' of the following month'+(formula.months?' (for specified months only)':'');
  if(formula.kind==='quarterly') return 'Day '+formula.day+' of the month after quarter end'+(formula.marchOffsetMonths===2?' (March quarter: '+formula.day+' May)':'');
  if(formula.kind==='annual'){
    if(formula.offsetDays!==undefined) return formula.offsetDays+' calendar days after financial year end';
    const date = new Date(Date.UTC(2024,formula.dueMonth-1,formula.dueDay));
    return 'Annually on '+new Intl.DateTimeFormat('en-IN',{month:'long',day:'numeric',timeZone:'UTC'}).format(date);
  }
  return 'Continuous duty';
}

function dateLabel(item,today) {
  const days=daysBetween(today,item.due);
  const tone=days<=2?'urgent':days<=5?'soon':'later';
  const label=days===0?'Due today':days<0?'Past date':days+' '+(days===1?'day':'days')+' left';
  return '<div class="deadline-block"><div class="date">'+fmt(item.due)+'</div><small class="'+tone+'">'+label+'</small>'+
    (item.history.length?'<div class="extension-note"><small>Original: <s>'+fmt(item.original)+'</s></small><br><span class="extension-tag">Deadline extended</span> · '+link(item.history.at(-1).source,'Official notice')+'</div>':'')+'</div>';
}

function row(item,today) {
  return '<article class="row"><div><h3>'+link('#compliances/'+item.rule.id,item.rule.title)+'</h3><p class="muted">'+
    esc(item.rule.law)+' · '+esc(periodLabel(item))+'</p><p>'+pills(item.rule)+'</p></div>'+dateLabel(item,today)+'</article>';
}

function sourceStatus() {
  if (!feed.sources.length) return '<p class="notice">Source status unavailable. An empty list does not establish that no notices were published.</p>';
  return feed.sources.map(source => '<p class="notice">'+esc(source.label)+' · <strong>'+feedHealth(source)+
    '</strong> · Last success '+esc(source.lastSuccess ? itm(source.lastSuccess) : 'unavailable')+
    ' · Last attempt '+esc(source.lastAttempt ? itm(source.lastAttempt) : 'unavailable')+
    (sourcePauseReason(source.id) ? ' · '+esc(sourcePauseReason(source.id)) : '')+
    (source.error ? ' · '+esc((feedHealth(source)==='Paused'?'Previous error: ':'')+source.error) : '')+'</p>').join('');
}
const itm = value => new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
const deadlineItems=()=>feed.items.filter(deadlineNotice);
function updateCards(items) {
  return items.length ? '<div class="grid">'+items.map(item=>'<article class="panel"><small>'+esc(item.authority)+
    ' · '+fmt(item.date)+' · '+esc(item.type ?? 'Unclassified')+'</small><h3>'+link(item.url,item.title)+'</h3>'+
    (item.number ? '<p>'+esc(item.number)+'</p>' : '')+
    (item.candidate ? '<p class="muted">'+esc(item.candidate)+' · Awaiting legal review</p><p><a href="'+repo+'/issues?q='+encodeURIComponent('"Deadline review: '+item.id+'"')+'">Find legal review record</a></p>' : '')+
    '<small>Retrieved '+esc(itm(item.retrievedAt))+(item.corrections.length ? ' · '+item.corrections.length+' metadata correction(s)' : '')+'</small>'+
    (item.corrections.length ? '<details><summary>Correction history</summary><ul>'+item.corrections.map(change=>
      '<li>'+esc(change.title)+' · '+fmt(change.date)+' · seen '+esc(itm(change.replacedAt))+'</li>').join('')+'</ul></details>' : '')+
    '</article>').join('')+'</div>' : empty('No deadline-related announcements found in the monitored sources. Other authorities may have issued changes.');
}

// Original accessible flip-card interaction; the front has no action footer.
function shortAuthority(rule){
 return ({'CBIC / GST Network':'GST','Income Tax Department / CBDT':'Income Tax','Ministry of Corporate Affairs':'MCA','Kerala Labour Commissionerate':'Kerala Labour','Directorate General of Foreign Trade':'DGFT'})[rule.authority]||rule.authority;
}
const flipIcon='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.5 7a8 8 0 0 1 13-1L20 12M4 12l1.5 6a8 8 0 0 0 13-1"/></svg>';
function deadlineCard(item,today){
 const rule=item.rule, label=dueText(item,today);
 return '<article class="home-flip" data-flipped="false" tabindex="0" aria-label="'+esc(rule.title+' · '+label+' · Press Enter or Space to flip')+'"><div class="home-flip-inner">'+
 '<div class="home-flip-face home-flip-front"><div class="home-card-top"><span class="category-dot">'+esc(shortAuthority(rule))+'</span><span class="due-pill '+urgency(item,today)+'">'+esc(label)+'</span></div>'+
 '<div class="home-card-middle"><h3>'+esc(rule.form||rule.title)+'</h3><p class="home-card-title">'+(rule.form&&rule.title!==rule.form?esc(rule.title):'')+'</p><p class="home-card-date">'+esc(fmt(item.due))+'</p><p class="muted">For '+esc(periodLabel(item))+'</p>'+(item.history.length?'<p class="muted">Extended from '+esc(fmt(item.original))+'</p>':'')+'</div>'+
 '<div class="front-actions">'+trackedButton(item)+link('#compliances/'+rule.id,'View details')+'<span class="home-flip-icon">'+flipIcon+'</span></div></div>'+
 '<div class="home-flip-face home-flip-back" inert aria-hidden="true"><div class="back-content"><h3>'+esc(rule.form||rule.title)+'</h3><p><strong>Applies to</strong><span class="applies-clamp">'+esc(applies(rule))+'</span></p>'+
 ((rule.documents||rule.preparation)?'<p><strong>What you need ready</strong><span>'+esc(rule.documents||rule.preparation)+'</span></p>':'')+
 (rule.lateFee?'<p><strong>Late fee</strong><span>'+esc(rule.lateFee)+'</span></p>':'')+(rule.tip?'<p><strong>Tip</strong><span>'+esc(rule.tip)+'</span></p>':'')+'</div>'+
 '<div class="back-actions">'+portalButton(rule)+'<button type="button" class="reminder" data-due="'+esc(item.due)+'" data-title="'+esc(rule.title)+'">Add reminder</button><div class="back-links">'+link('#compliances/'+rule.id,'View details →')+'<button type="button" class="back-flip" aria-label="Flip back">'+flipIcon+'</button></div></div></div></div></article>';
}
function reminder(title,due){
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const icsEscape=s=>String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const date=due.replaceAll('-','');
 const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Indian Compliance Engine//Deadline//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@indian-compliance','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date,'DTEND;VALUE=DATE:'+addDays(due,1).replaceAll('-',''),'SUMMARY:'+icsEscape(title),'DESCRIPTION:Confirm the applicable due date on the official portal.','BEGIN:VALARM','TRIGGER:-P2D','ACTION:DISPLAY','DESCRIPTION:Compliance deadline in two days','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
 const url=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='compliance-'+due+'.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function setupCarousel(strip,count){
 if(!strip)return;
 strip.querySelectorAll('.home-flip').forEach(card=>{
  const front=card.querySelector('.home-flip-front'),back=card.querySelector('.home-flip-back');
  const flip=()=>{const open=card.dataset.flipped!=='true';card.dataset.flipped=String(open);front.inert=open;back.inert=!open;front.setAttribute('aria-hidden',String(open));back.setAttribute('aria-hidden',String(!open));if(!open)card.focus({preventScroll:true});};
  card.onclick=e=>{if(e.target.closest('.reminder')){const b=e.target.closest('.reminder');reminder(b.dataset.title,b.dataset.due);return;}if(e.target.closest('a')||e.target.closest('button:not(.back-flip)'))return;flip();};
  card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();flip();}};
 });
 if(count<2)return;
 const controls=document.createElement('div');controls.className='carousel-controls';
 controls.innerHTML='<button type="button" aria-label="Previous card">←</button><button type="button" aria-label="Next card">→</button>';
 strip.before(controls);
 const [prev,next]=controls.children;
 const step=direction=>strip.scrollBy({left:direction*((strip.firstElementChild?.offsetWidth||280)+16),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 prev.onclick=()=>step(-1);next.onclick=()=>step(1);
 const update=()=>{controls.hidden=strip.scrollWidth<=strip.clientWidth+4;};
 const observer=new ResizeObserver(update);observer.observe(strip);update();
 const prior=stopCarousel;stopCarousel=()=>{prior();observer.disconnect();};
}
function homeOverview(list,today){
 const next=list[0],days=Array.from({length:8},(_,i)=>addDays(today,i));
 return '<div class="home-overview"><div class="next-due"><small>Next due</small>'+(next?'<strong>'+esc(next.rule.form||next.rule.title)+'</strong><span>'+esc(fmt(next.due))+' · '+esc(dueText(next,today))+'</span>':'<strong>No covered deadlines in this window</strong>')+'</div><div class="week-strip" aria-label="Today and next seven days">'+days.map(day=>'<div class="week-day'+(day===today?' today':'')+'" aria-label="'+esc(fmt(day)+(list.some(x=>x.due===day)?', deadline':'') )+'"><small>'+esc(new Intl.DateTimeFormat('en-IN',{weekday:'short',timeZone:'UTC'}).format(new Date(day)))+'</small><strong>'+Number(day.slice(-2))+'</strong><span class="week-dot'+(list.some(x=>x.due===day)?' has-deadline':'')+'" aria-hidden="true"></span></div>').join('')+'</div></div>';
}
function home(today) {
  const end=addDays(today,7);
  const list=calendar(data,today,end,today);
  const common=list.filter(item=>item.rule.classification==='common');
  const special=list.filter(item=>item.rule.classification!=='common');
  const local=saved.flatMap(event=>eventResults(data,event,today).map(result=>result.item)
    .filter(item=>item && inWindow(item.due,today)).map(item=>({...item,id:item.id+event.id}))).sort(compare);
  main.innerHTML='<div class="hero"><p class="eyebrow">INDIA · COMPLIANCE CALENDAR</p><h1>Stay ahead of deadlines.</h1>'+
    '<p class="hero-dates">'+fmt(today)+' – '+fmt(end)+'</p>'+quickSearch()+'<div class="hero-actions">'+link('#discover','Find my compliances')+link('#compliances','Browse library')+link('#tracker','My compliances')+link('#events','Deadline calculator')+'</div></div>'+coverageNotice()+

    '<section id="home-dates"><div class="section-head"><h2>Upcoming common compliances</h2>'+link('#compliances','View directory')+'</div>'+
    homeOverview([...list,...local].sort(compare),today)+(common.length?'<div class="deadline-strip" id="common" role="region" aria-label="Upcoming common compliance cards" tabindex="0">'+common.map(item=>deadlineCard(item,today)).join('')+'</div>':empty('No dates for covered common rules in this window.'))+'</section>'+
    '<section><div class="section-head"><h2>Other upcoming compliances</h2>'+link('#compliances/all','View all obligations')+'</div>'+
    (special.length?'<div class="deadline-strip" id="special" role="region" aria-label="Specialised deadline cards" tabindex="0">'+
      special.map(item=>deadlineCard(item,today)).join('')+
      '</div>':empty('No dates for covered specialised rules in this window.'))+'</section>'+
    '<section><div class="section-head"><h2>Saved event deadlines</h2>'+link('#events','Open event calculator')+'</div>'+
    (local.length?local.map(item=>row(item,today)).join(''):empty('No saved event deadlines in this window.'))+'</section>'+
    '<section><div class="section-head"><h2>Deadline updates</h2>'+link('#updates','View all')+'</div>'+updateCards(deadlineItems().slice(0,3))+'</section>';
  searchSetup();
  setupCarousel(main.querySelector('#common'),common.length);
  setupCarousel(main.querySelector('#special'),special.length);
}

function categoryAccordion(){
  const categories=[...new Set(data.rules.map(rule=>rule.authority))];
  return '<section class="category-section"><h2>Browse by authority</h2><div class="category-accordion" aria-label="Compliance authorities">'+categories.map((name,index)=>'<details'+(index===0?' open':'')+'><summary>'+esc(name)+'</summary><div class="category-content">'+data.rules.filter(r=>r.authority===name).map(r=>'<p>'+link('#compliances/'+r.id,r.title)+'</p>').join('')+'</div></details>').join('')+'</div></section>';
}
function compliances(today, target, initialQuery='') {
  main.innerHTML=heading('Compliance directory','Search forms, sections and laws. Use filters to narrow the results or expand discovery.')+
    coverageNotice()+
    '<form id="directory"><div class="filters"><label>Search obligations<input name="query" type="search" placeholder="Form, section, authority or law"></label>'+
    '<details><summary>Add industry-specific compliances</summary><label>Find industry<input id="industry-query" type="search"></label><div class="checks">'+
    data.industries.map(value=>'<label><input type="checkbox" name="industry" value="'+esc(value)+'">'+esc(value)+'</label>').join('')+'</div></details>'+
    '<label><span id="entity-label">Entity</span><select aria-labelledby="entity-label" name="entity"><option value="">Any</option>'+entities.map(option).join('')+'</select></label>'+
    '<label><span id="state-label">State or UT</span><select name="state" aria-labelledby="state-label"><option value="">Any</option><option value="central">Central only</option>'+states.map(option).join('')+'</select></label><label>Authority<select name="authority"><option value="">Any</option>'+[...new Set(data.rules.map(r=>r.authority))].map(option).join('')+'</select></label><label>Frequency<select name="kind"><option value="">Any</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option><option value="event">Event-based</option><option value="continuous">Ongoing</option></select></label></div>'+
    '<div class="tools"><button>Apply</button><button type="reset">Reset</button><label><input name="all" type="checkbox"> Show full directory</label><label><input name="narrow" type="checkbox" checked> Narrow by selected filters</label><label><input name="compact" type="checkbox"> Compact professional view</label><button id="export-directory" type="button">Export results CSV</button></div></form>'+
    '<p class="muted">Narrow mode excludes conflicting recorded tags but retains general records. Uncheck it to add industry, entity and state records to the common set. Neither mode establishes legal applicability.</p>'+
    '<div id="directory-chips" class="filter-chips"></div><p id="count" role="status"></p><p id="filter-coverage" class="muted"></p><div id="results"></div><p class="muted">Filters show what may apply, not a personal determination.</p>'+categoryAccordion();
  const form=main.querySelector('form'), results=main.querySelector('#results'), count=main.querySelector('#count');
  const prefs=get('directory',{})||{};
  if(!target){
    for(const el of form.querySelectorAll('[name="industry"]'))el.checked=Array.isArray(prefs.industries)&&prefs.industries.includes(el.value);
    form.elements.entity.value=entities.includes(prefs.entity)?prefs.entity:'';
    form.elements.state.value=states.includes(prefs.state)||prefs.state==='central'?prefs.state:'';
    form.elements.all.checked=prefs.all===true;
    form.elements.narrow.checked=prefs.narrow!==false;
    form.elements.compact.checked=prefs.compact===true;
  }else form.elements.all.checked=true;
  if(initialQuery){form.reset();form.elements.query.value=initialQuery;form.elements.all.checked=true;}
  const accordion=main.querySelector('.category-accordion');
  accordion.addEventListener('toggle',event=>{if(event.target.open)for(const panel of accordion.querySelectorAll('details'))if(panel!==event.target)panel.open=false;},true);
  function list(){
    const values=new FormData(form);
    const matches=sortDirectory(findRules(data.rules,{query:values.get('query'),industries:values.getAll('industry'),
      entity:directoryEntity(values.get('entity')),state:values.get('state'),all:values.has('all'),authority:values.get('authority'),kind:values.get('kind'),narrow:values.has('narrow')&&(!!values.get('entity')||!!values.get('state')||values.getAll('industry').length>0)}),nextByRule);
    main.querySelector('#export-directory').disabled=!matches.length;
    main.querySelector('#export-directory').onclick=()=>csvDownload('compliance-register.csv',[
      ['Compliance','Authority','Frequency','Next date (standard or recorded revision)','Period','Official source','Checked on','Coverage note'],
      ...matches.map(r=>[r.title,r.authority,frequency(r),nextByRule.get(r.id)?.due??'',nextByRule.get(r.id)?.period??'',r.sources[0],r.verifiedOn,'Partial coverage; verify applicability and updates'])
    ]);
    const state=values.get('state'),entity=values.get('entity'),industries=values.getAll('industry');
    const warnings=[];
    if(state&&state!=='central'&&!data.rules.some(r=>r.state===state))warnings.push('No verified state-specific rules for '+state+' yet; central records may still appear.');
    if(entity&&!data.rules.some(r=>r.entities.includes(directoryEntity(entity))))warnings.push('No dedicated entity rules implemented for '+entity+' yet.');
    if(companyTypes.has(entity))warnings.push('General company obligations are shown; company subtype conditions still require verification.');
    for(const industry of industries)if(!data.rules.some(r=>r.industries.includes(industry)))warnings.push('No dedicated industry records for '+industry+' yet.');
    main.querySelector('#filter-coverage').textContent=warnings.join(' ');
    count.textContent=matches.length+(matches.length===1?' compliance':' compliances');
    const chips=[...industries.map(x=>['industry',x,x]),...(entity?[['entity',entity,entity]]:[]),...(state?[['state',state,state==='central'?'Central only':state]]:[]),...(values.get('query')?[['query',values.get('query'),values.get('query')]]:[]),...(values.has('all')?[['all','all','Full directory']]:[])];
    main.querySelector('#directory-chips').innerHTML=chips.map(([key,value,label])=>'<button type="button" data-filter="'+key+'" data-value="'+esc(value)+'" aria-label="Remove '+esc(label)+'">'+esc(label)+' ×</button>').join('');
    results.innerHTML=matches.length?(values.has('compact')?'<div class="professional-wrap" tabindex="0" role="region" aria-label="Professional compliance register"><table class="professional-table"><thead><tr><th scope="col">Compliance</th><th scope="col">Authority</th><th scope="col">Frequency</th><th scope="col">Next due</th></tr></thead><tbody>'+matches.map(r=>'<tr><td>'+link('#compliances/'+r.id,r.title)+'</td><td>'+esc(shortAuthority(r))+'</td><td>'+esc(frequency(r))+'</td><td>'+esc(nextByRule.has(r.id)?fmt(nextByRule.get(r.id).due):frequency(r)==='On event'?'On event':'—')+'</td></tr>').join('')+'</tbody></table></div>':matches.map(rule=>directoryRow(rule,today)).join('')):'<div class="empty"><p>No matching supported record. The obligation may be outside current coverage; check the responsible official authority.</p><button type="button" id="reset-empty">Reset</button></div>';
    results.querySelector('#reset-empty')?.addEventListener('click',()=>form.reset());
  }
  main.querySelector('#directory-chips').onclick=e=>{const b=e.target.closest('button[data-filter]');if(!b)return;const k=b.dataset.filter;if(k==='industry'){for(const el of form.querySelectorAll('[name="industry"]'))if(el.value===b.dataset.value)el.checked=false;}else if(k==='all')form.elements.all.checked=false;else form.elements[k].value='';form.requestSubmit();};
  form.elements.query.oninput=()=>list();
  form.elements.compact.onchange=()=>form.requestSubmit();
  form.onsubmit=event=>{event.preventDefault();const values=new FormData(form);set('directory',{industries:values.getAll('industry'),entity:values.get('entity'),state:values.get('state'),all:values.has('all'),narrow:values.has('narrow'),compact:values.has('compact')});list();};
  form.onreset=event=>{event.preventDefault();for(const el of form.querySelectorAll('[name="industry"],[name="all"]'))el.checked=false;form.elements.entity.value='';form.elements.state.value='';form.elements.query.value='';form.elements.authority.value='';form.elements.kind.value='';form.elements.narrow.checked=true;form.elements.compact.checked=false;form.querySelector('#industry-query').value='';set('directory',{});form.querySelector('#industry-query').dispatchEvent(new Event('input'));list();};
  main.querySelector('#industry-query').oninput=event=>{
    for(const label of main.querySelectorAll('.checks label')) label.hidden=!label.textContent.toLowerCase().includes(event.target.value.toLowerCase());
  };
  list();
  const selected=document.getElementById('rule-'+target);
  if(selected){selected.open=true; requestAnimationFrame(()=>selected.scrollIntoView({block:'start'}));}
}

function discover(today){
 main.innerHTML=heading('Find my compliances','Create a preliminary checklist from covered records. This does not establish whether you must file.')+coverageNotice()+
 '<form id="discovery" class="panel"><div class="filters"><label>What are you?<select name="entity" required><option value="">Choose entity</option>'+entities.map(option).join('')+'</select></label><label>Where are you based?<select name="state" required><option value="">Choose state</option>'+states.map(option).join('')+'</select></label><label>GST filing arrangement<select name="gst"><option value="">Not sure</option><option value="none">Not GST registered</option><option value="monthly">Regular monthly</option><option value="qrmp">QRMP</option><option value="composition">Composition scheme</option></select></label><label>Business activity<select name="industry"><option value="">Not sure / other</option>'+data.industries.map(option).join('')+'</select></label></div><div class="tools"><button>Find possible obligations</button>'+link('#compliances','Browse all records')+'</div></form><p id="discover-count" role="status"></p><div id="discover-results"></div>';
 const form=main.querySelector('#discovery');
 form.onsubmit=e=>{
  e.preventDefault();const v=new FormData(form),entity=directoryEntity(v.get('entity')),state=v.get('state'),industry=v.get('industry'),gst=v.get('gst');
  let rules=findRules(data.rules,{all:true,entity,state,industries:industry?[industry]:[],narrow:true});
  // Only exclude explicitly conflicting categories; separate registration types
  // and facts remain unknown. Never infer filing responsibility from a tag.
  if(gst==='none')rules=rules.filter(r=>!r.registrations.some(x=>['GST regular monthly','GST QRMP','GST composition'].includes(x)));
  else if(gst)rules=rules.filter(r=>!r.registrations.some(x=>({'GST regular monthly':'monthly','GST QRMP':'qrmp','GST composition':'composition'})[x]&&({'GST regular monthly':'monthly','GST QRMP':'qrmp','GST composition':'composition'})[x]!==gst));
  rules=sortDirectory(rules,nextByRule);
  main.querySelector('#discover-count').textContent=rules.length+' possible covered obligations · verify each before tracking';
  main.querySelector('#discover-results').innerHTML='<p class="notice">Results use recorded tags and your answers, not a full legal assessment. Other facts, thresholds, relief and registrations remain unknown. '+(state!=='Kerala'?'State-specific rules for your state are not yet implemented.':'Kerala coverage is partial.')+'</p>'+rules.map(r=>directoryRow(r,today)).join('');
 };
}
function tracker(today){
 const rows=tracked.map(r=>({record:r,item:trackedOccurrence(data,r,today)})).sort((a,b)=>(a.item?.due||a.record.due).localeCompare(b.item?.due||b.record.due));
 const overdue=rows.filter(x=>x.item&&x.record.status==='pending'&&x.item.due<today).length;
 const upcoming=rows.filter(x=>x.item&&x.record.status==='pending'&&x.item.due>=today).length;
 const completed=rows.filter(x=>x.record.status==='completed').length;
 main.innerHTML=heading('My compliances','Track individual filing periods on this device. A saved date is not a confirmation of applicability.')+coverageNotice()+
 '<div class="tracker-stats"><div><small>Upcoming</small><strong>'+upcoming+'</strong></div><div><small>Overdue</small><strong>'+overdue+'</strong></div><div><small>Completed</small><strong>'+completed+'</strong></div></div>'+
 '<div class="tools">'+link('#compliances','Add from library')+link('#discover','Discover obligations')+link('#events','Saved event deadlines')+'<button id="export-tracker" type="button"'+(!rows.length?' disabled':'')+'>Export tracker CSV</button></div><p class="muted">No account or cloud sync. Calendar exports are snapshots; manually check new extensions. A completed period does not mark future periods complete.</p><div id="tracked-list">'+
 (rows.length?rows.map(({record:r,item},i)=>'<article class="panel track-row"><h3>'+link('#compliances/'+r.ruleId,r.title)+'</h3><p>'+esc(item?periodLabel(item):r.period)+' · '+esc(item?fmt(item.due):'Last saved: '+fmt(r.due))+'</p>'+
 (!item?'<p class="notice">Current date could not be resolved; do not rely on the saved date.</p>':item.due!==r.due?'<p class="notice">Date changed since saving: '+esc(fmt(r.due))+' → '+esc(fmt(item.due))+'</p>':'')+
 '<label>Status for '+esc(r.title)+' · '+esc(r.period)+'<select data-track-status="'+i+'">'+[['pending','Pending'],['completed','Completed'],['not-applicable','Not applicable']].map(([k,v])=>'<option value="'+k+'"'+(r.status===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label><div class="tools">'+(item?'<button class="calendar-export" data-due="'+esc(item.due)+'" data-title="'+esc(r.title)+'">Calendar reminder (.ics)</button>':'')+'<button data-remove-track="'+i+'">Remove</button></div></article>').join(''):empty('Nothing tracked yet. Open the library, expand a compliance and choose Track deadline.'))+
 '</div><p id="tracker-status" role="status"></p><section><h2>Saved event deadlines</h2>'+ (saved.length?saved.flatMap(event=>eventResults(data,event,today).filter(result=>result.item).map(result=>row(result.item,today))).join('')||empty('No calculable saved event deadlines.'):empty('No events saved yet.'))+link('#events','Manage saved events')+'</section>';
 main.querySelector('#export-tracker').onclick=()=>csvDownload('my-compliances.csv',[['Compliance','Period','Current verified calculation','Last saved date','Status','Note'],...rows.map(({record:r,item})=>[r.title,r.period,item?.due??'',r.due,r.status,item?'Check official notices and applicability':'Date unresolved; do not rely on saved date'])]);
 const persist=next=>{if(set('tracked',next)){tracked=next;tracker(today);}else main.querySelector('#tracker-status').textContent='Browser storage unavailable. Changes not saved.';};
 main.querySelector('#tracked-list').onchange=e=>{if(e.target.dataset.trackStatus===undefined)return;const key=rows[Number(e.target.dataset.trackStatus)].record.key;persist(tracked.map(r=>r.key===key?{...r,status:e.target.value}:r));};
 main.querySelector('#tracked-list').onclick=e=>{const b=e.target.closest('[data-remove-track]');if(!b)return;persist(tracked.filter(r=>r.key!==rows[Number(b.dataset.removeTrack)].record.key));};
}

function events(today) {
  const triggers=['Company registration','Establishment starts work','Annual general meeting held','Private placement allotment','Private placement application money received','Director appointment or resignation','Office change','Share allotment','Hiring','Crossing a threshold','Starting to import or export','Property purchase','Foreign investment','Business closure'];
  main.innerHTML=heading('Event-based deadlines','Check deadlines tied to an actual event. Saved dates stay in this browser.')+
    '<form class="panel"><div class="filters"><label><span id="event-label">Event</span><select aria-labelledby="event-label" name="trigger" required><option value="">Choose an event</option>'+
    triggers.map(value=>'<option value="'+esc(value)+'">'+esc(value)+(data.rules.some(rule=>rule.formula.trigger===value)?'':' — coverage pending')+'</option>').join('')+'</select></label><label>Actual date<input name="date" type="date" required min="1900-01-01" max="'+today+
    '"></label><label><span id="entity-label">Entity</span><select aria-labelledby="entity-label" name="entity"><option value="">Unknown</option>'+['Company','LLP','Partnership','Sole proprietor','Trust'].map(option).join('')+
    '</select></label><label><span id="location-label">Location</span><select aria-labelledby="location-label" name="state"><option value="">Unknown</option><option>Kerala</option><option>Outside Kerala</option></select></label>'+
    '<label data-fact="Company registration"><span id="government-label">Government owned or controlled?</span><select aria-labelledby="government-label" name="governmentControlled"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+
    '<label data-fact="Establishment starts work"><span id="shop-label">Covered under Kerala Shops Act?</span><select aria-labelledby="shop-label" name="coveredKeralaShop"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+
    '<label data-fact="Annual general meeting held">Ordinary adopted financial statement route? (not OPC or Producer Company)<select name="ordinaryAdoptedFinancialStatementRoute"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Annual general meeting held">Ordinary annual return route?<select name="ordinaryAnnualReturnRoute"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Private placement allotment|Private placement application money received">Section 42 private placement?<select name="section42PrivatePlacement"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Private placement application money received">Not allotted within 60 days? (confirm only after that period)<select name="notAllottedWithin60Days"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '</div><div class="tools"><button>Calculate deadlines</button><button type="reset">Clear form</button></div><p id="event-coverage" class="muted" role="status"></p></form>'+
    '<div id="event-results" aria-live="polite"></div><section><h2>Saved events</h2><div id="saved"></div></section>';
  const form=main.querySelector('form'), output=main.querySelector('#event-results'), records=main.querySelector('#saved');
  let editing=null;
  function fields(){
    for(const field of form.querySelectorAll('[data-fact]')) field.hidden=!field.dataset.fact.split('|').includes(form.elements.trigger.value);
    const supported=data.rules.some(rule=>rule.formula.trigger===form.elements.trigger.value);
    main.querySelector('#event-coverage').textContent=form.elements.trigger.value&&!supported?'This event is not implemented yet. No statutory deadline can be calculated.':'';
    form.querySelector('button:not([type])').disabled=Boolean(form.elements.trigger.value)&&!supported;
  }
  function showSaved(){
    records.innerHTML=saved.length?saved.map((event,index)=>'<article class="row"><div><strong>'+esc(event.trigger)+'</strong><p>'+
      fmt(event.date)+'</p></div><div class="tools"><button data-edit="'+index+'">Edit</button><button data-delete="'+index+'">Delete</button></div></article>').join(''):
      empty('No events saved on this browser.');
  }
  function saveList(next){
    if(!set('events',next)){output.textContent='Browser storage is unavailable. Your change was not saved.';return false;}
    saved=next;
    showSaved();
    return true;
  }
  form.elements.trigger.onchange=fields;
  form.onreset=()=>{editing=null;output.textContent='';setTimeout(fields,0);};
  form.onsubmit=event=>{
    event.preventDefault();
    const values=new FormData(form);
    const bool=key=>{const v=values.get(key);return v===''||v===null?null:v==='true';};
    const record={id:editing??crypto.randomUUID(),trigger:values.get('trigger'),date:values.get('date'),facts:{
      entity:values.get('entity')||null,state:values.get('state')||null,
      governmentControlled:bool('governmentControlled'),coveredKeralaShop:bool('coveredKeralaShop'),ordinaryAdoptedFinancialStatementRoute:bool('ordinaryAdoptedFinancialStatementRoute'),ordinaryAnnualReturnRoute:bool('ordinaryAnnualReturnRoute'),section42PrivatePlacement:bool('section42PrivatePlacement'),notAllottedWithin60Days:bool('notAllottedWithin60Days')
    }};
    const matches=eventResults(data,record,today);
    output.innerHTML=matches.length?matches.map(result=>'<article class="row"><div><h3>'+
      link('#compliances/'+result.rule.id,result.rule.title)+'</h3><p>'+esc(formulaText(result.rule))+'</p><p>'+esc(result.rule.conditions)+
      '</p><small>'+link(result.rule.sources[0],'Official evidence')+'</small></div>'+
      (result.item?'<div><small>Matched to supplied facts</small>'+dateLabel(result.item,today)+'</div>':'<p>Potential · more facts needed</p>')+
      '</article>').join(''):empty('No matching verified rule for these facts and date. Other obligations may apply.');
    if(matches.some(result=>result.item)){
      const button=document.createElement('button');
      button.textContent=editing?'Save changes':'Save event on this device';
      button.onclick=()=>{
        if(saveList([...saved.filter(item=>item.id!==record.id),record])){
          editing=record.id;
          button.textContent='Saved on this device';
          button.disabled=true;
        }
      };
      output.append(button);
    }
  };
  records.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.delete!==undefined){
      const record=saved[Number(button.dataset.delete)];
      if(saveList(saved.filter(item=>item.id!==record.id))){
        form.reset();
        output.textContent='Event deleted.';
        form.elements.trigger.focus();
      }
      return;
    }
    const record=saved[Number(button.dataset.edit)];
    editing=record.id;
    for(const [key,value] of Object.entries({...record.facts,date:record.date,trigger:record.trigger})){
      if(form.elements[key])form.elements[key].value=value??'';
    }
    fields();
    form.elements.trigger.focus();
    form.requestSubmit();
  };
  fields();
  showSaved();
}

function updates() {
  main.innerHTML=heading('Deadline updates','Official notices about filing deadlines, payment dates and time-limit changes. Confirm applicability using the original notice.')+
    '<p class="muted">Only deadline-related notices identified from monitored sources appear here. Dates change in the calendar only after legal review. '+link('#about','Source coverage')+'</p>'+
    '<p class="notice">Automatic CBDT monitoring is paused. Income Tax deadlines are standard source-checked defaults; later extensions or relief may be missing. Verify current official notices before filing. RBI and SEBI monitoring continues.</p>'+
    '<details class="rule"><summary>Official source availability</summary>'+sourceStatus()+'<p>Source failures or unmonitored authorities can mean missing announcements. Check official portals directly: '+link('https://www.incometax.gov.in/','Income Tax')+' · '+link('https://www.gst.gov.in/','GST')+' · '+link('https://www.mca.gov.in/','MCA')+'.</p></details>'+
    '<div class="filters"><label>Search notices<input id="update-query" type="search" placeholder="Title, authority or document number"></label>'+
    '<label><span id="type-label">Document type</span><select id="update-type" aria-labelledby="type-label"><option value="">All</option>'+
    [...new Set(deadlineItems().map(item=>item.type??'Unclassified'))].sort().map(option).join('')+
    '</select></label><label><span id="authority-label">Authority</span><select id="update-authority" aria-labelledby="authority-label"><option value="">All</option>'+
    [...new Set(deadlineItems().map(item=>item.authority))].sort().map(option).join('')+
    '</select></label></div><p id="update-count" role="status"></p><div id="updates-list"></div><button id="more-updates" type="button">Show more</button>';
  let limit=24;
  const query=main.querySelector('#update-query'), type=main.querySelector('#update-type'), more=main.querySelector('#more-updates');
  const authority=main.querySelector('#update-authority');
  function refresh(){
    const matches=deadlineItems().filter(item=>[item.title,item.authority,item.number].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())&&
      (!type.value||(item.type??'Unclassified')===type.value)&&(!authority.value||item.authority===authority.value));
    main.querySelector('#update-count').textContent=Math.min(limit,matches.length)+' of '+matches.length+' notices';
    main.querySelector('#updates-list').innerHTML=updateCards(matches.slice(0,limit));
    more.hidden=matches.length<=limit;
  }
  query.oninput=type.onchange=authority.onchange=()=>{limit=24;refresh();};
  more.onclick=()=>{limit+=24;refresh();};
  refresh();
}

function about() {
 const latest=data.rules.map(r=>r.verifiedOn).sort().at(-1);
 main.innerHTML=heading('About','Indian Compliance Engine is an independent, open-source reference for Indian statutory deadlines. It is not a government service or professional advice.')+
 '<section><h2>What is covered</h2><p>'+data.rules.length+' source-linked records. The catalog is still partial; unsupported obligations are not necessarily inapplicable.</p><div class="grid">'+data.coverage.map(([name,scope,status,notes])=>'<article class="panel"><small>'+esc(scope)+' · '+esc(status)+'</small><h3>'+esc(name)+'</h3><p>'+esc(notes)+'</p></article>').join('')+'</div></section>'+
 '<section><h2>Where dates come from</h2><p>Official legislation, notifications and filing guidance. Dates use Indian calendar days, including weekends, unless an applicable rule or recorded extension changes them.</p><p>Latest agent check: '+esc(latest?fmt(latest):'Not recorded')+'. No independent professional review has been recorded. Confirm applicability and current deadlines on the official portal.</p><p>'+link(repo+'/issues','Report a correction')+' · '+link(repo,'Repository')+'</p></section>'+
 '<section><h2>Browser data</h2><p>Saved events, tracked deadlines, filters and theme stay on this device.</p><button id="clear-data" type="button">Clear local data</button><p id="clear-status" role="status"></p></section>';
  main.querySelector('#clear-data').onclick=()=>{
    try{
      localStorage.removeItem('ice:events');
      localStorage.removeItem('ice:theme');
      localStorage.removeItem('ice:directory');
      localStorage.removeItem('ice:tracked');tracked=[];
      saved=[];
      applyTheme(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
      main.querySelector('#clear-status').textContent='Local events and preferences cleared.';
    }catch{main.querySelector('#clear-status').textContent='Browser storage could not be cleared.';}
  };
}

function render(focus=false){
  stopCarousel();stopCarousel=()=>{};
  lastDay=todayIST();
  nextByRule=nextOccurrences(data,lastDay);
  const [requested,target,...rest]=location.hash.slice(1).split('/');
  let initialQuery='';if(target==='search')try{initialQuery=decodeURIComponent(rest.join('/'));}catch{}
  const routes={home:()=>home(lastDay),compliances:()=>compliances(lastDay,target,initialQuery),discover:()=>discover(lastDay),tracker:()=>tracker(lastDay),events:()=>events(lastDay),updates,about};
  const page=Object.hasOwn(routes,requested)?requested:'home';
  for(const item of document.querySelectorAll('nav a')){
    if(item.hash==='#'+page)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  routes[page]();
  document.title=(page==='home'?'':(document.querySelector('nav a[aria-current]')?.textContent||'Find my compliances')+' | ')+'Indian Compliance Engine';
  if(focus)main.focus({preventScroll:true});
}

async function json(file){
  const response=await fetch(new URL(file,import.meta.url),{cache:'no-store'});
  if(!response.ok)throw new Error('Data request failed');
  return response.json();
}
try{
  [data,feed]=await Promise.all([json('./data/rules.json'),json('./data/feed.json').catch(()=>({sources:[],items:[]}))]);
  render();
  window.addEventListener('hashchange',()=>{if(location.hash!=='#main'){window.scrollTo(0,0);render(true);}});
  const refresh=()=>{
    const page=location.hash.slice(1);
    if(!page||page==='home'||page==='main')render();
    else if(page==='about'||page==='tracker'||page.startsWith('compliances'))render();
  };
  let syncing=false,lastSync=0;
  async function sync(){
    if(syncing||Date.now()-lastSync<60000)return;
    const page=location.hash.slice(1);
    if(page&&page!=='home'&&page!=='main'&&page!=='updates')return;
    syncing=true;lastSync=Date.now();
    try{
      const results=await Promise.allSettled([json('./data/rules.json'),json('./data/feed.json')]);
      if(results[0].status==='fulfilled')data=results[0].value;
      if(results[1].status==='fulfilled')feed=results[1].value;
      else feed={...feed,sources:feed.sources.map(source=>({...source,error:'Could not retrieve latest published feed; last known data retained.'}))};
      const nowPage=location.hash.slice(1);
      if(!nowPage||nowPage==='home'||nowPage==='main')render();
      else if(nowPage==='updates'){const q=main.querySelector('#update-query')?.value??'',t=main.querySelector('#update-type')?.value??'',a=main.querySelector('#update-authority')?.value??'';render();main.querySelector('#update-query').value=q;main.querySelector('#update-type').value=t;main.querySelector('#update-authority').value=a;main.querySelector('#update-query').dispatchEvent(new Event('input'));}
    }finally{syncing=false;}
  }
  window.addEventListener('focus',()=>{if(todayIST()!==lastDay)refresh();void sync();});
  setInterval(()=>{if(!document.hidden)void sync();},300000);
  setInterval(()=>{if(todayIST()!==lastDay){lastDay=todayIST();refresh();}},15_000);
}catch{
  main.innerHTML='<h1>Compliance data unavailable</h1><p role="alert">Reload this page to try again.</p>';
}
