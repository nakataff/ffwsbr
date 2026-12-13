(()=>{'use strict';
const $=id=>document.getElementById(id),board=$('home-laff-board'),home=$('home');if(!board||!home)return;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base='/laff-2026-s2/',fmt=v=>Number(v||0).toLocaleString('pt-BR'),teamLink=t=>base+'?time='+encodeURIComponent(t.name)+'#laff-team-profile',playerLink=base+'#laff-mvp',logo=t=>t?.logo||'/escudo.webp';
const rail=home.querySelector('.home-main-layout > .home-left-rail'),center=home.querySelector('.home-center-column'),media=window.matchMedia('(max-width: 900px)');
function place(){const target=media.matches?rail:center;if(target)target.prepend(board)}place();media.addEventListener?.('change',place);
const tabs=[...board.querySelectorAll('[role=tab]')];function select(id,focus=false){for(const t of tabs){const active=t.id===id;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;t.classList.toggle('is-active',active);$(t.getAttribute('aria-controls')).hidden=!active;if(active&&focus)t.focus()}}
tabs.forEach((t,i)=>{t.onclick=()=>select(t.id);t.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();select(tabs[e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+1)%tabs.length].id,true)}});
const img=(src,cls,size)=>'<img class="'+cls+'" src="'+esc(src)+'" alt="" width="'+size+'" height="'+size+'" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=\'/escudo.webp\'">';
const tile=t=>'<a class="home-global-team home-laff-team" href="'+teamLink(t)+'" data-team-id="'+t.id+'"><span class="home-global-team-image">'+img(logo(t),'home-laff-crest',64)+'</span><strong>'+esc(t.name)+'</strong></a>';
const section=(title,rows,kind)=>'<section class="home-global-region home-laff-region '+kind+'"><header><h3>'+esc(title)+'</h3><span class="home-global-region-count">'+rows.length+'</span></header><div class="home-global-team-grid">'+rows.map(tile).join('')+'</div></section>';
const alpha=(a,b)=>a.name.localeCompare(b.name,'pt-BR');
let homeStat='kills';const homeStats={kills:['Abates','K'],damage:['Dano','D'],assists:['Assistências','A']};
function rankings(d){const teams=new Map(d.teams.map(t=>[t.id,t]));const standings=[...d.teams].sort((a,b)=>b.points-a.points||b.booyahs-a.booyahs||b.kills-a.kills);
 $('home-tbody-teams').innerHTML=standings.slice(0,6).map((t,i)=>'<tr><td class="home-rank-pos">'+(i+1)+'</td><td class="home-rank-media"><a href="'+teamLink(t)+'">'+img(logo(t),'home-rank-team-logo',30)+'</a></td><td class="home-rank-main"><a class="home-rank-identity" href="'+teamLink(t)+'"><span><b>'+esc(t.name)+'</b><small>Grupo '+esc(t.group)+' · '+t.matches+' Q</small></span></a></td><td class="home-rank-number home-rank-points">'+fmt(t.points)+'</td><td class="home-rank-number">'+fmt(t.kills)+'</td></tr>').join('');
 const widget=$('home-ranking-kills'),heading=widget.querySelector('h3'),head=widget.querySelector('thead th:nth-child(4)');heading.textContent='Top 6 '+homeStats[homeStat][0];if(head)head.textContent=homeStats[homeStat][1];let control=widget.querySelector('[data-home-laff-stat]');if(!control){control=document.createElement('select');control.dataset.homeLaffStat='1';control.setAttribute('aria-label','Estatística do Top 6 LAFF');control.style.cssText='width:100%;max-width:100%;margin:4px 0 8px;padding:6px 8px;color:inherit;background:#172333;border:1px solid #3b4a60;border-radius:7px';control.innerHTML=Object.entries(homeStats).map(([k,[label]])=>'<option value="'+k+'">'+label+'</option>').join('');heading.after(control);control.onchange=()=>{homeStat=control.value;rankings(d)}}control.value=homeStat;
 $('home-tbody-players').innerHTML=[...d.players].filter(p=>Number.isFinite(p[homeStat])).sort((a,b)=>b[homeStat]-a[homeStat]||b.kills-a.kills||b.matches-a.matches).slice(0,6).map((p,i)=>{const t=teams.get(p.teamId);return '<tr><td class="home-rank-pos">'+(i+1)+'</td><td class="home-rank-media"><a href="'+playerLink+'">'+img(logo(t),'home-rank-team-logo',30)+'</a></td><td class="home-rank-main"><a class="home-rank-identity" href="'+playerLink+'"><span><b>'+esc(p.name)+'</b><small>'+esc(t?.name)+'</small></span></a></td><td class="home-rank-number">'+fmt(p[homeStat])+'</td><td class="home-rank-number">'+fmt(p.matches)+'</td></tr>'}).join('');
 $('home-ranking-teams').dataset.homeRankingStage='Classificatória · '+d.days.length+' dias';$('home-ranking-kills').dataset.homeRankingStage='Classificatória · até o Dia '+(d.statsCoverage?.days?.length??d.days.length);if(d.statsCoverage?.days?.length<d.days.length)heading.textContent+=' (até dia '+d.statsCoverage.days.length+')';
}

