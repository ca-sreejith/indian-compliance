import {validDate, addDays, todayIST, inWindow, daysBetween, calendar, directory, eventResults, compare, feedHealth, deadlineNotice} from './engine.js';

const main = document.querySelector('main');
const repo = 'https://github.com/ca-sreejith/indian-compliance';
const fmt = date => new Intl.DateTimeFormat('en-IN', {dateStyle:'medium',timeZone:'UTC'}).format(new Date(date));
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
const periodLabel=item=>item.rule.formula.kind==='event'?'Event date: '+fmt(item.period):item.period;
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
let saved = get('events', []);
if (!Array.isArray(saved)) saved = [];
saved = saved.filter(event => event && typeof event.id === 'string' && validDate(event.date) && event.facts && typeof event.facts === 'object');

function detail(rule, today) {
  const near = calendar(data,addDays(today,-365),addDays(today,366),today).filter(item => item.rule.id === rule.id);
  const dates = near.slice().reverse().filter(item=>item.due<today).slice(0,3).reverse()
    .concat(near.filter(item=>item.due>=today).slice(0,3));
  const fields = [
    ['Authority',rule.authority],['Legislation',rule.law+' · '+rule.reference],['Applicability',rule.conditions],
    ['Deadline formula',formulaText(rule)],['Engine coverage starts',fmt(rule.effectiveFrom)],
    ['Last legal verification',fmt(rule.verifiedOn)],['Legal effective date',rule.legalEffectiveFrom ? fmt(rule.legalEffectiveFrom) : 'Pending verification'],['Documents',rule.documents ?? 'Pending verification'],
    ['Consequences',rule.consequences ?? 'Pending verification']
  ];
  return '<details class="rule" id="rule-'+esc(rule.id)+'"><summary>'+esc(rule.title)+'</summary><p>'+
    esc(rule.purpose)+'</p><p>'+pills(rule)+'</p><dl>'+fields.map(([label,value])=>
    '<dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd>').join('')+'</dl>'+
    (dates.length ? '<h3>Standard dates and recorded changes</h3><ul>'+dates.map(item=>
      '<li>'+esc(item.period)+' · '+fmt(item.due)+(item.history.length ? ' (original '+fmt(item.original)+')<ul>'+
        item.history.map(change=>'<li>'+link(change.source,change.reference)+' · '+fmt(change.due)+'</li>').join('')+'</ul>' : '')+'</li>').join('')+'</ul>' : '')+
    amendmentHistory(rule)+
    '<p>'+rule.sources.map((source,index)=>link(source,'Official source '+(index+1))).join(' · ')+
    (rule.portal?' · '+link(rule.portal,'Filing portal'):'')+'</p></details>';
}

function amendmentHistory(rule) {
  const changes=data.amendments.filter(item=>item.ruleId===rule.id);
  return changes.length ? '<h3>Amendment history</h3><ul>'+changes.map(item=>
    '<li>'+esc(item.period)+' · '+fmt(item.original)+' revised to '+fmt(item.due)+' · '+
    link(item.source,item.reference)+'</li>').join('')+'</ul>' : '<p class="muted">No amendments recorded.</p>';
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
    (source.error ? ' · '+esc(source.error) : '')+'</p>').join('');
}
const itm = value => new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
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

