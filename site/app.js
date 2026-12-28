import {plainTitle,findRules,trackKey,trackedOccurrence,makeTracked,validTracked,profileDiscovery,regulatoryTone,calendarSnapshot,occurrenceToken,resolveOccurrence} from './discovery.js';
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
const frequency=rule=>rule.id.startsWith('it-advance-')?'Instalment':({monthly:'Monthly',quarterly:'Quarterly','half-yearly':'Half-yearly',annual:'Annual',event:'On event',continuous:'Ongoing'})[rule.formula.kind];
const dueText=(item,today)=>{const n=daysBetween(today,item.due);return n===0?'Due today':n===1?'1 day left':n<0?'Past date':n+' days left';};
const urgency=(item,today)=>daysBetween(today,item.due)<=2?'urgent':daysBetween(today,item.due)<=5?'soon':'later';
const portalButton=rule=>rule.portal?'<a class="button file-button" href="'+esc(rule.portal)+'" target="_blank" rel="noopener noreferrer">File on '+esc(shortAuthority(rule))+' portal</a>':'';
const applies=rule=>rule.appliesTo||rule.conditions;
let nextByRule=new Map(), visibleOccurrences=new Map();
let homeQuery='', homeAuthority='', homeDays=30, homeView='cards', homeClass='all';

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
const trackControl=(item)=>{
 if(!item)return '';
 const key=trackKey(item),record=tracked.find(r=>r.key===key);
 visibleOccurrences.set(key,item);
 return '<span class="track-control" data-track-key="'+esc(key)+'">'+(record?'<label class="inline-status"><span class="sr-only">Tracking status for '+esc(item.rule.title)+' '+esc(item.period)+'</span><select data-inline-status="'+esc(key)+'">'+[['pending','Tracked · pending'],['completed','Completed'],['not-applicable','Not applicable']].map(([v,t])=>'<option value="'+v+'"'+(record.status===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>':'<button type="button" class="track-button" data-track="'+esc(key)+'">Track deadline</button>')+'</span>';
};
const trackedButton=trackControl;
const occurrenceHref=item=>item.rule.formula.kind==='event'?'#compliances/'+item.rule.id:'#occurrence/'+occurrenceToken(item);
function refreshTrackControls(key){
 const item=visibleOccurrences.get(key);
 if(!item)return;
 main.querySelectorAll('[data-track-key]').forEach(el=>{if(el.dataset.trackKey===key){const focused=el.contains(document.activeElement),parent=el.parentElement;el.outerHTML=trackControl(item);if(focused)Array.from(parent.querySelectorAll('[data-track-key]')).find(node=>node.dataset.trackKey===key)?.querySelector('select,button')?.focus({preventScroll:true});}});
 const count=main.querySelector('#tracked-count');if(count)count.textContent=tracked.length;
}
const authorityPill=rule=>'<span class="law-pill law-'+regulatoryTone(rule.authority)+'">'+esc(shortAuthority(rule))+'</span>';
const coverageNotice=()=>'<p class="notice coverage-warning"><strong>Coverage is partial.</strong> Confirm your obligations and dates on official portals. Automatic Income Tax updates are paused. '+link('#about','Coverage details')+' · '+link('#updates','Source status')+'</p>';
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
 const item=visibleOccurrences.get(button.dataset.track);
 if(!item){button.textContent='Date changed; reopen record';return;}
 const key=trackKey(item);
 if(tracked.some(r=>r.key===key))return;
 const next=[...tracked,makeTracked(item)];
 if(!set('tracked',next)){button.textContent='Unable to save on this browser';return;}
 tracked=next;refreshTrackControls(key);
});
main.addEventListener('change',e=>{
 const target=e.target,key=target.dataset.inlineStatus;
 if(!key||!['pending','completed','not-applicable'].includes(target.value))return;
 const next=tracked.map(r=>r.key===key?{...r,status:target.value}:r);
 if(set('tracked',next)){tracked=next;refreshTrackControls(key);}else target.value=tracked.find(r=>r.key===key)?.status||'pending';
});
let saved = get('events', []);
if (!Array.isArray(saved)) saved = [];
saved = saved.filter(event => event && typeof event.id === 'string' && validDate(event.date) && event.facts && typeof event.facts === 'object');

function detail(rule,today,item=nextByRule.get(rule.id)){
 const next=item?'<p class="detail-date"><strong>'+esc(fmt(item.due))+'</strong><br><span>For '+esc(periodLabel(item))+'</span></p>': '<p class="detail-date">'+esc(frequency(rule)==='On event'?formulaText(rule):frequency(rule)==='Ongoing'?'Ongoing':'No upcoming date in supported period')+'</p>';
 return '<div class="record-detail"><p>'+esc(rule.purpose)+'</p>'+next+
 (item?.history.length?'<p class="extension-note">Extended from '+esc(fmt(item.original))+' to '+esc(fmt(item.due))+' · '+link(item.history.at(-1).source,'Notice')+'</p>':'')+
 '<h3>Who needs to file?</h3><p>'+esc(applies(rule))+'</p>'+
 '<h3>What to prepare</h3><p>'+esc(rule.preparation||rule.documents||'A verified preparation checklist is not available for this record. Check the official guidance.')+'</p>'+
 '<p class="record-scope"><strong>Coverage:</strong> '+esc(rule.state||'Central / India')+(rule.localAuthority?' · '+esc(rule.localAuthority):'')+' · '+esc(frequency(rule))+'</p>'+
 (applies(rule)!==rule.conditions?'<details class="legal-conditions"><summary>Full applicability and exceptions</summary><p>'+esc(rule.conditions)+'</p></details>':'')+
 '<div class="tools">'+portalButton(rule)+trackedButton(item)+(item?'<button type="button" class="calendar-export" data-due="'+esc(item.due)+'" data-title="'+esc(rule.title)+'">Calendar reminder (.ics)</button>':'')+'</div><p class="detail-source">'+rule.sources.map((s,i)=>link(s,i===0?'Official source':'Source '+(i+1))).join(' · ')+' · Checked on '+esc(fmt(rule.verifiedOn))+(rule.reviewer?' · Reviewed by '+esc(rule.reviewer):' · Agent-checked; not independently reviewed')+'<br>'+esc(rule.reference)+'</p></div>';
}
function directoryRow(rule,today,signal=''){
 const item=nextByRule.get(rule.id),label=item?dueText(item,today):rule.formula.kind==='event'?'On event':rule.formula.kind==='continuous'?'Ongoing':'No upcoming date';
 return '<article class="directory-entry"><details class="rule directory-row" id="rule-'+esc(rule.id)+'"><summary><span class="directory-main"><strong>'+esc(plainTitle(rule))+'</strong>'+(plainTitle(rule)!==rule.title?'<small>'+esc(rule.title)+'</small>':'')+(signal?'<small class="profile-signal">'+esc(signal)+'</small>':'')+'<small>'+authorityPill(rule)+' <span>'+esc(frequency(rule))+(Object.keys(rule.requires||{}).length>1?' · Conditional':'')+'</span></small>'+(item?'<small>'+esc(fmt(item.due))+'</small>':'')+'</span><span class="due-pill '+(item?urgency(item,today):'')+'">'+esc(label)+'</span><span aria-hidden="true" class="row-chevron">›</span></summary>'+detail(rule,today)+'</details>'+(item?'<div class="entry-actions">'+trackedButton(item)+link(item?occurrenceHref(item):'#compliances/'+rule.id,'Full details')+'</div>':'')+'</article>';
}

function occurrencePage(today,token){
 const item=resolveOccurrence(data,token,today);
 if(!item){main.innerHTML=heading('Filing period unavailable','This deadline could not be resolved against the current records. Do not rely on a date from this link.')+link('#compliances','Open directory');return;}
 main.innerHTML='<div class="record-top">'+link('#home','← Upcoming deadlines')+' · '+link('#compliances','Directory')+'</div><div class="workspace-head"><div><h1>'+esc(plainTitle(item.rule))+'</h1><p class="muted">'+esc(item.rule.form||item.rule.title)+' · '+authorityPill(item.rule)+'</p></div><span class="due-pill '+urgency(item,today)+'">'+esc(dueText(item,today))+'</span></div>'+coverageNotice()+'<article class="panel exact-record">'+detail(item.rule,today,item)+'</article>';
}

function formulaText(rule) {
  const formula = rule.formula;
  if(formula.kind==='event') return formula.days+' calendar days after '+formula.trigger.toLowerCase();
  if(formula.kind==='monthly'&&formula.offsetDays!==undefined) return formula.offsetDays+' calendar days after month end';
  if(formula.kind==='monthly') return 'Day '+formula.day+' of the following month'+(formula.months?' (for specified months only)':'');
  if(formula.kind==='half-yearly') return 'Day '+formula.day+' of the month after the March / September half-year end (last day if shorter)';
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
  return '<article class="row"><div><h3>'+link(occurrenceHref(item),item.rule.title)+'</h3><p class="muted">'+
    authorityPill(item.rule)+' · '+esc(periodLabel(item))+'</p><p>'+pills(item.rule)+'</p></div>'+dateLabel(item,today)+'</article>';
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

// Accessible flip-card interaction with tracking outside the flipping surface.
function shortAuthority(rule){
 return ({'CBIC / GST Network':'GST','Income Tax Department / CBDT':'Income Tax','Ministry of Corporate Affairs':'MCA','Kerala Labour Commissionerate':'Kerala Labour','Directorate General of Foreign Trade':'DGFT','Reserve Bank of India':'RBI / FEMA','SEBI / Stock Exchanges':'SEBI'})[rule.authority]||rule.authority;
}
const flipIcon='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.5 7a8 8 0 0 1 13-1L20 12M4 12l1.5 6a8 8 0 0 0 13-1"/></svg>';
function deadlineCard(item,today){
 const rule=item.rule, label=dueText(item,today);
 return '<article class="home-flip" data-flipped="false" data-classification="'+esc(rule.classification)+'" tabindex="0" aria-label="'+esc(rule.title+' · '+label+' · Press Enter or Space to flip')+'"><div class="home-flip-inner">'+
 '<div class="home-flip-face home-flip-front"><div class="home-card-top"><span class="category-dot">'+authorityPill(rule)+'</span><span class="due-pill '+urgency(item,today)+'">'+esc(label)+'</span></div>'+
 '<div class="home-card-middle"><div class="date-hero"><strong>'+Number(item.due.slice(-2))+'</strong><span>'+esc(new Intl.DateTimeFormat('en-IN',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(item.due)))+'<small>'+esc(new Intl.DateTimeFormat('en-IN',{weekday:'long',timeZone:'UTC'}).format(new Date(item.due)))+'</small></span></div><h3>'+esc(plainTitle(rule))+'</h3><p class="home-card-title">'+esc(rule.form|| (plainTitle(rule)!==rule.title?rule.title:''))+'</p><p class="muted">For '+esc(periodLabel(item))+'</p>'+(item.history.length?'<p class="muted">Extended from '+esc(fmt(item.original))+'</p>':'')+'</div>'+
 '<div class="front-actions"><span class="flip-hint">Hover or tap for details</span><span class="home-flip-icon">'+flipIcon+'</span></div></div>'+
 '<div class="home-flip-face home-flip-back" inert aria-hidden="true"><div class="back-content">'+authorityPill(rule)+'<p class="back-deadline">'+esc(fmt(item.due))+' · '+esc(label)+'</p><h3>'+esc(plainTitle(rule))+'</h3><p><strong>Who needs to file?</strong><span class="applies-clamp">'+esc(applies(rule))+'</span></p>'+
 ((rule.documents||rule.preparation)?'<p><strong>What you need ready</strong><span>'+esc(rule.documents||rule.preparation)+'</span></p>':'')+
 (rule.lateFee?'<p><strong>Late fee</strong><span>'+esc(rule.lateFee)+'</span></p>':'')+(rule.tip?'<p><strong>Tip</strong><span>'+esc(rule.tip)+'</span></p>':'')+'</div>'+
 '<div class="back-actions">'+portalButton(rule)+'<button type="button" class="reminder" data-due="'+esc(item.due)+'" data-title="'+esc(rule.title)+'">Add reminder</button><div class="back-links">'+link(occurrenceHref(item),'View details →')+'<button type="button" class="back-flip" aria-label="Flip back">'+flipIcon+'</button></div></div></div></div><div class="card-actions">'+trackedButton(item)+link(occurrenceHref(item),'Details')+'</div></article>';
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
  const setFlip=(open,restore=false)=>{
   if(card.dataset.flipped===String(open))return;
   if(!open&&back.contains(document.activeElement))card.focus({preventScroll:true});
   card.dataset.flipped=String(open);front.inert=open;back.inert=!open;
   front.setAttribute('aria-hidden',String(open));back.setAttribute('aria-hidden',String(!open));
   if(restore)card.focus({preventScroll:true});
  };
  const flip=()=>setFlip(card.dataset.flipped!=='true',card.dataset.flipped==='true');
  let mouseInside=false;
  card.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&matchMedia('(hover: hover) and (pointer: fine)').matches){mouseInside=true;setFlip(true);}});
  card.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){mouseInside=false;if(!back.contains(document.activeElement))setFlip(false);}});
  card.addEventListener('focusout',()=>{requestAnimationFrame(()=>{if(!mouseInside&&!card.contains(document.activeElement))setFlip(false);});});
  card.onclick=e=>{if(e.target.closest('.reminder')){const b=e.target.closest('.reminder');reminder(b.dataset.title,b.dataset.due);return;}if(e.target.closest('.back-flip')){setFlip(false,true);return;}if(e.target.closest('a,button,select,label,.card-actions'))return;if(e.pointerType!=='mouse'||!mouseInside)flip();};
  card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();flip();}else if(e.key==='Escape'){setFlip(false,true);}};
 });
 if(count<2)return;
 const controls=document.createElement('div');controls.className='carousel-controls';
 controls.innerHTML='<button type="button" aria-label="Previous card">←</button><button type="button" aria-label="Next card">→</button>';
 const sectionHead=strip.previousElementSibling;
 if(sectionHead?.classList.contains('section-head'))sectionHead.append(controls);else if(strip.id==='upcoming-cards')main.querySelector('.deadline-view').append(controls);else strip.before(controls);
 const [prev,next]=controls.children;
 const step=direction=>strip.scrollBy({left:direction*((strip.firstElementChild?.offsetWidth||280)+16),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 prev.onclick=()=>step(-1);next.onclick=()=>step(1);
 const update=()=>{controls.hidden=strip.scrollWidth<=strip.clientWidth+4;};
 const observer=new ResizeObserver(update);observer.observe(strip);update();
 const prior=stopCarousel;stopCarousel=()=>{prior();observer.disconnect();};
}
function homeOverview(list,today){
 const next=list[0],days=Array.from({length:8},(_,i)=>addDays(today,i));
 return '<div class="home-overview"><div class="next-due"><small>Next due</small>'+(next?'<strong>'+esc(plainTitle(next.rule))+'</strong><span>'+esc(fmt(next.due))+' · '+esc(dueText(next,today))+'</span>':'<strong>No covered deadlines in this window</strong>')+'</div><div class="week-strip" aria-label="Today and next seven days">'+days.map(day=>'<div class="week-day'+(day===today?' today':'')+'" aria-label="'+esc(fmt(day)+(list.some(x=>x.due===day)?', deadline':'') )+'"><small>'+esc(new Intl.DateTimeFormat('en-IN',{weekday:'short',timeZone:'UTC'}).format(new Date(day)))+'</small><strong>'+Number(day.slice(-2))+'</strong><span class="week-dot'+(list.some(x=>x.due===day)?' has-deadline':'')+'" aria-hidden="true"></span></div>').join('')+'</div></div>';
}
function categoryButtons(selected=''){
 const order=['GST','Income Tax','MCA','Kerala Labour','FSSAI','DGFT','RBI / FEMA','SEBI'];
 const authorities=[...new Set(data.rules.map(r=>r.authority))].sort((a,b)=>{const rank=v=>{const i=order.indexOf(shortAuthority({authority:v}));return i<0?order.length:i;};return rank(a)-rank(b)||a.localeCompare(b);});
 return '<div class="category-filters" role="group" aria-label="Regulatory category"><button type="button" data-authority="" aria-pressed="'+String(selected==='')+'">All categories</button>'+authorities.map(a=>{
 const rule=data.rules.find(r=>r.authority===a);
 return '<button type="button" data-authority="'+esc(a)+'" class="category-pill category-'+regulatoryTone(a)+'" aria-pressed="'+String(selected===a)+'">'+esc(shortAuthority(rule))+'</button>';
 }).join('')+'</div>';
}
function chronologicalDeadlines(items,today){
 const groups=new Map();for(const item of items){if(!groups.has(item.due))groups.set(item.due,[]);groups.get(item.due).push(item);}
 return items.length?[...groups].map(([day,entries])=>'<section class="date-group" id="due-'+day+'"><h3>'+esc(fmt(day))+'</h3>'+entries.map(item=>'<article class="date-list-row"><div>'+authorityPill(item.rule)+'<h4>'+link(occurrenceHref(item),plainTitle(item.rule))+'</h4><p class="muted">'+esc(item.rule.form||item.rule.title)+' · '+esc(periodLabel(item))+'</p></div><div class="date-list-actions"><span class="due-pill '+urgency(item,today)+'">'+esc(dueText(item,today))+'</span>'+trackedButton(item)+'</div></article>').join('')+'</section>').join(''):empty('No covered dates in this window.');
}
function monthCalendar(items,today,end){
 const counts=new Map();for(const item of items)counts.set(item.due,(counts.get(item.due)||0)+1);
 const months=[];
 for(let day=today.slice(0,7)+'-01';day<=end;){
  const d=new Date(day+'T00:00:00Z'),year=d.getUTCFullYear(),month=d.getUTCMonth(),offset=(d.getUTCDay()+6)%7;
  const total=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const cells=Array.from({length:offset},()=>'<span aria-hidden="true"></span>');
  for(let n=1;n<=total;n++){
   const date=day.slice(0,8)+String(n).padStart(2,'0'),count=counts.get(date)||0;
   const inside=date>=today&&date<=end;
   cells.push(count?'<button class="calendar-day has-dates" data-calendar-date="'+date+'" aria-label="'+esc(fmt(date)+', '+count+' deadline'+(count===1?'':'s'))+'">'+n+'<small>'+count+'</small></button>':'<span class="calendar-day'+(!inside?' outside':'')+'">'+n+'</span>');
  }
  months.push('<section class="calendar-month"><h3>'+esc(new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'}).format(d))+'</h3><div class="month-grid">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>'<small class="weekday">'+x+'</small>').join('')+cells.join('')+'</div></section>');
  day=new Date(Date.UTC(year,month+1,1)).toISOString().slice(0,10);
 }
 return '<div class="calendar-months">'+months.join('')+'</div><p class="muted">Select a highlighted day to jump to its deadlines below.</p>'+chronologicalDeadlines(items,today);
}
function home(today) {
 const profile=get('profile',null);
 main.innerHTML='<section class="home-intro"><div><h1>Compliance dashboard</h1><p>Find and track Indian statutory deadlines.</p></div><span class="muted">'+esc(fmt(today))+'</span></section>'+
 '<div class="journey-grid"><a class="journey-card journey-primary" href="#discover"><span><strong>'+(profile?.entity||profile?.occupation?'My compliance checklist':'Find my compliances')+'</strong><small>For me or my business</small></span><span class="journey-arrow" aria-hidden="true">→</span></a><a class="journey-card" href="#compliances/professional"><span><strong>Professional directory</strong><small>Forms, deadlines and law references</small></span><span class="journey-arrow" aria-hidden="true">→</span></a></div>'+
 '<div class="home-filter">'+quickSearch()+categoryButtons(homeAuthority)+'<div class="home-controls"><div class="window-control"><div role="group" aria-label="Deadline range">'+[7,30,90].map(n=>'<button type="button" data-window="'+n+'" aria-pressed="'+String(homeDays===n)+'">'+n+' days</button>').join('')+'</div></div><label class="class-filter"><span class="sr-only">Deadline type</span><select id="home-class"><option value="all">All deadlines</option><option value="common">Common</option><option value="special">Specialised</option></select></label><a class="calculator-link" href="#events">Deadline calculator →</a></div></div>'+
 '<div class="home-coverage"><strong>Partial coverage.</strong> General dates are not your personal obligations. Income Tax auto-updates paused. '+link('#about','Coverage')+' · '+link('#updates','Source status')+'</div><div class="dashboard-context"><div id="deadline-summary" aria-live="polite"></div><div id="home-view-controls"></div></div><div id="home-feed"></div>';
 const input=main.querySelector('#quick-query');input.value=homeQuery;input.required=false;
 const classFilter=main.querySelector('#home-class');classFilter.value=homeClass;
 classFilter.onchange=()=>{homeClass=classFilter.value;show();};
 function show(){
  stopCarousel();stopCarousel=()=>{};
  const end=addDays(today,homeDays),query=input.value.trim();
  homeQuery=query;
  const list=calendar(data,today,end,today);
  const local=saved.flatMap(event=>eventResults(data,event,today).map(result=>result.item).filter(item=>item&&item.due>=today&&item.due<=end).map(item=>({...item,id:item.id+event.id}))).sort(compare);
  const output=main.querySelector('#home-feed'),summary=main.querySelector('#deadline-summary');
  main.querySelector('.home-controls').hidden=!!query;
  if(query){
   main.querySelector('#home-view-controls').innerHTML='';
   const matches=sortDirectory(findRules(data.rules,{all:true,query,authority:homeAuthority}),nextByRule);
   summary.innerHTML='<strong>'+matches.length+' matching '+(matches.length===1?'compliance':'compliances')+'</strong><span class="muted">Search across all supported records, regardless of deadline window.</span>';
   output.innerHTML='<section><div class="section-head"><h2>Search results</h2></div>'+ (matches.length?matches.map(r=>directoryRow(r,today)).join(''):empty('No matching covered record. Check coverage or the responsible authority.'))+'</section>';
   return;
  }
  const relevant=list.filter(x=>(!homeAuthority||x.rule.authority===homeAuthority)&&(homeClass==='all'||(homeClass==='common'?x.rule.classification==='common':x.rule.classification!=='common')));
  const savedRelevant=local.filter(x=>!homeAuthority||x.rule.authority===homeAuthority);
  summary.innerHTML='<strong>'+relevant.length+' upcoming '+(relevant.length===1?'deadline':'deadlines')+'</strong><span class="muted window-label">'+esc(fmt(today))+' – '+esc(fmt(end))+'</span><details class="count-explainer"><summary>How is this counted?</summary><p>Each scheduled filing period and scope due from today through the selected end date (inclusive, IST) counts once, using recorded approved extensions and selected filters. Not your personal obligations. Saved event deadlines are listed separately. '+link('#about','Coverage')+'</p></details>';
  const cards=(id,label,items)=>items.length?'<div class="deadline-strip" id="'+id+'" role="region" aria-label="'+label+'" tabindex="0">'+items.map(item=>deadlineCard(item,today)).join('')+'</div>':empty('No covered dates in this window.');
  const viewControls='<div class="deadline-view"><h2 class="sr-only">Upcoming deadlines</h2><div role="group" aria-label="Deadline view">'+[['cards','Cards'],['list','List'],['calendar','Calendar']].map(([v,l])=>'<button type="button" data-view="'+v+'" aria-pressed="'+String(homeView===v)+'">'+l+'</button>').join('')+'</div></div>';
  const schedules=homeView==='cards'?'<section id="home-dates">'+cards('upcoming-cards','Upcoming compliance cards',relevant)+'</section>':homeView==='list'?chronologicalDeadlines(relevant,today):monthCalendar(relevant,today,end);
  main.querySelector('#home-view-controls').innerHTML=viewControls;
  output.innerHTML=schedules+
   '<section><div class="section-head"><h2>Saved event deadlines</h2>'+link('#events','Open event calculator')+'</div>'+(local.length?savedRelevant.map(item=>row(item,today)).join('')||empty('No matching saved events.'):empty('No saved event deadlines in this window.'))+'</section>'+
   '<section><div class="section-head"><h2>Seven-day calendar</h2></div>'+homeOverview([...relevant,...savedRelevant].filter(x=>inWindow(x.due,today)).sort(compare),today)+'</section>'+
   '<section><div class="section-head"><h2>Deadline updates</h2>'+link('#updates','View all')+'</div>'+updateCards(deadlineItems().slice(0,3))+'</section>';
  setupCarousel(output.querySelector('#upcoming-cards'),relevant.length);
  main.querySelector('.deadline-view').onclick=e=>{const b=e.target.closest('[data-view]');if(!b)return;homeView=b.dataset.view;show();main.querySelector('[data-view="'+homeView+'"]').focus({preventScroll:true});};
  output.querySelector('.calendar-months')?.addEventListener('click',e=>{const b=e.target.closest('[data-calendar-date]');if(!b)return;const group=document.getElementById('due-'+b.dataset.calendarDate);if(group){group.tabIndex=-1;group.focus({preventScroll:true});group.scrollIntoView({block:'start'});}});
 }
 main.querySelector('#quick-search').onsubmit=e=>{e.preventDefault();show();};
 input.oninput=show;
 main.querySelector('.category-filters').onclick=e=>{const b=e.target.closest('[data-authority]');if(!b)return;homeAuthority=b.dataset.authority;main.querySelectorAll('.category-filters button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));show();};
 main.querySelector('.window-control').onclick=e=>{const b=e.target.closest('[data-window]');if(!b)return;homeDays=Number(b.dataset.window);main.querySelectorAll('[data-window]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));show();};
 show();
}

function categoryAccordion(){
  const categories=[...new Set(data.rules.map(rule=>rule.authority))];
  return '<section class="category-section"><h2>Browse by authority</h2><div class="category-accordion" aria-label="Compliance authorities">'+categories.map((name,index)=>'<details'+(index===0?' open':'')+'><summary>'+esc(name)+'</summary><div class="category-content">'+data.rules.filter(r=>r.authority===name).map(r=>'<p>'+link('#compliances/'+r.id,r.title)+'</p>').join('')+'</div></details>').join('')+'</div></section>';
}
function compliances(today,target,initialQuery='') {
 const prefs=get('directory',{})||{};
 let authority=target?'':(prefs.authority||'');
 if(!data.rules.some(r=>r.authority===authority))authority='';
 main.innerHTML='<div class="workspace-head"><div><h1>Compliance directory</h1><p class="muted">Search supported forms, sections and laws.</p></div>'+link('#discover','Find my compliances')+'</div>'+coverageNotice()+
 '<form id="directory" class="filter-panel"><div class="search-line"><label>Search obligations<input name="query" type="search" placeholder="ITR, GSTR-1, section 139…"></label><button type="button" id="toggle-filters" aria-expanded="false" aria-controls="advanced-filters">Filters</button></div>'+categoryButtons(authority)+
 '<div id="advanced-filters" hidden><div class="filters"><details><summary>Industry</summary><label>Find industry<input id="industry-query" type="search"></label><div class="checks">'+data.industries.map(v=>'<label><input type="checkbox" name="industry" value="'+esc(v)+'">'+esc(v)+'</label>').join('')+'</div></details><label>Entity<select name="entity"><option value="">Any</option>'+entities.map(option).join('')+'</select></label><label>State or UT<select name="state"><option value="">Any</option><option value="central">Central only</option>'+states.map(option).join('')+'</select></label><label>Frequency<select name="kind"><option value="">Any</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="half-yearly">Half-yearly</option><option value="annual">Annual</option><option value="event">Event-based</option><option value="continuous">Ongoing</option></select></label></div><p class="muted">Filters exclude conflicting recorded tags, not all legally inapplicable obligations.</p></div>'+
 '<div class="tools"><button type="reset">Reset</button><label><input name="compact" type="checkbox"> Compact professional view</label><button id="export-directory" type="button">Export CSV</button></div></form><div id="directory-chips" class="filter-chips"></div><p id="filter-coverage" class="muted"></p><p id="count" role="status"></p><div id="results"></div>'+categoryAccordion();
 const form=main.querySelector('#directory'),results=main.querySelector('#results'),count=main.querySelector('#count');
 const toggle=main.querySelector('#toggle-filters'),advanced=main.querySelector('#advanced-filters');
 toggle.onclick=()=>{advanced.hidden=!advanced.hidden;toggle.setAttribute('aria-expanded',String(!advanced.hidden));};
 if(target==='professional')form.elements.compact.checked=true;
 if(!target){
  for(const el of form.querySelectorAll('[name="industry"]'))el.checked=Array.isArray(prefs.industries)&&prefs.industries.includes(el.value);
  form.elements.entity.value=entities.includes(prefs.entity)?prefs.entity:'';
  form.elements.state.value=states.includes(prefs.state)||prefs.state==='central'?prefs.state:'';
  form.elements.kind.value=['monthly','quarterly','half-yearly','annual','event','continuous'].includes(prefs.kind)?prefs.kind:'';
  form.elements.compact.checked=prefs.compact===true;
 }
 form.elements.query.value=initialQuery;
 const accordion=main.querySelector('.category-accordion');
 accordion.addEventListener('toggle',e=>{if(e.target.open)for(const panel of accordion.querySelectorAll('details'))if(panel!==e.target)panel.open=false;},true);
 function list(save=false){
  const v=new FormData(form),entity=v.get('entity'),state=v.get('state'),industries=v.getAll('industry'),kind=v.get('kind'),query=v.get('query');
  if(save)set('directory',{entity,state,industries,authority,kind,compact:v.has('compact')});
  const matches=sortDirectory(findRules(data.rules,{all:true,query,entity:directoryEntity(entity),state,industries,authority,kind,narrow:true}),nextByRule);
  const warnings=[];
  if(state&&state!=='central'&&!data.rules.some(r=>r.state===state))warnings.push('No verified state-specific rules for '+state+' yet; central records may still appear.');
  for(const industry of industries)if(!data.rules.some(r=>r.industries.includes(industry)))warnings.push('No dedicated industry records for '+industry+' yet.');
  main.querySelector('#filter-coverage').textContent=warnings.join(' ');
  count.textContent=matches.length+' covered '+(matches.length===1?'record':'records')+' · chronological';
  const chips=[...industries.map(x=>['industry',x,x]),...(entity?[['entity',entity,entity]]:[]),...(state?[['state',state,state==='central'?'Central only':state]]:[]),...(kind?[['kind',kind,kind]]:[])];
  main.querySelector('#directory-chips').innerHTML=chips.map(([k,v,l])=>'<button type="button" data-filter="'+k+'" data-value="'+esc(v)+'" aria-label="Remove '+esc(l)+'">'+esc(l)+' ×</button>').join('');
  main.querySelector('#export-directory').disabled=!matches.length;
  main.querySelector('#export-directory').onclick=()=>csvDownload('compliance-register.csv', [['Compliance','Authority','Frequency','Next date','Period','Official source','Checked on','Coverage note'],...matches.map(r=>[r.title,r.authority,frequency(r),nextByRule.get(r.id)?.due??'',nextByRule.get(r.id)?.period??'',r.sources[0],r.verifiedOn,'Partial coverage; verify applicability and updates'])]);
  results.innerHTML=matches.length?(v.has('compact')?'<div class="professional-wrap" tabindex="0" role="region" aria-label="Professional compliance register"><table class="professional-table"><thead><tr><th scope="col">Compliance</th><th scope="col">Authority</th><th scope="col">Frequency</th><th scope="col">Next due</th><th scope="col">Tracking</th></tr></thead><tbody>'+matches.map(r=>'<tr><td>'+link(nextByRule.has(r.id)?occurrenceHref(nextByRule.get(r.id)):'#compliances/'+r.id,r.title)+'</td><td>'+authorityPill(r)+'</td><td>'+esc(frequency(r))+'</td><td>'+esc(nextByRule.has(r.id)?fmt(nextByRule.get(r.id).due):frequency(r)==='On event'?'On event':'—')+'</td><td>'+trackedButton(nextByRule.get(r.id))+'</td></tr>').join('')+'</tbody></table></div>':matches.map(r=>directoryRow(r,today)).join('')):empty('No matching supported record. This does not mean no legal obligation.');
 }
 const category=main.querySelector('.category-filters');
 category.onclick=e=>{const b=e.target.closest('[data-authority]');if(!b)return;authority=b.dataset.authority;category.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));list(true);};
 main.querySelector('#directory-chips').onclick=e=>{const b=e.target.closest('[data-filter]');if(!b)return;if(b.dataset.filter==='industry'){for(const el of form.querySelectorAll('[name="industry"]'))if(el.value===b.dataset.value)el.checked=false;}else form.elements[b.dataset.filter].value='';list(true);};
 form.oninput=e=>{if(e.target.name==='query')list();};
 form.onchange=e=>{if(e.target.name&&e.target.name!=='query')list(true);};
 form.onsubmit=e=>{e.preventDefault();list(true);};
 form.onreset=e=>{e.preventDefault();for(const el of form.querySelectorAll('[name="industry"]'))el.checked=false;for(const k of ['entity','state','kind','query'])form.elements[k].value='';form.elements.compact.checked=false;authority='';category.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.authority==='')));set('directory',{});list();};
 main.querySelector('#industry-query').oninput=e=>{for(const label of main.querySelectorAll('.checks label'))label.hidden=!label.textContent.toLowerCase().includes(e.target.value.toLowerCase());};
 list();
 const selected=document.getElementById('rule-'+target);
 if(selected){selected.open=true;requestAnimationFrame(()=>selected.scrollIntoView({block:'start'}));}
}