function renderSelection(d){
 const host=$('home-laff-selection');if(!host)return;
 const teams=new Map(d.teams.map(t=>[t.id,t])),players=[...d.players].sort((a,b)=>b.kills-a.kills||b.kills/b.matches-a.kills/a.matches||a.name.localeCompare(b.name,'pt-BR')).slice(0,5);
 const dates=[...d.days,...(d.aggregateDays||[])].map(x=>x.date).sort(),shortDate=v=>v?.slice(8,10)+'/'+v?.slice(5,7);
 // This snapshot contains the first week only, not player-by-day splits.
 const firstWeek=dates.length&&Date.parse(dates.at(-1))-Date.parse(dates[0])<7*86400000;
 host.innerHTML='<h3>'+(firstWeek?'Seleção da semana':'Seleção da classificatória')+'</h3><p class="home-laff-selection-meta">'+(firstWeek?shortDate(dates[0])+' a '+shortDate(dates.at(-1)):'Acumulado até o Dia '+(d.statsCoverage?.days?.length??d.days.length))+' · 5 destaques por abates</p><div class="home-laff-selection-list">'+players.map((p,i)=>{const t=teams.get(p.teamId);return '<a class="home-weekly-player home-laff-selection-player" href="'+playerLink+'">'+img(logo(t),'home-rank-avatar',42)+'<span class="home-weekly-player-name"><b>'+esc(p.name)+'</b><small>'+esc(t?.name)+'</small></span><span class="home-weekly-stat"><small>K</small><b>'+fmt(p.kills)+'</b></span><span class="home-weekly-stat"><small>K/Q</small><b>'+ (p.kills/p.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'</b></span></a>'}).join('')+'</div><a class="home-widget-link-btn" href="'+base+'#laff-selecoes">Ver seleções completas →</a>';
}
let schedule=[],broadcastTimer=null,lastBroadcastKey='';
const stamp=(date,time)=>Date.parse(date+'T'+time+':00-03:00');
function broadcastState(now){
 const round=schedule.find(r=>now<r.end);
 return round?{round,live:now>=round.start}:null;
}
function tickBroadcast(){
 const host=$('home-laff-broadcast');if(!host)return;
 if(!home.classList.contains('active')||document.hidden)return;
 const now=Date.now(),state=broadcastState(now);
 if(!state){host.hidden=false;host.innerHTML='<div class="home-laff-broadcast-info"><small>CALENDÁRIO</small><strong>Nenhuma próxima rodada cadastrada</strong><a href="'+base+'#laff-datas">Ver datas</a></div>';stopBroadcast();return}
 const {round:r,live}=state,key=r.date+':'+r.day+':'+live;
 if(key!==lastBroadcastKey){lastBroadcastKey=key;host.hidden=false;host.classList.toggle('is-live',live);host.innerHTML='<div class="home-laff-broadcast-info"><small>'+(live?'TRANSMISSÃO · HORÁRIO PREVISTO':'PRÓXIMA RODADA · DIA '+r.day)+'</small><strong>GRUPO '+esc(r.groups[0])+' × GRUPO '+esc(r.groups[1])+'</strong><span>'+esc(r.date.slice(8,10)+'/'+r.date.slice(5,7))+' · 13h (Brasília)</span></div>'+(live?'<a class="home-laff-watch" href="https://www.youtube.com/@ffesportsbr/live" target="_blank" rel="noopener noreferrer"><span class="home-laff-live-dot"></span> ASSISTIR AO VIVO</a>':'<div class="home-laff-clock" role="timer" aria-label="Tempo para a transmissão">'+['DIAS','HORAS','MIN','SEG'].map((label,i)=>'<span><b data-laff-clock="'+i+'">00</b><small>'+label+'</small></span>').join('')+'</div>');}
 if(!live){const sec=Math.max(0,Math.ceil((r.start-now)/1000)),values=[Math.floor(sec/86400),Math.floor(sec%86400/3600),Math.floor(sec%3600/60),sec%60];host.querySelectorAll('[data-laff-clock]').forEach((n,i)=>n.textContent=String(values[i]).padStart(2,'0'))}
}
function stopBroadcast(){if(broadcastTimer!==null){clearInterval(broadcastTimer);broadcastTimer=null}}
function syncBroadcast(){if(!home.classList.contains('active')||document.hidden){stopBroadcast();return}tickBroadcast();if(broadcastState(Date.now())&&broadcastTimer===null)broadcastTimer=setInterval(tickBroadcast,1000)}
function initBroadcast(d){const completed=new Set(d.days.map(r=>r.day));schedule=(d.schedule||[]).filter(r=>!completed.has(r.day)).map(r=>({...r,start:stamp(r.date,r.liveStart24||'12:50'),end:stamp(r.date,r.liveEnd24||'16:05')})).filter(r=>Number.isFinite(r.start)&&r.end>r.start&&r.groups?.length===2).sort((a,b)=>a.start-b.start);lastBroadcastKey='';syncBroadcast()}
document.addEventListener('visibilitychange',syncBroadcast);
new MutationObserver(()=>{if(schedule.length)syncBroadcast()}).observe(home,{attributes:true,attributeFilter:['class']});

function render(d){$('home-laff-summary').textContent=(d.qualifierFinished?'Classificatória encerrada · ':'Classificatória · ')+d.days.length+' dias concluídos · '+d.teams.length+' equipes';const qualified=d.teams.filter(t=>t.qualification==='qualified').sort(alpha),invited=d.teams.filter(t=>t.qualification==='invited').sort(alpha);
 $('home-laff-panel-teams').innerHTML='<div class="home-laff-origin-grid">'+section('Equipes convidadas',invited,'invited')+section('Equipes classificadas',qualified,'qualified')+'</div>';
 $('home-laff-panel-groups').innerHTML='<div class="home-laff-groups-grid">'+['A','B','C','D'].map(g=>section('Grupo '+g,d.teams.filter(t=>t.group===g).sort(alpha),'group')).join('')+'</div>';
 rankings(d);
 renderSelection(d);initBroadcast(d);
}
let pending=null,loaded=false;
function load(){if(loaded||!home.classList.contains('active'))return pending;if(pending)return pending;pending=fetch(base+'data.json?v=20261213-drops36',{cache:'default'}).then(r=>{if(!r.ok)throw Error('Resultados indisponíveis');return r.json()}).then(d=>{if(!Array.isArray(d.teams)||!Array.isArray(d.players))throw Error('Dados inválidos');render(d);loaded=true}).catch(()=>{const panel=$('home-laff-panel-teams');panel.innerHTML='<p class="home-global-error">Não foi possível carregar as equipes. <button class="home-global-tab" type="button" id="home-laff-retry">Tentar novamente</button></p>';$('home-laff-retry').onclick=load;for(const id of ['home-tbody-teams','home-tbody-players'])$(id).innerHTML='<tr><td colspan="5" class="home-weekly-empty">Resultados indisponíveis.</td></tr>'}).finally(()=>pending=null);return pending}
window.cffHomeRenderFinalStats=()=>{load();return true};
new MutationObserver(load).observe(home,{attributes:true,attributeFilter:['class']});load();
})();