// Common card adapted from Smit-Prajapati's Uiverse glass/3D card (MIT).
function commonCard(item,today){
  const rule=item.rule;
  return '<article class="common-parent"><div class="common-glass-card">'+
    '<div class="common-glass" aria-hidden="true"></div>'+
    '<div class="common-logo" aria-hidden="true"><span class="common-circle common-circle1"></span><span class="common-circle common-circle2"></span><span class="common-circle common-circle3"></span><span class="common-circle common-circle4"></span><span class="common-circle common-circle5">▤</span></div>'+
    '<div class="common-content"><p class="common-authority">'+esc(rule.authority)+'</p><h3>'+link('#compliances/'+rule.id,rule.title)+'</h3>'+
    dateLabel(item,today)+'<p class="common-period">'+esc(periodLabel(item))+'</p></div>'+
    '<div class="common-bottom"><div class="common-labels">'+pills(rule)+'</div>'+link('#compliances/'+rule.id,'View details →')+'</div></div></article>';
}
function specialisedCard(item,today){
  const rule=item.rule, days=daysBetween(today,item.due);
  const tone=days<=2?'urgent':days<=5?'soon':'later';
  return '<article class="flip-card '+tone+'" data-flipped="false"><div class="flip-stage"><div class="flip-inner">'+
    '<div class="flip-face flip-front"><p class="card-kicker">'+esc(rule.authority)+'</p><h3>'+link('#compliances/'+rule.id,rule.title)+'</h3>'+
    dateLabel(item,today)+'<p class="muted card-period">'+esc(periodLabel(item))+'</p><div class="scope-footer">'+pills(rule)+'</div></div>'+
    '<div class="flip-face flip-back" inert aria-hidden="true"><p class="card-kicker">Who must comply?</p><h3>'+esc(rule.title)+'</h3><p>'+esc(rule.conditions)+'</p><div class="scope-footer">'+dateLabel(item,today)+link('#compliances/'+rule.id,'Full compliance details')+'</div></div>'+
    '</div></div><button type="button" class="flip-toggle" aria-pressed="false" aria-label="Show applicability for '+esc(rule.title)+'">Show applicability <span aria-hidden="true">↻</span></button></article>';
}
function setupCarousel(strip,count){
  if(!strip)return;
  strip.querySelectorAll('.flip-card').forEach(card=>{
    const button=card.querySelector('.flip-toggle'),front=card.querySelector('.flip-front'),back=card.querySelector('.flip-back');
    button.onclick=()=>{
      const flipped=card.dataset.flipped!=='true';
      card.dataset.flipped=String(flipped);button.setAttribute('aria-pressed',String(flipped));
      front.inert=flipped;back.inert=!flipped;
      front.setAttribute('aria-hidden',String(flipped));back.setAttribute('aria-hidden',String(!flipped));
      button.innerHTML=(flipped?'Show deadline':'Show applicability')+' <span aria-hidden="true">↻</span>';
      button.setAttribute('aria-label',(flipped?'Show deadline for ':'Show applicability for ')+card.querySelector('.flip-back h3').textContent);
    };
  });
  if(count<=1)return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const buttons=document.createElement('div');buttons.className='carousel-controls';
  buttons.innerHTML='<button type="button" aria-controls="special">← Previous card</button><button type="button" aria-controls="special">Next card →</button><button type="button" aria-controls="special" aria-pressed="false">Pause scrolling</button>';
  strip.before(buttons);
  const [previous,next,pause]=buttons.children;
  let paused=motion.matches||count<=3;
  const refreshOverflow=()=>{buttons.hidden=strip.scrollWidth<=strip.clientWidth+4;};
  const observer=new ResizeObserver(refreshOverflow);observer.observe(strip);refreshOverflow();
  const updatePause=()=>{pause.textContent=paused?'Resume scrolling':'Pause scrolling';pause.setAttribute('aria-pressed',String(paused));};
  const step=direction=>{const distance=strip.firstElementChild.getBoundingClientRect().width+12;
    if(direction>0&&strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-4)strip.scrollTo({left:0,behavior:motion.matches?'instant':'smooth'});
    else if(direction<0&&strip.scrollLeft<=4)strip.scrollTo({left:strip.scrollWidth,behavior:motion.matches?'instant':'smooth'});
    else strip.scrollBy({left:direction*distance,behavior:motion.matches?'instant':'smooth'});};
  previous.onclick=()=>{paused=true;updatePause();step(-1);};next.onclick=()=>{paused=true;updatePause();step(1);};
  pause.onclick=()=>{paused=!paused;updatePause();};
  const onMotion=()=>{if(motion.matches){paused=true;updatePause();}};
  motion.addEventListener('change',onMotion);updatePause();
  const timer=setInterval(()=>{if(!paused&&!buttons.hidden&&!motion.matches&&!document.hidden&&!strip.matches(':hover')&&!strip.contains(document.activeElement)&&!buttons.contains(document.activeElement)&&!strip.querySelector('[data-flipped="true"]'))step(1);},7000);
  stopCarousel=()=>{clearInterval(timer);observer.disconnect();motion.removeEventListener('change',onMotion);};
}
function home(today) {
  const end=addDays(today,7);
  const list=calendar(data,today,end,today);
  const common=list.filter(item=>item.rule.classification==='common');
  const special=list.filter(item=>item.rule.classification!=='common');
  const local=saved.flatMap(event=>eventResults(data,event,today).map(result=>result.item)
    .filter(item=>item && inWindow(item.due,today)).map(item=>({...item,id:item.id+event.id}))).sort(compare);
  main.innerHTML='<div class="hero"><p class="eyebrow">INDIA · COMPLIANCE CALENDAR</p><h1>Stay ahead of deadlines.</h1>'+
    '<p class="hero-dates">'+fmt(today)+' – '+fmt(end)+'</p><p class="hero-copy">Your statutory obligations, in one place.</p><a class="primary-cta" href="#compliances">Explore compliances <span aria-hidden="true">→</span></a></div>'+

    '<section id="home-dates"><div class="section-head"><h2>Upcoming common compliances</h2>'+link('#compliances','View directory')+'</div>'+
    (common.length?'<div class="common-strip" role="region" aria-label="Upcoming common compliance cards" tabindex="0">'+common.map(item=>commonCard(item,today)).join('')+'</div>':empty('No dates for covered common rules in this window.'))+'</section>'+
    '<section><div class="section-head"><h2>Other upcoming compliances</h2>'+link('#compliances/all','View all obligations')+'</div>'+
    (special.length?'<div class="scroller" id="special" role="region" aria-label="Specialised deadline cards" tabindex="0" data-overflow="'+(special.length>3)+'">'+
      special.map(item=>specialisedCard(item,today)).join('')+
      '</div>':empty('No dates for covered specialised rules in this window.'))+'</section>'+
    '<section><div class="section-head"><h2>Saved event deadlines</h2>'+link('#events','Open event calculator')+'</div>'+
    (local.length?local.map(item=>row(item,today)).join(''):empty('No saved event deadlines in this window.'))+'</section>'+
    '<section><div class="section-head"><h2>Deadline updates</h2>'+link('#updates','View all')+'</div>'+updateCards(deadlineItems().slice(0,3))+'</section>';
  setupCarousel(main.querySelector('#special'),special.length);
}

