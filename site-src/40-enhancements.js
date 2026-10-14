function textElement(tag, cls, text) {
  const e = h(tag, cls); e.textContent = text == null ? '' : String(text); return e;
}
function localMedia(url) { return typeof url === 'string' && /^\/media\/[a-zA-Z0-9_./-]+$/.test(url) && !url.includes('..') ? url : ''; }
function renderEditorialReport(main, data, mdNum) {
  const r=data.report, box=h('article','rpt-container');
  box.setAttribute('aria-label','Matchday '+mdNum+' report');
  const actions=h('div','rpt-actions');
  const back=textElement('button','rpt-back-btn','Back to matchday '+mdNum);back.onclick=()=>go('season/'+mdNum);
  const regen=textElement('button','rpt-back-btn','Regenerate report');regen.onclick=async()=>{regen.disabled=true;try{window._lastReport=await api('/api/generate-report/'+mdNum,{engine:data.engine==='ai'?'ai':'local',force:true});go('season/'+mdNum+'/report')}catch{regen.disabled=false}};
  const print=textElement('button','rpt-back-btn','Print / Save PDF');print.onclick=()=>window.print();actions.append(back,regen,print);box.appendChild(actions);
  const hero=h('header','rpt-hero');
  hero.append(textElement('p','rpt-edition','LFA MATCHDAY EDITION · SEASON '+data.season),textElement('h1','rpt-headline',r.headline),textElement('p','rpt-subheadline',r.subheadline),textElement('p','rpt-lede',r.lede));box.appendChild(hero);
  if(String(data.engine).startsWith('local (AI fallback'))box.appendChild(textElement('p','rpt-notice','The AI writer was unavailable. This edition uses the local report writer.'));
  if(r.coverage?.partial)box.appendChild(textElement('p','rpt-notice','Partial edition · '+r.coverage.completed+' of '+r.coverage.total+' fixtures covered. Completing another fixture refreshes the available report.'));
  if(r.stories?.length){
    const section=h('section','rpt-section');section.appendChild(textElement('h2','rpt-section-title','The stories of the round'));
    const grid=h('div','rpt-story-grid');for(const story of r.stories){const card=h('div','rpt-story');card.append(textElement('h3','',story.title),textElement('p','',story.text));grid.appendChild(card)}section.appendChild(grid);box.appendChild(section);
  }
  const stats=h('div','rpt-numbers');stats.setAttribute('aria-label','Matchday numbers');for(const stat of r.byTheNumbers||[])stats.appendChild(textElement('span','rpt-number',stat));box.appendChild(stats);
  for(const [i,m] of (r.matchReports||[]).entries()) {
    const card=h('section','rpt-match');
    const header=h('header','rpt-match-header'),teams=h('div','rpt-match-teams');
    teams.append(textElement('p','rpt-fixture',m.home+' vs '+m.away),textElement('h2','rpt-match-title',m.title||m.home+' vs '+m.away));
    if(m.venue)teams.appendChild(textElement('p','rpt-match-venue',m.venue));
    const score=textElement('p','rpt-match-score',m.score?.join(' – '));score.setAttribute('aria-label',m.home+' '+m.score?.[0]+', '+m.away+' '+m.score?.[1]);header.append(teams,score);card.appendChild(header);
    const body=h('div','rpt-prose');for(const paragraph of (m.body||'').split('\n').filter(Boolean))body.appendChild(textElement('p','',paragraph));card.appendChild(body);
    if(m.keyMoment && !(m.body||'').split('\n').includes(m.keyMoment)){const key=h('aside','rpt-key-moment');key.append(textElement('h3','','From the match record'),textElement('p','',m.keyMoment));card.appendChild(key)}
    if(m.interview){
      const iv=m.interview,d=h('section','rpt-interview');d.append(textElement('h3','rpt-interview-label','In conversation · fictional interview'),textElement('p','rpt-interview-who',iv.interviewee+' · '+iv.role+' · '+iv.team));
      for(const qa of iv.questions||[]){const answer=textElement('blockquote','rpt-interview-a',qa.a);d.append(textElement('p','rpt-interview-q',qa.q),answer)}card.appendChild(d);
    }
    if(r.stills?.[i]?.length){const stills=h('div','rpt-stills');for(const svg of r.stills[i]){const still=h('div','rpt-still');still.innerHTML=svg;stills.appendChild(still)}card.appendChild(stills)}
    if(m.statisticsNote){const details=h('details','rpt-method');details.append(textElement('summary','','About these statistics'),textElement('p','',m.statisticsNote));card.appendChild(details)}
    box.appendChild(card);
  }
  if(r.tableWatch?.length){
    const section=h('section','rpt-section');section.append(textElement('h2','rpt-section-title','Table watch'),textElement('p','page-sub','Regular-season positions after this matchday. Movement compares with the previous matchday; first-round movement is omitted.'));
    const wrap=h('div','table-scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Table positions after matchday '+mdNum);
    const table=h('table','rpt-table');const caption=textElement('caption','','Regular-season table · matchday '+mdNum);table.appendChild(caption);
    const head=document.createElement('thead'),hr=document.createElement('tr');for(const title of ['Pos','Club','Points','Movement']){const th=textElement('th','',title);th.scope='col';hr.appendChild(th)}head.appendChild(hr);table.appendChild(head);
    const tbody=document.createElement('tbody');for(const row of r.tableWatch){const tr=document.createElement('tr');tr.append(textElement('td','',row.position));const club=textElement('th','',row.team);club.scope='row';tr.append(club,textElement('td','',row.points+(row.pointsGained?' (+'+row.pointsGained+')':'')),textElement('td','',row.movement>0?'Up '+row.movement:row.movement<0?'Down '+Math.abs(row.movement):'—'));tbody.appendChild(tr)}table.appendChild(tbody);wrap.appendChild(table);section.appendChild(wrap);box.appendChild(section);
  }
  if(r.manOfMatchday){const p=r.manOfMatchday,card=h('section','rpt-card rpt-motm');card.append(textElement('h2','rpt-card-title',(p.provisional?'Provisional player':'Player')+' of the matchday'),textElement('p','rpt-motm-name',p.name),textElement('p','rpt-motm-team',p.team),textElement('p','rpt-motm-reason',p.reason||''));box.appendChild(card)}
  for(const video of r.highlights||[]){const url=localMedia(video.url);if(!url)continue;box.appendChild(textElement('h3','',video.home+' vs '+video.away));const el=document.createElement('video');el.controls=true;el.preload='metadata';el.src=url;el.style.width='100%';box.appendChild(el)}
  for(const photo of r.press||[]){const url=localMedia(photo.url);if(!url)continue;const fig=document.createElement('figure'),img=document.createElement('img');img.src=url;img.alt=photo.caption;img.loading='lazy';img.style.maxWidth='100%';fig.append(img,textElement('figcaption','page-sub',photo.caption+' · AI illustration'));box.appendChild(fig)}
  if(r.lookAhead){const next=h('section','rpt-lookahead');next.append(textElement('h2','rpt-section-title','Coming up'),textElement('p','',r.lookAhead));if(r.nextRound){const list=h('ul','rpt-next-fixtures');for(const match of r.nextRound.matches)list.appendChild(textElement('li','',match.home+' vs '+match.away));next.appendChild(list)}box.appendChild(next)}
  if(r.lore)box.appendChild(textElement('p','rpt-card','League lore (editor supplied): '+r.lore));
  const notes=h('footer','rpt-sources');notes.appendChild(textElement('p','page-sub',r.editorialNote || 'Interviews are fictional. Match results and supporting records are linked below.'));
  notes.appendChild(textElement('p','page-sub',(data.engine==='ai'?'Claude editorial':'Local edition')+' · saved '+new Date(data.generatedAt).toLocaleString()));
  for(const source of r.sources || [])if(/^#[a-z0-9/-]+$/i.test(source.href||'')){const link=textElement('a','fact-source',source.label);link.href=source.href;notes.appendChild(link)}box.appendChild(notes);
  if(r.photoWarning||r.videoWarning||r.mediaWarning)box.appendChild(textElement('p','page-sub','Optional media unavailable: '+(r.photoWarning||r.videoWarning||r.mediaWarning)));
  main.appendChild(box);
}

function renderRosterControls(main, team) {
  const details=h('details','section');details.appendChild(textElement('summary','section-title','Choose lineup and captain'));
  const fields=[];const captain=document.createElement('select');captain.setAttribute('aria-label','Captain');
  const starters=team.players.filter(p=>!p.injured&&p.starter).slice(0,6).map(p=>p.name);
  for(const p of team.players){const label=textElement('label','roster-choice',''),check=document.createElement('input');check.type='checkbox';check.checked=starters.includes(p.name);check.disabled=!!p.injured;label.append(check,document.createTextNode(p.name+' · '+p.position+(p.injured?' · injured':'')));details.appendChild(label);fields.push({p,check});const option=textElement('option','',p.name);option.value=p.name;option.selected=p.name===team.captain||p.captain;captain.appendChild(option)}
  details.appendChild(captain);
  const save=textElement('button','mc-btn','Save lineup');save.onclick=async()=>{save.disabled=true;try{await api('/api/lineup',{team:team.name,players:fields.filter(f=>f.check.checked).map(f=>f.p.name),captain:captain.value});go('statistics/teams/'+encodeURIComponent(team.name))}catch{save.disabled=false}};details.appendChild(save);
  if(team.players.length<10){const intake=textElement('button','mc-btn','Youth intake — fill roster to 10');intake.onclick=async()=>{intake.disabled=true;try{await api('/api/youth-intake',{team:team.name});go('statistics/teams/'+encodeURIComponent(team.name))}catch{intake.disabled=false}};details.appendChild(intake)}
  main.appendChild(details);
}
function renderPortraitControl(main, player, team) {
  main.appendChild(actionButton('Review or generate portrait',()=>go('identities/'+player.id)));
  const details=h('details','section');details.appendChild(textElement('summary','section-title','Career and transfers'));main.appendChild(details);
  details.addEventListener('toggle',async()=>{if(!details.open||details.dataset.loaded)return;details.dataset.loaded='1';try{const c=await api('/api/career?id='+encodeURIComponent(player.id));details.appendChild(textElement('p','',c.appearances+' appearances · '+c.goals+' goals · '+c.assists+' assists'));for(const t of c.transfers)details.appendChild(textElement('p','','Season '+t.season+': '+t.from+' → '+t.to));for(const title of c.championships)details.appendChild(textElement('p','','Champion: Season '+title.season+' · '+title.team));}catch{delete details.dataset.loaded}});
}
function renderMatchdayExtras(main, mdNum) {
  const details=h('details','section');details.appendChild(textElement('summary','section-title','Matchday preview and awards race'));main.appendChild(details);
  details.addEventListener('toggle',async()=>{if(!details.open||details.dataset.loaded)return;details.dataset.loaded='1';try{const [preview,race]=await Promise.all([api('/api/preview/'+mdNum),api('/api/awards-race')]);for(const m of preview.matches||[])details.append(textElement('h3','',m.home+' vs '+m.away),textElement('p','',m.question||m.derby?.reason||''));for(const [title,key] of [['Top scorers','scorers'],['Most assists','assists'],['Goalkeepers','keepers']]){details.appendChild(textElement('h3','',title));for(const p of (race[key]||[]).slice(0,3))details.appendChild(textElement('p','',p.name+' · '+p.team+' · '+(key==='scorers'?p.goals:key==='assists'?p.assists:p.saves)))} }catch{delete details.dataset.loaded}});
}
function improveAccessibility() {
  for(const el of document.querySelectorAll('[onclick]')){const handler=el.onclick;el.classList.add('clickable');el.removeAttribute('onclick');if(handler)el.onclick=handler;}
  for(const input of document.querySelectorAll('input,select,textarea'))if(!input.labels?.length&&!input.hasAttribute('aria-label'))input.setAttribute('aria-label',input.placeholder || input.title || input.dataset.field || input.previousElementSibling?.textContent || input.closest('td')?.cellIndex!==undefined && input.closest('table')?.querySelectorAll('thead th')[input.closest('td').cellIndex]?.textContent || 'Edit value');
  for(const table of document.querySelectorAll('table.stats'))if(!table.parentElement.classList.contains('table-scroll')){const wrap=h('div','table-scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Statistics table');table.replaceWith(wrap);wrap.appendChild(table)}
  for(const e of document.querySelectorAll('div,span,td,th'))if(!e.matches('button,a,input,select,textarea')&&typeof e.onclick==='function'&&!e.hasAttribute('tabindex')){e.tabIndex=0;e.setAttribute('role','button');if(e.title)e.setAttribute('aria-label',e.title);e.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();e.click()}})}
}
async function renderDashboard(main) {
  const box=h('section','section');main.appendChild(box);
  try{const schedule=await fetchSchedule(true);if(!box.isConnected)return;const next=schedule.matchdays.find(d=>d.matches.some(m=>m.status!=='completed'));box.appendChild(textElement('h2','section-title','Season '+schedule.season));
    const nextBtn=textElement('button','mc-btn simulate',next?'Continue matchday '+next.number+' · '+next.matches.filter(m=>m.status==='completed').length+'/'+next.matches.length+' played':'View playoffs');nextBtn.onclick=()=>go(next?'season/'+next.number:'season/playoffs');box.appendChild(nextBtn);
    const stats=HISTORY.seasons.find(s=>s.number===schedule.season)?.standings||[];for(const [i,r] of stats.slice(0,5).entries()){const matches=schedule.matchdays.flatMap(d=>d.matches).filter(m=>m.status==='completed'&&(m.home===r.team||m.away===r.team)).slice(-5);const form=matches.map(m=>{const diff=m.home===r.team?m.score[0]-m.score[1]:m.score[1]-m.score[0];return diff>0?'W':diff<0?'L':'D'}).join(' ');box.appendChild(textElement('p','',`${i+1}. ${r.team} · ${r.points} pts · ${form||'Not started'}`))}
    const race=await api('/api/awards-race');if(race.scorers[0])box.appendChild(textElement('p','','Leading scorer: '+race.scorers[0].name+' · '+race.scorers[0].goals+' goals'));
  }catch{box.appendChild(textElement('p','','Match dashboard is unavailable.'))}
}
function renderMatchAnalysis(match) {
  const box=h('details','section');box.appendChild(textElement('summary','section-title','Match centre · timeline and positioning'));
  if(match.potm)box.appendChild(textElement('p','','Player of the match: '+match.potm.name+' · '+match.potm.grade+'/5'));
  box.appendChild(textElement('p','page-sub',match.statsSource||'Supporting statistics are estimated.'));
  if(match.tactics)box.appendChild(textElement('p','','Tactics: '+match.home+' · '+match.tactics[0]+'; '+match.away+' · '+match.tactics[1]));
  const shots=(match.timeline||[]).filter(e=>e.type==='shot_on'||e.type==='shot_off');
  if(shots.length){const canvas=document.createElement('canvas');canvas.width=400;canvas.height=300;canvas.style.maxWidth='100%';canvas.setAttribute('aria-label','Shot locations: home blue, away amber');const c=canvas.getContext('2d'),pitch=match.pitch||{pitchWidth:400,pitchHeight:600};c.fillStyle='#186c48';c.fillRect(0,0,400,300);c.strokeStyle='white';c.strokeRect(1,1,398,298);c.beginPath();c.moveTo(0,150);c.lineTo(400,150);c.stroke();for(const e of shots){if(!Number.isFinite(e.x)||!Number.isFinite(e.y))continue;c.fillStyle=e.team===match.home?'#60a5fa':'#fbbf24';c.beginPath();c.arc(e.x/pitch.pitchWidth*400,e.y/pitch.pitchHeight*300,4,0,Math.PI*2);c.fill()}box.appendChild(canvas);box.appendChild(textElement('p','page-sub','Recorded shots · home blue · away amber'));}
  if(match.territory?.length){const strip=h('div','territory-strip');strip.setAttribute('aria-label','Ball territory through the match');for(const t of match.territory){const seg=h('span');seg.style.background='linear-gradient(to top,#60a5fa '+Math.round(t.homeTerritory*100)+'%,#fbbf24 0)';seg.title='Home attacking territory '+Math.round(t.homeTerritory*100)+'%';strip.appendChild(seg)}box.appendChild(strip);box.appendChild(textElement('p','page-sub','Ball territory by interval; this is positional activity, not possession or expected goals.'));}
  if(match.heatmaps){const select=document.createElement('select');select.setAttribute('aria-label','Player heatmap');const items=[];for(const [side,players] of match.heatmaps.entries())for(const [name,grid] of Object.entries(players)){items.push(grid);const o=textElement('option','',name+' · '+match[side===0?'home':'away']);o.value=items.length-1;select.appendChild(o)}const canvas=document.createElement('canvas');canvas.width=160;canvas.height=240;const draw=()=>{const c=canvas.getContext('2d'),grid=items[Number(select.value)]||[],max=Math.max(1,...grid);for(let i=0;i<96;i++){c.fillStyle='rgba(245,158,11,'+(0.08+0.92*(grid[i]||0)/max)+')';c.fillRect((i%8)*20,Math.floor(i/8)*20,19,19)}};select.onchange=draw;box.append(select,canvas);draw();}
  const list=h('ol','match-timeline');for(const e of (match.timeline||[]).filter(e=>e.type==='goal'||e.type==='sub'||e.type==='penalty'))list.appendChild(textElement('li','',e.type+' · '+(e.player||e.team||'')+(e.off?' for '+e.off:'')+(e.reason?' · '+e.reason:'')+(e.captain?' · captain':'')+' · iteration '+e.i+(e.score?' · '+e.score.join('–'):'')));box.appendChild(list);return box;
}
async function renderRetrospective(main,season){try{const r=await api('/api/season-report/'+season);const box=h('section','rpt-card');box.append(textElement('h2','section-title',r.headline),textElement('p','',r.story),textElement('p','',r.goals+' regular-season goals'));main.appendChild(box)}catch{/* Awards may predate stored retrospectives. */}}
document.addEventListener('keydown',event=>{if(event.key==='Escape'){document.querySelectorAll('.nsm-overlay,.se-modal-overlay,.modal-overlay').forEach(e=>e.remove());return}if(event.key==='s'&&!event.ctrlKey&&!event.metaKey&&!event.target.matches('input,textarea,select,[contenteditable]')&&location.hash.includes('season/'))document.querySelector('.match-card .simulate:not(:disabled)')?.click()});
let accessibilityQueued=false;
new MutationObserver(()=>{if(accessibilityQueued)return;accessibilityQueued=true;queueMicrotask(()=>{accessibilityQueued=false;improveAccessibility()})}).observe(document.getElementById('main'),{childList:true,subtree:true});
document.addEventListener('keydown',event=>{if(event.ctrlKey||event.metaKey||event.altKey||event.target.matches('input,textarea,select,[contenteditable]'))return;const route=location.hash.match(/^#\/?season\/(\d+)/);if(!route)return;const md=Number(route[1]);if(event.key==='['&&md>1)go('season/'+(md-1));if(event.key===']'&&scheduleCache?.matchdays.some(d=>d.number===md+1))go('season/'+(md+1))});
improveAccessibility();