function discover(today){
 const stored=get('profile',{})||{};
 const yn=(key,label)=>'<label>'+label+'<select name="'+key+'"><option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option></select></label>';
 const field=(label,control,hint='')=>'<label>'+label+control+(hint?'<small class="muted">'+hint+'</small>':'')+'</label>';
 main.innerHTML='<div class="workspace-head"><div><h1>Find my compliances</h1><p class="muted">Build a checklist for yourself or your business.</p></div>'+link('#compliances','Browse without a profile')+'</div>'+
 '<div class="profile-layout"><div class="profile-journey"><section class="panel profile-panel"><div class="profile-steps" role="group" aria-label="Profile progress"><ol><li data-step="1">1. Your situation</li><li data-step="2">2. Tax details</li><li data-step="3">3. Checklist</li></ol></div>'+
 '<form id="discovery"><div data-profile-page="1"><h2 tabindex="-1">Which best describes you?</h2><fieldset class="occupation-options"><legend class="sr-only">Your situation</legend>'+[['salaried','Salaried employee'],['freelancer','Freelancer / self-employed'],['business','Small business owner'],['company','Company or LLP'],['professional','Finance professional'],['unsure','Not sure']].map(([v,l])=>'<label><input type="radio" name="occupation" value="'+v+'"><span>'+l+'</span></label>').join('')+'</fieldset><p class="muted">Next, tell us the legal structure and location if known. Your occupation alone does not determine your legal obligations.</p><div class="profile-fields">'+
 field('How do you operate?','<select name="entity"><option value="">Not sure</option>'+entities.map(option).join('')+'</select>','Choose your actual legal structure, or select Not sure.')+
 field('Where are you based?','<select name="state"><option value="">Not sure</option>'+states.map(option).join('')+'</select>','We use this to check location-specific records.')+
 field('Business activity (optional)','<select name="industry"><option value="">Not sure / no business / other</option>'+data.industries.map(option).join('')+'</select>')+
 '</div><div class="profile-buttons"><button type="button" class="primary-button" id="profile-next">Continue</button></div></div>'+
 '<div data-profile-page="2" hidden><h2 tabindex="-1">Tell us a little more</h2><p id="profile-context" class="muted">Answer what you know. You can leave anything uncertain.</p><div class="profile-fields">'+
 field('Do you have a GST registration?','<select name="gstRegistration"><option value="">Not sure</option><option value="no">No</option><option value="yes">Yes</option></select>')+'<div id="gst-arrangement">'+field('GST filing arrangement','<select name="gst"><option value="">Not sure</option><option value="monthly">Regular monthly</option><option value="qrmp">Quarterly returns (QRMP)</option><option value="composition">Composition scheme</option></select>')+'</div>'+
 field('Do you know whether you need to file an income tax return?','<select name="returnRequired"><option value="">Not sure</option><option value="yes">I know I need to file</option><option value="no">I know I do not need to file</option></select>')+'</div><details class="profile-extra"><summary>More tax details (if you know them)</summary><div class="profile-fields">'+
 field('Income return category (if known)','<select name="returnCategory"><option value="">Not sure</option><option value="other">Salaried / other eligible filers</option><option value="non-audit-business">Non-audit business or partner</option><option value="audit-or-company">Company / audit case</option><option value="section-172">Transfer pricing case</option></select>')+
 '</div></details><details class="profile-extra"><summary>Additional business details (optional)</summary><div class="profile-fields">'+yn('advanceTaxLiable','Liable to advance tax?')+yn('ordinaryNonGovernmentWithholding','Ordinary TDS / TCS payment obligation?')+yn('iecHolder','Hold an Importer Exporter Code?')+yn('foodManufacturerOrImporterLicensed','Licensed food manufacturer or importer?')+yn('coveredKeralaShop','Covered Kerala shop or establishment?')+yn('reportableDepositReceipts','Company has reportable deposits or other outstanding receipts for DPT-3?')+yn('overdueMseSuppliers','Company has payments pending over 45 days to micro or small suppliers?')+yn('flaRequired','Outstanding foreign direct investment or overseas direct investment requiring FLA reporting?')+yn('listedMainboard','Specified securities listed on the main board (not SME exchange)?')+yn('listedSme','Specified securities listed on SME exchange?')+'</div></details><div class="profile-buttons"><button type="button" id="profile-back">Back</button><button class="primary-button" type="submit">Find possible obligations</button></div></div></form>'+
 '<div id="profile-review" hidden><div class="profile-review-head"><div><h2 tabindex="-1">Your compliance checklist</h2><p id="profile-description" class="muted"></p></div><button type="button" id="profile-edit">Edit answers</button></div><p id="discover-count" role="status"></p><div id="discover-results"></div></div>'+
 '<div class="profile-footer"><p id="profile-status" role="status"></p><button type="button" id="clear-profile">Clear profile</button></div></section></div>'+
 '<aside class="profile-guide"><h2>How it works</h2><ol><li>Tell us your situation.</li><li>Answer the tax questions you know.</li><li>Review possible obligations and track deadlines.</li></ol><div class="profile-privacy"><strong>Private by design</strong><p>No PAN, GSTIN or sign-in needed. Your answers stay on this device.</p></div><p class="muted">Coverage is partial. A checklist is not legal confirmation. '+link('#about','Learn what is covered')+'.</p></aside></div>';
 const form=main.querySelector('#discovery'),review=main.querySelector('#profile-review');
 const status=main.querySelector('#profile-status');
 for(const [k,v] of Object.entries(stored))if(form.elements[k]&&typeof v==='string')form.elements[k].value=v;
 if(!stored.gstRegistration&&stored.gst)form.elements.gstRegistration.value=stored.gst==='none'?'no':'yes';
 function adapt(){
  const sal=form.elements.occupation.value==='salaried';
  main.querySelector('#profile-context').textContent=sal?'For salary income, start with your income tax return. If you also run a business, answer the GST and business questions.':'Tell us what you know about your tax registration and filing obligations.';
  const registered=form.elements.gstRegistration.value==='yes';
  main.querySelector('#gst-arrangement').hidden=!registered;
  form.elements.gst.disabled=!registered;
 }
 form.elements.gstRegistration.onchange=adapt;form.elements.occupation.forEach(r=>r.onchange=adapt);
 adapt();
 function step(n,focus=true){
  adapt();form.hidden=n===3;review.hidden=n!==3;
  for(const el of form.querySelectorAll('[data-profile-page]'))el.hidden=Number(el.dataset.profilePage)!==n;
  for(const el of main.querySelectorAll('[data-step]')){const i=Number(el.dataset.step);el.classList.toggle('step-done',i<n);if(i===n)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');}
  if(focus)(n===3?review:form.querySelector('[data-profile-page="'+n+'"]')).querySelector('h2').focus();
 }
 const show=(save=false,focus=true)=>{
  const profile=Object.fromEntries(new FormData(form));
  profile.occupation=profile.occupation||'';
  profile.gst=profile.gstRegistration==='no'?'none':profile.gstRegistration==='yes'?(profile.gst||''):'';
  if(save)status.textContent=set('profile',profile)?'Profile saved on this device.':'Storage unavailable; profile not saved.';
  const groups=profileDiscovery(data.rules,{...profile,entity:directoryEntity(profile.entity)});
  const matched=sortDirectory(groups.matched,nextByRule),additional=sortDirectory(groups.additional,nextByRule);
  main.querySelector('#profile-description').textContent=[profile.entity,profile.state,profile.industry].filter(Boolean).join(' · ')||'No legal structure or location supplied; review applicability carefully.';
  main.querySelector('#discover-count').textContent=matched.length+' to review first · '+additional.length+' need more information';
  main.querySelector('#discover-results').innerHTML='<p class="notice">Check each record’s applicability before tracking. '+(!profile.state?'Location unknown; review geographic applicability.':profile.state!=='Kerala'?'State-specific rules for this state are not yet implemented.':'Kerala coverage is partial.')+'</p><h3>Possible matches — review first</h3>'+(matched.length?matched.map(r=>directoryRow(r,today,'Possible match · check conditions')).join(''):empty('No clear matches from your answers yet. Review the possible obligations below.'))+'<details class="profile-extra"'+(!matched.length?' open':'')+'><summary>Possible obligations needing more information ('+additional.length+')</summary>'+additional.map(r=>directoryRow(r,today,'More information needed')).join('')+'</details><p class="muted">'+groups.excluded.length+' records hidden because supplied facts or recorded tags conflict. '+link('#compliances','Browse all supported records')+'</p>';
  step(3,focus);
 };
 main.querySelector('#profile-next').onclick=()=>{if(form.elements.entity.reportValidity()&&form.elements.state.reportValidity())step(2);};
 main.querySelector('#profile-back').onclick=()=>step(1);
 main.querySelector('#profile-edit').onclick=()=>{status.textContent='';step(1);};
 form.onsubmit=e=>{e.preventDefault();if(!form.querySelector('[data-profile-page="1"]').hidden){main.querySelector('#profile-next').click();return;}show(true);};
 main.querySelector('#clear-profile').onclick=()=>{if(set('profile',{})){form.reset();main.querySelector('#discover-results').innerHTML='';main.querySelector('#discover-count').textContent='';status.textContent='Profile cleared.';step(1);}else status.textContent='Browser storage could not be cleared.';};
 if(Object.keys(stored).length)show(false,false);else step(1,false);
}
function tracker(today){
 const rows=tracked.map(r=>({record:r,item:trackedOccurrence(data,r,today)})).sort((a,b)=>(a.item?.due||a.record.due).localeCompare(b.item?.due||b.record.due));
 const overdue=rows.filter(x=>x.item&&x.record.status==='pending'&&x.item.due<today).length;
 const upcoming=rows.filter(x=>x.item&&x.record.status==='pending'&&x.item.due>=today).length;
 const completed=rows.filter(x=>x.record.status==='completed').length;
 const pendingCalendar=rows.filter(x=>x.item&&x.record.status==='pending'&&x.item.due>=today).map(x=>x.item);
 main.innerHTML=heading('My deadlines','Track individual filing periods on this device. A saved date is not a confirmation of applicability.')+coverageNotice()+
 '<div class="tracker-stats"><div><small>Upcoming</small><strong>'+upcoming+'</strong></div><div><small>Overdue</small><strong>'+overdue+'</strong></div><div><small>Completed</small><strong>'+completed+'</strong></div></div>'+
 '<div class="tools">'+link('#compliances','Add from library')+link('#discover','Discover obligations')+link('#events','Saved event deadlines')+'<button id="export-tracker" type="button"'+(!rows.length?' disabled':'')+'>Export tracker CSV</button></div><details class="profile-extra"><summary>Export upcoming tracked dates to calendar</summary><div class="tools"><label>Reminder before deadline<select id="calendar-days"><option value="1">1 day</option><option value="3" selected>3 days</option><option value="7">7 days</option></select></label><button type="button" id="export-tracker-ics"'+(!pendingCalendar.length?' disabled':'')+'>Download calendar (.ics)</button></div><p class="muted">'+pendingCalendar.length+' upcoming pending tracked periods. Excludes saved events, completed, overdue and unresolved records.</p></details><p class="muted">No account or cloud sync. Calendar exports are snapshots; manually check new extensions. A completed period does not mark future periods complete.</p><div id="tracked-list">'+
 (rows.length?rows.map(({record:r,item},i)=>'<article class="panel track-row">'+(item?authorityPill(item.rule):'')+'<h3>'+link(item?occurrenceHref(item):'#compliances/'+r.ruleId,r.title)+'</h3><p>'+esc(item?periodLabel(item):r.period)+' · '+esc(item?fmt(item.due):'Last saved: '+fmt(r.due))+'</p>'+
 (!item?'<p class="notice">Current date could not be resolved; do not rely on the saved date.</p>':item.due!==r.due?'<p class="notice">Date changed since saving: '+esc(fmt(r.due))+' → '+esc(fmt(item.due))+'</p>':'')+
 '<label>Status for '+esc(r.title)+' · '+esc(r.period)+'<select data-track-status="'+i+'">'+[['pending','Pending'],['completed','Completed'],['not-applicable','Not applicable']].map(([k,v])=>'<option value="'+k+'"'+(r.status===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label><div class="tools">'+(item?'<button class="calendar-export" data-due="'+esc(item.due)+'" data-title="'+esc(r.title)+'">Calendar reminder (.ics)</button>':'')+'<button data-remove-track="'+i+'">Remove</button></div></article>').join(''):empty('Nothing tracked yet. Open the library, expand a compliance and choose Track deadline.'))+
 '</div><p id="tracker-status" role="status"></p><section><h2>Saved event deadlines</h2>'+ (saved.length?saved.flatMap(event=>eventResults(data,event,today).filter(result=>result.item).map(result=>row(result.item,today))).join('')||empty('No calculable saved event deadlines.'):empty('No events saved yet.'))+link('#events','Manage saved events')+'</section>';
 main.querySelector('#export-tracker').onclick=()=>csvDownload('my-compliances.csv',[['Compliance','Period','Current verified calculation','Last saved date','Status','Note'],...rows.map(({record:r,item})=>[r.title,r.period,item?.due??'',r.due,r.status,item?'Check official notices and applicability':'Date unresolved; do not rely on saved date'])]);
 main.querySelector('#export-tracker-ics').onclick=()=>{const url=URL.createObjectURL(new Blob([calendarSnapshot(pendingCalendar,{alarmDays:Number(main.querySelector('#calendar-days').value)})],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='my-compliance-deadlines.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const persist=next=>{if(set('tracked',next)){tracked=next;tracker(today);}else main.querySelector('#tracker-status').textContent='Browser storage unavailable. Changes not saved.';};
 main.querySelector('#tracked-list').onchange=e=>{if(e.target.dataset.trackStatus===undefined)return;const key=rows[Number(e.target.dataset.trackStatus)].record.key;persist(tracked.map(r=>r.key===key?{...r,status:e.target.value}:r));};
 main.querySelector('#tracked-list').onclick=e=>{const b=e.target.closest('[data-remove-track]');if(!b)return;persist(tracked.filter(r=>r.key!==rows[Number(b.dataset.removeTrack)].record.key));};
}

function events(today) {
  const triggers=['Company registration','Establishment starts work','Annual general meeting held','Private placement allotment','Private placement application money received','Director appointment or designation change','Director resignation','Auditor appointed or reappointed at AGM','Non-debenture charge created or modified','Office change','Share allotment','Hiring','Crossing a threshold','Starting to import or export','Property purchase','Foreign investment','Business closure'];
  main.innerHTML=heading('Event-based deadlines','Check deadlines tied to an actual event. Saved dates stay in this browser.')+
    '<form class="panel"><div class="filters"><label><span id="event-label">Event</span><select aria-labelledby="event-label" name="trigger" required><option value="">Choose an event</option>'+
    triggers.map(value=>'<option value="'+esc(value)+'">'+esc(value)+(data.rules.some(rule=>rule.formula.trigger===value)?'':' — coverage pending')+'</option>').join('')+'</select></label><label>Actual date<input name="date" type="date" required min="1900-01-01" max="'+today+
    '"></label><label><span id="entity-label">Entity</span><select aria-labelledby="entity-label" name="entity"><option value="">Unknown</option>'+['Company','LLP','Partnership','Sole proprietor','Trust'].map(option).join('')+
    '</select></label><label><span id="location-label">Location</span><select aria-labelledby="location-label" name="state"><option value="">Unknown</option><option>Kerala</option><option>Outside Kerala</option></select></label>'+
    '<label data-fact="Company registration"><span id="government-label">Government owned or controlled?</span><select aria-labelledby="government-label" name="governmentControlled"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+
    '<label data-fact="Establishment starts work"><span id="shop-label">Covered under Kerala Shops Act?</span><select aria-labelledby="shop-label" name="coveredKeralaShop"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+
    '<label data-fact="Annual general meeting held">Ordinary adopted financial statement route? (not OPC or Producer Company)<select name="ordinaryAdoptedFinancialStatementRoute"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Annual general meeting held">Ordinary annual return route?<select name="ordinaryAnnualReturnRoute"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Private placement allotment|Private placement application money received">Section 42 private placement?<select name="section42PrivatePlacement"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Private placement application money received">Not allotted within 60 days? (confirm only after that period)<select name="notAllottedWithin60Days"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Director appointment or designation change|Auditor appointed or reappointed at AGM">Is this an IFSC company?<select name="ifscCompany"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Director appointment or designation change">Reportable DIR-12 appointment or designation change?<select name="dir12Reportable"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Auditor appointed or reappointed at AGM">Appointment under section 139(1) at this AGM?<select name="adt1AgmAppointment"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '<label data-fact="Non-debenture charge created or modified">Ordinary CHG-1 registration route?<select name="chg1OrdinaryRoute"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>'+ '</div><div class="tools"><button>Calculate deadlines</button><button type="reset">Clear form</button></div><p id="event-coverage" class="muted" role="status"></p></form>'+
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
      governmentControlled:bool('governmentControlled'),coveredKeralaShop:bool('coveredKeralaShop'),ordinaryAdoptedFinancialStatementRoute:bool('ordinaryAdoptedFinancialStatementRoute'),ordinaryAnnualReturnRoute:bool('ordinaryAnnualReturnRoute'),section42PrivatePlacement:bool('section42PrivatePlacement'),notAllottedWithin60Days:bool('notAllottedWithin60Days'),ifscCompany:bool('ifscCompany'),dir12Reportable:bool('dir12Reportable'),adt1AgmAppointment:bool('adt1AgmAppointment'),chg1OrdinaryRoute:bool('chg1OrdinaryRoute')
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
 '<section><h2>How deadline counts work</h2><p>The dashboard counts each scheduled filing period and scope once when its current calculated due date falls from today through the selected end date, inclusive (India Standard Time). The chosen authority and deadline-type filters are applied. Only monthly, quarterly, half-yearly and annual occurrences from the implemented catalog are counted; approved extensions are applied. Saved event deadlines are listed separately, and ongoing duties have no scheduled date. This is a calendar count, not your personal legal obligations.</p></section><section><h2>Where dates come from</h2><p>Official legislation, notifications and filing guidance. Dates use Indian calendar days, including weekends, unless an applicable rule or recorded extension changes them.</p><p>Latest agent check: '+esc(latest?fmt(latest):'Not recorded')+'. No independent professional review has been recorded. Confirm applicability and current deadlines on the official portal.</p><p>'+link(repo+'/issues','Report a correction')+' · '+link(repo,'Repository')+'</p></section>'+
 '<section><h2>Browser data</h2><p>Saved events, tracked deadlines, profile, filters and theme stay on this device.</p><button id="clear-data" type="button">Clear local data</button><p id="clear-status" role="status"></p></section>';
  main.querySelector('#clear-data').onclick=()=>{
    try{
      localStorage.removeItem('ice:events');
      localStorage.removeItem('ice:theme');
      localStorage.removeItem('ice:directory');
      localStorage.removeItem('ice:tracked');localStorage.removeItem('ice:profile');tracked=[];
      saved=[];
      applyTheme(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
      main.querySelector('#clear-status').textContent='Local events and preferences cleared.';
    }catch{main.querySelector('#clear-status').textContent='Browser storage could not be cleared.';}
  };
}

function render(focus=false){
  stopCarousel();stopCarousel=()=>{};
  lastDay=todayIST();
  nextByRule=nextOccurrences(data,lastDay);visibleOccurrences=new Map();
  const [requested,target,...rest]=location.hash.slice(1).split('/');
  let initialQuery='';if(target==='search')try{initialQuery=decodeURIComponent(rest.join('/'));}catch{}
  const routes={occurrence:()=>occurrencePage(lastDay,target),home:()=>home(lastDay),compliances:()=>compliances(lastDay,target,initialQuery),discover:()=>discover(lastDay),tracker:()=>tracker(lastDay),events:()=>events(lastDay),updates,about};
  const page=Object.hasOwn(routes,requested)?requested:'home';
  for(const item of document.querySelectorAll('nav a')){
    if(item.hash==='#'+(page==='occurrence'?'compliances':page))item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  routes[page]();
  document.title=(page==='home'?'':(document.querySelector('nav a[aria-current]')?.textContent||({events:'Event-based deadlines',about:'About'})[page]||'Find my compliances')+' | ')+'Indian Compliance Engine';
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
    else if(page==='about'||page==='tracker'||page.startsWith('compliances')||page.startsWith('occurrence'))render();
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