function categoryAccordion(){
  const categories=[...new Set(data.rules.map(rule=>rule.authority))];
  return '<section class="category-section"><h2>Browse by authority</h2><div class="category-accordion" aria-label="Compliance authorities">'+categories.map((name,index)=>'<details'+(index===0?' open':'')+'><summary>'+esc(name)+'</summary><div class="category-content">'+data.rules.filter(r=>r.authority===name).map(r=>'<p>'+link('#compliances/'+r.id,r.title)+'</p>').join('')+'</div></details>').join('')+'</div></section>';
}
function compliances(today, target) {
  main.innerHTML=heading('Compliance directory','Browse source-linked obligations. Filters expand discovery and do not determine your filing obligations.')+
    '<p class="notice">Coverage starts on the dates shown in each record. Calendar histories only include recorded revisions.</p>'+
    '<form id="directory"><div class="filters"><label>Search obligations<input name="query" type="search" placeholder="Form, authority or law"></label>'+
    '<details><summary>Add industry-specific compliances</summary><label>Find industry<input id="industry-query" type="search"></label><div class="checks">'+
    data.industries.map(value=>'<label><input type="checkbox" name="industry" value="'+esc(value)+'">'+esc(value)+'</label>').join('')+'</div></details>'+
    '<label><span id="entity-label">Entity</span><select aria-labelledby="entity-label" name="entity"><option value="">Any</option>'+entities.map(option).join('')+'</select></label>'+
    '<label><span id="state-label">State or UT</span><select name="state" aria-labelledby="state-label"><option value="">Any</option><option value="central">Central only</option>'+states.map(option).join('')+'</select></label></div>'+
    '<div class="tools"><button>Apply</button><button type="reset">Reset</button><label><input name="all" type="checkbox"> Show full directory</label></div></form>'+
    '<p class="muted">Matching industries, entity or state add records. Central only excludes state records. Search checks the full supported directory.</p>'+
    '<p id="count" role="status"></p><p id="filter-coverage" class="muted"></p><div id="results"></div>'+categoryAccordion();
  const form=main.querySelector('form'), results=main.querySelector('#results'), count=main.querySelector('#count');
  const prefs=get('directory',{})||{};
  if(!target){
    for(const el of form.querySelectorAll('[name="industry"]'))el.checked=Array.isArray(prefs.industries)&&prefs.industries.includes(el.value);
    form.elements.entity.value=entities.includes(prefs.entity)?prefs.entity:'';
    form.elements.state.value=states.includes(prefs.state)||prefs.state==='central'?prefs.state:'';
    form.elements.all.checked=prefs.all===true;
  }else form.elements.all.checked=true;
  const accordion=main.querySelector('.category-accordion');
  accordion.addEventListener('toggle',event=>{if(event.target.open)for(const panel of accordion.querySelectorAll('details'))if(panel!==event.target)panel.open=false;},true);
  function list(){
    const values=new FormData(form);
    const matches=directory(data.rules,{query:values.get('query'),industries:values.getAll('industry'),
      entity:directoryEntity(values.get('entity')),state:values.get('state'),all:values.has('all')});
    const state=values.get('state'),entity=values.get('entity'),industries=values.getAll('industry');
    const warnings=[];
    if(state&&state!=='central'&&!data.rules.some(r=>r.state===state))warnings.push('No verified state-specific rules for '+state+' yet; central records may still appear.');
    if(entity&&!data.rules.some(r=>r.entities.includes(directoryEntity(entity))))warnings.push('No dedicated entity rules implemented for '+entity+' yet.');
    if(companyTypes.has(entity))warnings.push('General company obligations are shown; company subtype conditions still require verification.');
    for(const industry of industries)if(!data.rules.some(r=>r.industries.includes(industry)))warnings.push('No dedicated industry records for '+industry+' yet.');
    main.querySelector('#filter-coverage').textContent=warnings.join(' ');
    count.textContent=matches.length+' obligations';
    results.innerHTML=matches.length?matches.map(rule=>detail(rule,today)).join(''):empty('No matching records in the supported directory.');
  }
  form.onsubmit=event=>{event.preventDefault();const values=new FormData(form);set('directory',{industries:values.getAll('industry'),entity:values.get('entity'),state:values.get('state'),all:values.has('all')});list();};
  form.onreset=event=>{event.preventDefault();for(const el of form.querySelectorAll('[name="industry"],[name="all"]'))el.checked=false;form.elements.entity.value='';form.elements.state.value='';form.elements.query.value='';form.querySelector('#industry-query').value='';set('directory',{});form.querySelector('#industry-query').dispatchEvent(new Event('input'));list();};
  main.querySelector('#industry-query').oninput=event=>{
    for(const label of main.querySelectorAll('.checks label')) label.hidden=!label.textContent.toLowerCase().includes(event.target.value.toLowerCase());
  };
  list();
  const selected=document.getElementById('rule-'+target);
  if(selected){selected.open=true; requestAnimationFrame(()=>selected.scrollIntoView({block:'start'}));}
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
  main.innerHTML=heading('Coverage and methodology','Independent, open-source statutory reference for India. This website is unaffiliated with government and does not provide professional advice.')+
    '<section><h2>Coverage register</h2><div class="grid">'+data.coverage.map(([name,scope,status,notes])=>'<article class="panel"><small>'+
    esc(scope)+' · '+esc(status)+'</small><h3>'+esc(name)+'</h3><p>'+esc(notes)+'</p></article>').join('')+'</div></section>'+
    '<section><h2>Government source status</h2>'+sourceStatus()+'<p class="muted">RBI and SEBI feeds are connected. CBDT has three configured adapters; consult each actual status above before relying on it. GST, MCA, labour and state adapters remain pending. A successful check is not proof that all notices are covered.</p></section><section><h2>How dates are selected</h2><p>The dashboard includes today and the next seven calendar dates in IST. The common category uses a legal applicability heuristic across more than 60% of the '+data.industries.length+
    ' tracked industries, conditional on the legal filer category. The industry list is a research taxonomy. It does not estimate how many businesses file a form.</p>'+
    '<p>Source check timestamps indicate feed retrieval. Rule details carry the separate legal verification date. Published records cover only the obligations and periods listed.</p>'+
    '<p>'+link(repo,'Repository')+' · '+link(repo+'/issues','Report a correction')+'</p></section>'+
    '<section><h2>Browser data</h2><p>Saved events, directory filters and theme preferences are stored locally on this browser.</p>'+
    '<button id="clear-data" type="button">Clear local events and preferences</button><p id="clear-status" role="status"></p></section>';
  main.querySelector('#clear-data').onclick=()=>{
    try{
      localStorage.removeItem('ice:events');
      localStorage.removeItem('ice:theme');
      localStorage.removeItem('ice:directory');
      saved=[];
      applyTheme(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
      main.querySelector('#clear-status').textContent='Local events and preferences cleared.';
    }catch{main.querySelector('#clear-status').textContent='Browser storage could not be cleared.';}
  };
}

function render(focus=false){
  stopCarousel();stopCarousel=()=>{};
  lastDay=todayIST();
  const [requested,target]=location.hash.slice(1).split('/');
  const routes={home:()=>home(lastDay),compliances:()=>compliances(lastDay,target),events:()=>events(lastDay),updates,about};
  const page=Object.hasOwn(routes,requested)?requested:'home';
  for(const item of document.querySelectorAll('nav a')){
    if(item.hash==='#'+page)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  routes[page]();
  document.title=(page==='home'?'':document.querySelector('nav a[aria-current]').textContent+' | ')+'Indian Compliance Engine';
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
    else if(page==='about')render();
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
