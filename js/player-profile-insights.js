/* Player profile panels. Detailed tournament records are fetched on expansion. */
(()=>{
'use strict';
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(n,places=0)=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:places}):'—';
const sources=[
 {label:'WB 2026 S2',path:'/ffws-br-s2/stats/raio-x/',id:p=>p.id},
 {label:'FFWS Global Finals 2026',path:'/ffws-global-2026/stats/raio-x/',id:p=>p.global2026?.id}
];
function analyze(data,id){
 const player=data.players[id];
 if(!player)return null;
 const maps=new Map(),peers=new Map(),days=new Map(),bins=[0,0,0,0];
 let matches=0,teamMatches=0,best=null;
 for(const [phase,stage] of Object.entries(data.phases)){
  for(const round of stage.rounds){
   const lineup=new Map();
   for(const [other,entries] of Object.entries(round.players)){
    if(data.players[other]?.teamId!==player.teamId)continue;
    for(const [drop] of entries){
     if(!lineup.has(drop))lineup.set(drop,new Set());
     lineup.get(drop).add(other);
    }
   }
   teamMatches+=(round.teams?.[player.teamId]?.length??lineup.size);
   for(const [drop,kills,damage,assists] of round.players[id]||[]){
    const map=round.drops[drop]||'Mapa sem registro';
    if(!maps.has(map))maps.set(map,{matches:0,kills:[],damage:[],assists:[]});
    const row=maps.get(map);row.matches++;matches++;
    for(const [metric,value] of Object.entries({kills,damage,assists}))if(Number.isFinite(value))row[metric].push(value);
    for(const other of lineup.get(drop)||[])if(other!==id)peers.set(other,(peers.get(other)||0)+1);
    if(!Number.isFinite(kills))continue;
    bins[Math.min(kills,3)]++;
    const date=round.date||stage.name+' · Dia '+round.day;
    if(!days.has(date))days.set(date,{date,kills:0,phase,round:round.number,stage:stage.name});
    days.get(date).kills+=kills;
    if(!best||kills>best.kills)best={kills,map,drop,stage:stage.name,phase,round:round.number,date};
   }
  }
 }
 return {matches,teamMatches,maps,peers,bins,best,day:[...days.values()].sort((a,b)=>b.kills-a.kills)[0]};
}
function drawAnalysis(data,source,id){
 const x=analyze(data,id);
 if(!x)return '<p>Sem escalação registrada nesta edição.</p>';
 const text='<p class="pi-participation"><b>'+x.matches+' / '+x.teamMatches+'</b> quedas da equipe disputadas</p>';
 if(!x.matches)return text;
 const url=source.path+'?tipo=players&id='+encodeURIComponent(id);
 const avg=values=>values.length?number(values.reduce((sum,n)=>sum+n,0)/values.length,2):'—';
 const details=x.best?'<div class="pi-records"><a href="'+url+'&fase='+x.best.phase+'&visao=rodada&rodada='+x.best.round+'"><small>Melhor queda por abates</small><b>'+x.best.kills+' abates</b>'+safe(x.best.map)+' · Q'+x.best.drop+' · '+safe(x.best.stage)+'</a><a href="'+url+'&fase='+x.day.phase+'&visao=rodada&rodada='+x.day.round+'"><small>Melhor dia por abates</small><b>'+x.day.kills+' abates</b>'+safe(x.day.date.split('-').reverse().join('/'))+' · '+safe(x.day.stage)+'</a></div>':'';
 const peers=[...x.peers].sort((a,b)=>b[1]-a[1]||data.players[a[0]].name.localeCompare(data.players[b[0]].name,'pt-BR'));
 const manifest=Object.entries(window.CFF_GLOBAL_2026_PLAYERS||{});
 return text+details+'<h3>Regularidade por queda</h3><div class="pi-bars">'+x.bins.map((v,i)=>'<div><span>'+['0 abates','1 abate','2 abates','3+ abates'][i]+'</span><progress value="'+v+'" max="'+x.matches+'"></progress><b>'+v+'</b></div>').join('')+'</div><h3>Desempenho por mapa</h3><div class="pi-scroll"><table><thead><tr><th>Mapa</th><th>Quedas</th><th>Abates/Q</th><th>Dano/Q</th><th>Assist./Q</th></tr></thead><tbody>'+[...x.maps].map(([map,v])=>'<tr><th>'+safe(map)+'</th><td>'+v.matches+'</td><td>'+avg(v.kills)+'</td><td>'+avg(v.damage)+'</td><td>'+avg(v.assists)+'</td></tr>').join('')+'</tbody></table></div><h3>Irmãos de squad</h3><ul class="pi-peers">'+peers.map(([key,count])=>{
  const person=data.players[key],general=source===sources[1]?manifest.find(([,value])=>value===key)?.[0]:null;
  const href=source===sources[0]?person.href:general?'/jogador/'+encodeURIComponent(general):'/ffws-global-2026/jogador?id='+encodeURIComponent(key);
  return '<li><a href="'+safe(href)+'">'+safe(person.name)+'</a><span>'+count+' quedas juntos</span></li>';
 }).join('')+'</ul>';
}
const cache=new Map();
async function loadSource(source){
 if(!cache.has(source.path))cache.set(source.path,fetch(source.path+'resumo.json').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(e=>{cache.delete(source.path);throw e}));
 return cache.get(source.path);
}
function section(title,body){
 return '<details class="profile-section pi-panel"><summary>'+title+'</summary><div class="pi-body">'+body+'</div></details>';
}
const options=labels=>labels.map((l,i)=>'<option value="'+i+'">'+safe(l)+'</option>').join('');
function analysisPanel(parent,p){
 const available=sources.filter((s,i)=>i?s.id(p):p.s2||p.availableSeasons?.includes('s2'));
 if(!available.length)return;
 parent.insertAdjacentHTML('beforeend',section('Análise por queda','<label>Competição <select>'+options(available.map(s=>s.label))+'</select></label><div data-analysis aria-live="polite"></div>'));
 const panel=parent.lastElementChild,select=panel.querySelector('select'),out=panel.querySelector('[data-analysis]');
 let token=0;
 async function render(){
  const sequence=++token,source=available[select.selectedIndex];
  out.textContent='Carregando quedas…';
  try{const data=await loadSource(source);if(sequence===token)out.innerHTML=drawAnalysis(data,source,source.id(p));}
  catch{if(sequence===token)out.textContent='Não foi possível carregar as quedas. Feche e abra para tentar novamente.';}
 }
 select.onchange=render;panel.ontoggle=()=>{if(panel.open)render()};
}
function yearRows(p){return window.CFF_PLAYER_YEAR_HISTORY.collect(p)}
async function enrich(p){
 const bridge=window.CFF_COPA_2026_BRIDGE;
 if(bridge?.eligible(p)&&!p.copa2026){const data=await bridge.load(p);if(data?.generalId===p.id&&!data.failed)p.copa2026=data;}
}
function comparison(parent,p){
 const rows=()=>yearRows(p).map(row=>{
  const extra=(p.editions||[]).find(e=>e.edition===row.name)||(row.name==='Copa FF 2026'?p.copa2026?.stats?.geral:null);
  return {...extra,...row};
 });
 const all=rows();if(all.length<2)return;
 const items=options(all.map(r=>r.name));
 parent.insertAdjacentHTML('beforeend',section('Comparar edições','<div class="pi-controls"><label>Primeira edição<select>'+items+'</select></label><label>Segunda edição<select>'+items+'</select></label></div><div class="pi-scroll"></div>'));
 const panel=parent.lastElementChild,[a,b]=panel.querySelectorAll('select');b.selectedIndex=1;
 function render(){
  const entries=rows(),pair=[entries[a.selectedIndex],entries[b.selectedIndex]];
  const metrics=[['Quedas',r=>r.matches],['Abates por queda',r=>r.matches&&r.kills!=null?r.kills/r.matches:null],['Dano por queda',r=>r.matches&&r.damage!=null?r.damage/r.matches:null],['Assistências por queda',r=>r.matches&&r.assists!=null?r.assists/r.matches:null]];
  panel.querySelector('.pi-scroll').innerHTML='<table><thead><tr><th>Métrica</th>'+pair.map(r=>'<th>'+safe(r.name)+'</th>').join('')+'</tr></thead><tbody>'+metrics.map(([label,fn])=>'<tr><th>'+label+'</th>'+pair.map(r=>'<td>'+number(fn(r),2)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 }
 a.onchange=b.onchange=render;panel.ontoggle=async()=>{if(panel.open){render();await enrich(p);render();}};
}
function teamColor(name){
 const colors={FLUXO:'#e95438',LOUD:'#6cb538',LOS:'#eb731e',INTZ:'#a8b5c3',CIVIS:'#d99439',LOOPS:'#aa64dc',ALPHA7:'#b42333'};
 return colors[Object.keys(colors).find(key=>name?.toUpperCase().includes(key))]||'#208aaa';
}
function cover(parent,p){
 const hero=parent.querySelector('.profile-hero'),photo=hero?.querySelector('.profile-photo');
 if(!hero)return;
 hero.style.setProperty('--club',teamColor(p.currentTeam||p.lastTeam));
 const logo=hero.querySelector('.profile-team-logo');
 if(logo){const mark=document.createElement('img');mark.className='pi-watermark';mark.alt='';mark.src=logo.src;hero.prepend(mark);}
 if(photo&&p.global2026?.photoLarge)photo.src='/'+p.global2026.photoLarge;
 if(p.global2026?.result?.champion)hero.querySelector('.profile-badges')?.insertAdjacentHTML('afterbegin','<a class="profile-badge pi-champion" href="/ffws-global-2026/inicio"><img alt="" src="/ffws-global-2026/Free_Fire_World_Series_2021_icon_allmode.png">Campeão mundial 2026</a>');
}
let active,latestTitles=[],career;
const teamKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const aliases=new Map(['MINERS','MINERSGG','NETSHOESMINERS'].map(key=>[key,'MINERS']));
const clubKey=name=>aliases.get(teamKey(name))||teamKey(name);
const placements=new Map(),placementLabels=new Map(),timelineLogos=new Map();
function registerTimelineResults(wb,copa,qual,rep,final,laff){
 const add=(edition,rows,label=' lugar',overwrite=true)=>{const positions=placements.get(edition)||new Map(),labels=placementLabels.get(edition)||new Map();for(const r of rows||[]){const team=r.team||r.equipe||r.name,rank=Number(r.position??r.rank);if(!team||!Number.isInteger(rank)||rank<1)continue;const k=clubKey(team);if(!overwrite&&positions.has(k))continue;positions.set(k,rank);labels.set(k,label)}placements.set(edition,positions);placementLabels.set(edition,labels)};
 if(wb?.final?.finished){const finalists=wb.final.rows||[],names=new Set(finalists.map(r=>clubKey(r.team)));add('WB 2026 S1',finalists);add('WB 2026 S1',(wb.classificatoria?.rows||[]).filter(r=>!names.has(clubKey(r.team))&&r.position>finalists.length),' lugar (classificatória)')}
 add('Copa FF 2026',copa?.copa?.standings);
 const q=qual?.laffStandings||qual?.rows||[],r=Array.isArray(rep)?rep:[],f=Array.isArray(final)?final:[];if(f.length===12){const names=new Set(f.map(x=>clubKey(x.team||x.equipe)));add('LAFF 2026 S1',f);add('LAFF 2026 S1',r.filter(x=>!names.has(clubKey(x.team||x.equipe))).map(x=>({...x,rank:x.rank+6})),' lugar (repescagem)');add('LAFF 2026 S1',q.filter(x=>x.rank>18),' lugar (classificatória)',false)}else{add('LAFF 2026 S1',q,' na classificatória',false)}
 if(laff?.teams?.length){add('LAFF 2026 S2',laff.teams.filter(t=>t.matches>0).map(t=>({...t,position:laff.teams.indexOf(t)+1})),laff.qualifierFinished?' lugar (classificatória)':' na classificação atual');for(const t of laff.teams)if(t.logo)timelineLogos.set(clubKey(t.name),t.logo)}
}

let seasonPlayers={},timelineLoad;
async function loadTimeline(){
 if(timelineLoad)return timelineLoad;
 async function json(path){const r=await fetch('/'+path);if(!r.ok)throw Error();return r.json();}
 timelineLoad=Promise.allSettled(['team-aliases.json','ranking-data/hall-edition-placements.json','ffws-br-2026-s2/career-summary.json','ffws-br-2026-s2/hall-player-stats.json','ffws-br-2026-s1/stages.json','ranking-data/brasil-2026-source.json','dados%20laff/classificacao.json','dados%20laff/repescagem.json','dados%20laff/final.json','laff-2026-s2/data.json'].map(json)).then(results=>{
  const [teams,hall,s2,stats,wb,copa,qual,rep,final,laff]=results.map(r=>r.value);
  for(const [canonical,list] of Object.entries(teams||{})){
   for(const name of [canonical,...list])aliases.set(teamKey(name),clubKey(canonical));
  }
  for(const [edition,table] of Object.entries(hall?.positions||{})){
   const positions=new Map();
   for(const [team,rank] of Object.entries(table))positions.set(clubKey(team),rank);
   placements.set(edition,positions);
  }
  if(s2?.finished){
   const positions=new Map();
   for(const row of [...s2.classificatoria.rows.filter(r=>r.position>12),...s2.final.rows])positions.set(clubKey(row.team),row.position);
   placements.set('WB 2026 S2',positions);
  }
  registerTimelineResults(wb,copa,qual,rep,final,laff);
  seasonPlayers=stats?.players||{};
  if(results.some(r=>r.status==='rejected'))timelineLoad=null;
  updateTimeline();
 });
 return timelineLoad;
}
function leagueOrder(name){
 const lbff=name?.match(/^LBFF\s*(\d+)/i);
 if(lbff)return ({1:2020.08,2:2020.32,3:2020.76,4:2021.20,5:2021.55,6:2021.77,7:2022.28,8:2022.77,9:2023.60})[Number(lbff[1])]||0;
 const historical={'FFWS 2019':2019.87,'FFWS 2021 Singapura':2021.41,'FFWS 2022 Sentosa':2022.39,'Copa FF 2022':2022.50,'FFWS 2022 Bangkok':2022.90,'FFWS 2023':2023.90,'FFWS Global Finals 2024':2024.90,'FFWS Global Finals 2025':2025.87,'FFWS Global Finals 2026':2026.90};if(historical[name])return historical[name];
 const wb=name?.match(/^WB\s*(20\d\d).*?[FS]\s*(\d+)/i);
 if(wb)return Number(wb[1])+Number(wb[2])/10;const laff=name?.match(/^LAFF\s*(20\d\d).*?S\s*(\d+)/i);if(laff)return Number(laff[1])+Number(laff[2])/10+.05;const y=name?.match(/20\d\d/);return y?Number(y[0])+.12:0;
}
function timelinePlacement(row){
 const pos=placements.get(row.name)?.get(clubKey(row.team));
 if(pos)return {position:pos,label:placementLabels.get(row.name)?.get(clubKey(row.team))||(row.name==='WB 2024 F1'?' na classificatória':row.name==='WB 2024 F2'?' na final':' lugar')};
 const archived=String(row.result||'').match(/^(\d+)º lugar da equipe$/);
 if(archived&&Number(archived[1])>0)return {position:Number(archived[1]),label:' lugar'};
 return {position:null,label:''};
}
function timelineTable(rows,team){
 if(!rows.length)return '';
 const metric=v=>Number.isFinite(v)&&v>=0?v:null;
 const format=v=>v==null?'—':number(v);
 const headers=['Edição','Abates','Quedas','Média','Colocação'];
 return '<table class="pi-timeline-table" aria-label="Edições por '+safe(team)+'"><colgroup><col class="pi-tl-edition"><col><col><col><col class="pi-tl-placement"></colgroup><thead><tr>'+headers.map(label=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>{
  const kills=metric(row.kills),matches=metric(row.matches),average=kills!==null&&matches>0?(kills/matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
  const {position,label}=timelinePlacement(row);
  const placement=position?'<strong>'+position+'º</strong>'+safe(label):'—';
  const cell=(label,value,unknown=false)=>'<td data-label="'+label+'"'+(unknown?' class="pi-tl-unknown"':'')+'><span>'+value+'</span></td>';
  return '<tr><th scope="row">'+safe(row.name)+'</th>'+cell('Abates',format(kills),kills===null)+cell('Quedas',format(matches),matches===null)+cell('Média',average,average==='—')+cell('Colocação',placement,!position)+'</tr>';
 }).join('')+'</tbody></table>';
}
function updateTimeline(){
 if(!active)return;
 const {p,parent,teamHref}=active,box=parent.querySelector('[data-pi-time]');
 if(!box)return;
 const rows=yearRows(p).filter(r=>leagueOrder(r.name)&&r.team);
 const current=seasonPlayers[p.id]||seasonPlayers[teamKey(p.name).toLowerCase()];
 if(current?.matches>0){
  const row={...current,name:'WB 2026 S2',year:2026};
  const index=rows.findIndex(r=>r.name===row.name);
  if(index<0)rows.push(row);else rows[index]=row;
 }
 rows.sort((a,b)=>leagueOrder(a.name)-leagueOrder(b.name));
 const history=career?.tenures?.length?career.tenures.filter(t=>!t.deleted).map(t=>({
  team:t.teamName,linkName:t.teamPageName,logo:t.logo,start:t.start?.date,end:t.end?.date,edition:t.start?.edition,last:t.end?.edition,competitions:t.competitions
 })):(p.teamHistory||[]).map(t=>({team:t.team,start:t.startDate,end:t.endDate,edition:t.edition,logo:t.logo,legacy:true}));
 const stops=history.filter(t=>t.team).map(t=>({...t,rows:[]}));
 let previous;
 for(const row of rows){
  const key=clubKey(row.team);
  const candidates=stops.filter(t=>!t.inferred&&clubKey(t.team)===key&&
   (!t.start||Number(t.start.slice(0,4))<=row.year)&&(!t.end||Number(t.end.slice(0,4))>=row.year)&&
   (t.legacy||!leagueOrder(t.edition)||leagueOrder(row.name)>=leagueOrder(t.edition))&&(!leagueOrder(t.last)||leagueOrder(row.name)<=leagueOrder(t.last)));
  let stop=candidates.find(t=>t.competitions?.some(c=>c.name===row.name)||t.edition===row.name||t.last===row.name);
  if(!stop&&candidates.length===1&&(!candidates[0].rows.length||candidates[0]===previous))stop=candidates[0];
  if(!stop&&previous?.inferred&&clubKey(previous.team)===key)stop=previous;
  if(!stop){stop={team:row.team,rows:[],inferred:true};stops.push(stop);}
  stop.rows.push(row);previous=stop;
 }
 const date=v=>v?.split('-').reverse().join('/');
 const sortKey=t=>{
  if(t.start)return t.start;
  const edition=t.rows[0]?.name||t.edition||'';
  const year=t.rows[0]?.year||edition.match(/20\d\d/)?.[0]||yearRows(p).find(r=>r.name===edition)?.year;
  const order=leagueOrder(edition);if(year&&order){const month=Math.floor((order-Math.floor(order))*12)+1;return String(year)+'-'+String(Math.min(12,month)).padStart(2,'0')}return year?String(year)+'-01':t.end||'';
 };
 const html=stops.sort((a,b)=>sortKey(b).localeCompare(sortKey(a))).map(t=>{
  const first=t.rows[0]?.name, last=t.rows.at(-1)?.name;
  const period=t.start?(t.end?date(t.start)+' — '+date(t.end):'Entrada em '+date(t.start)):
   [first||t.edition,last&&last!==first?last:null].filter(Boolean).join(' — ')|| (t.end?'Até '+date(t.end):'Período sem registro');
  const knownLogo=timelineLogos.get(clubKey(t.team))||t.logo||(clubKey(p.laffRegistration?.team)===clubKey(t.team)?p.laffRegistration?.logo:undefined);const resolvedLogo=window.cffResolveTeamLogo?.(t.team,knownLogo);const logo=resolvedLogo&&!/\/(?:escudo|silhueta)\.webp$|^(?:escudo|silhueta)\.webp$/i.test(resolvedLogo)?resolvedLogo:knownLogo||'/escudo.webp';
  const lines=timelineTable(t.rows,t.team);
  return '<li class="pi-stop"><div class="pi-stop-head"><img alt="" loading="lazy" data-team-logo="'+safe(t.team)+'" src="'+safe(logo)+'"><div><small>'+safe(period)+'</small><a href="'+safe(teamHref(t.linkName||t.team))+'">'+safe(t.team)+'</a></div></div>'+lines+'</li>';
 }).join('');
 const titles=latestTitles.map(t=>{
  const slug=(t.source||'').match(/^([\w-]+)\.json$/)?.[1],href=t.event==='FFWS Global Finals 2026'?'/ffws-global-2026/inicio':t.event==='WB 2026 S2'?'/ffws-br-s2/final':slug?'/index.html?torneio='+encodeURIComponent(slug)+'#outros-torneios':'';
  const label=safe([t.type,t.event,t.team].filter(Boolean).join(' · '));
  return '<li>'+(href?'<a href="'+safe(href)+'">'+label+'</a>':label)+(t.date?' · '+safe(date(t.date)):'')+'</li>';
 }).join('');
 const content=html+(titles?'<li class="pi-stop"><strong>Conquistas</strong><ul class="pi-honours">'+titles+'</ul></li>':'');
 if(box.dataset.last!==content){box.dataset.last=content;box.innerHTML=content;}
 box.closest('details').hidden=!content;
}
const CARD_METRICS=[
 ['kills','Abates'],['matches','Quedas'],['avg','Abates / queda'],['individual','Títulos individuais'],['selections','Seleções LBFF / WB'],['collective','Títulos coletivos'],['worlds','Mundiais disputados'],['worldWins','Mundiais conquistados'],['elite','Competições de elite'],['eliteWins','Títulos de elite'],['mvp','Prêmios MVP'],['damage','Dano'],['assists','Assistências'],['teams','Equipes registradas'],['custom','Destaque personalizado']
];
const eventKey=name=>String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^ffwsbr(?:asil)?/,'wb').replace(/^copafreefire/,'copaff').replace(/^wb2024[fs][12]$/,'wb2024').replace(/^globalseries2026$/,'ffwsglobalfinals2026');
const isWorld=name=>/^(?:mundial|ffwsglobal(?:finals|series)|freefireworldseries|ffws20\d{2}(?:singapur[ae]|sentosa|bangkok)?$)/.test(eventKey(name))&&!/^ffwsbr/.test(eventKey(name));
const isElite=name=>/^(?:lbff\d+|wb20\d{2}(?:[fs][12])?|copaff20\d{2}.*)$/.test(eventKey(name));
function confirmedCardTeam(p,person){
 if(person){if(person.availability==='free_agent'||person.availability==='retired'||person.playerRetired)return '';return person.current?.find(t=>t.role==='player'||!t.role)?.teamName||'';}
 const roster=p.currentRoster||{};if(roster.left||/saiu/i.test(roster.rosterStatus||''))return '';
 return p.laffRegistration?.team||(p.profileType==='full'&&roster.team?roster.team:'')||'';
}
function cardPeriods(p){
 const rows=yearRows(p),years=[...new Set(rows.map(r=>r.year).filter(Boolean))].sort((a,b)=>b-a);
 const aggregate=(label,selected)=>{const sum=k=>selected.some(r=>r[k]!=null)?selected.reduce((n,r)=>n+(r[k]??0),0):null;const pairs=selected.filter(r=>Number.isFinite(r.kills)&&r.matches>0);return {label,rows:selected,kills:sum('kills'),matches:sum('matches'),damage:sum('damage'),assists:sum('assists'),avg:pairs.length?pairs.reduce((n,r)=>n+r.kills,0)/pairs.reduce((n,r)=>n+r.matches,0):null,partial:selected.some(r=>r.kills==null||r.matches==null)}};
 return [rows.length?aggregate('Carreira',rows):{label:'Carreira',rows:[],...p.allTime},...years.map(y=>aggregate('Temporada '+y,rows.filter(r=>r.year===y))),...rows.map(r=>({...aggregate(r.name,[r]),team:r.team}))];
}
function cardValues(period,titles){
 const rows=period.rows||[],keys=new Set(rows.map(r=>eventKey(r.name))),year=period.label.match(/^Temporada (\d{4})$/)?.[1],scoped=period.label==='Carreira'?titles:titles.filter(t=>keys.has(eventKey(t.event))||year&&String(t.date||t.event).includes(year));
 const individual=scoped.filter(t=>t.kind==='Individual'&&!/coach|técnico/i.test(t.type||'')),collective=scoped.filter(t=>t.kind==='Coletivo'&&!/coach|técnico/i.test(t.type||''));
 const count=(r,pred)=>new Set(r.filter(pred).map(x=>eventKey(x.name||x.event))).size;
 const selections=individual.filter(t=>/sele[cç][aã]o.*(?:lbff|wb)|time das estrelas/i.test(t.type||''));
 const fmt=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
 return {kills:fmt(period.kills),matches:fmt(period.matches),avg:fmt(period.avg??(period.matches>0&&Number.isFinite(period.kills)?period.kills/period.matches:null),2),individual:fmt(individual.length),selections:fmt(count(selections,()=>true)),collective:fmt(count(collective,()=>true)),worlds:fmt(count(rows,r=>isWorld(r.name))),worldWins:fmt(count(collective,r=>isWorld(r.event))),elite:fmt(count(rows,r=>isElite(r.name))),eliteWins:fmt(count(collective,r=>isElite(r.event))),mvp:fmt(individual.filter(t=>/\bMVP\b/i.test(t.type||'')).length),damage:fmt(period.damage),assists:fmt(period.assists),teams:fmt(new Set(rows.map(r=>clubKey(r.team)).filter(Boolean)).size),custom:'—'};
}
async function cardImage(src){
 if(!src)return null;
 const image=new Image();image.crossOrigin='anonymous';image.src=src;
 try{await image.decode();return image}catch{return null}
}
async function createCard(p,period,story,parent,config){
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=story?1920:1350;
 const h=canvas.height,ctx=canvas.getContext('2d'),metrics=config.metrics;
 const cols=metrics.length===1?1:metrics.length===2||metrics.length===4?2:3,rows=Math.max(1,Math.ceil(metrics.length/cols));
 const panelH=Math.max(story?530:420,170+rows*(story?170:136)+(story?90:60));
 const paper='#f2f0e7',ink='#10161c',panelY=Math.max(story?620:420,h-panelH);
 const top=story?144:66, footer=story?h-144:h-50;
 await document.fonts.load('80px ProfileDisplay').catch(()=>{});
 function type(value,x,y,size,color,width,display=false){
  const label=String(value);
  const face=display?'ProfileDisplay, Impact, sans-serif':'Arial, sans-serif';
  ctx.font=(display?'':'bold ')+size+'px '+face;
  const measured=ctx.measureText(label).width;
  if(measured>width)ctx.font=(display?'':'bold ')+Math.floor(size*width/measured)+'px '+face;
  ctx.fillStyle=color;ctx.fillText(label,x,y);
 }
 function rect(x,y,w,height,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,height);}
 const name=String(config.name||p.name||p.id).toUpperCase();
 const team=config.team||'';
 const accent=config.color||teamColor(team);
 rect(0,0,1080,h,ink);
 ctx.save();ctx.beginPath();ctx.rect(0,0,1080,panelY);ctx.clip();
 const glow=ctx.createLinearGradient(0,panelY,1080,0);
 glow.addColorStop(0,ink);glow.addColorStop(1,accent);
 rect(0,0,1080,panelY,glow);
 ctx.save();ctx.transform(1,0,-.24,1,0,0);
 rect(950,0,120,panelY,'rgba(255,255,255,.10)');
 rect(1082,0,8,panelY,'rgba(255,255,255,.22)');ctx.restore();
 type(name,52,panelY*.55,380,'rgba(255,255,255,.12)',976,true);
 const source=config.photo||parent.querySelector('.profile-photo')?.src;
 const photo=await cardImage(source);if(source&&!photo)throw Error('A foto não permite exportação. Envie um arquivo no editor do card ou use uma foto hospedada no Cloudinary.');
 if(photo){
  try{
   await photo.decode();
   const height=Math.max(120,panelY-top+55);
   const scale=Math.min(1000/photo.naturalWidth,height/photo.naturalHeight);
   const w=photo.naturalWidth*scale,ph=photo.naturalHeight*scale;
   ctx.drawImage(photo,(1080-w)/2,panelY-ph,w,ph);
  }catch{}
 }
 const shade=ctx.createLinearGradient(0,panelY*.52,0,panelY);
 shade.addColorStop(0,'transparent');shade.addColorStop(1,'#0a1017');
 rect(0,panelY*.52,1080,panelY*.48,shade);
 ctx.restore();
 rect(60,top-25,9,29,paper);
 type('CENTRAL FREE FIRE',84,top,30,paper,520);
 if(team)type(String(team).toUpperCase(),60,panelY-170,36,paper,960);
 type(name,54,panelY-28,157,'white',972,true);
 rect(0,panelY,1080,h-panelY,paper);
 rect(60,panelY,126,9,accent);
 const section=panelY+67;
 type(String(config.heading||period.label).toUpperCase(),60,section,42,ink,960,true);
 const available=Math.max(100,footer-48-(section+25)),rowH=available/rows,colW=960/cols;
 metrics.forEach(([label,value],i)=>{
  const col=i%cols,row=Math.floor(i/cols),x=60+colW*col,y=section+25+rowH*row;
  const size=Math.min(92,rowH*.62);
  type(value,x+4,y+size,size,ink,colW-24,true);
  type(label.toUpperCase(),x+4,y+size+Math.min(31,rowH*.24),Math.min(25,rowH*.21),'#37414a',colW-24);
 });
 rect(60,footer-35,960,1,'#b4b7b1');
 type(period.partial?'Dados disponíveis no acervo · centralfreefire.com.br':'centralfreefire.com.br',60,footer,22,'#37414a',960);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error();
 return {blob,filename:p.id+'-'+period.label.replace(/[^a-z0-9]+/gi,'-')+'-'+(story?'story':'feed')+'.png'};
}
// Coalesce quick edits and discard stale asynchronous renders.
function cardPreviewQueue(render,{delay=160,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let timer=null,version=0;
 function cancel(){version++;if(timer!==null){clearTimer(timer);timer=null;}return version;}
 function schedule(immediate=false){const token=cancel();if(immediate)render(token);else timer=setTimer(()=>{timer=null;if(token===version)render(token)},delay);return token;}
 return {schedule,cancel,current:token=>token===version};
}
function share(parent,p){
 const fields=CARD_METRICS.map(([id,label],i)=>'<div class="pi-card-metric" data-card-metric="'+id+'"><input type="checkbox" aria-label="Exibir '+safe(label)+'" '+(i<3?'checked':'')+'><input data-card-label aria-label="Rótulo de '+safe(label)+'" maxlength="45" value="'+safe(label)+'"><input data-card-value aria-label="Valor de '+safe(label)+'" maxlength="24" placeholder="Auto"><button type="button" data-card-up aria-label="Subir '+safe(label)+'">↑</button><button type="button" data-card-down aria-label="Descer '+safe(label)+'">↓</button></div>').join('');
 parent.insertAdjacentHTML('beforeend',section('Card do jogador','<div class="pi-controls pi-card-editor"><label>Período<select data-card-period>'+options(cardPeriods(p).map(r=>r.label))+'</select></label><label>Formato<select data-card-format><option>Feed · 4:5</option><option>Story · 9:16</option></select></label><label>Nome no card<input data-card-name maxlength="60" value="'+safe(p.name)+'"></label><label>Título da seção<input data-card-heading maxlength="50" placeholder="Automático"></label><label>Equipe<select data-card-team><option value="auto">Equipe atual (se confirmada)</option><option value="none">Sem equipe</option><option value="period">Equipe da edição</option><option value="custom">Personalizar</option></select></label><label data-card-team-custom hidden>Nome da equipe<input data-card-team-name maxlength="65"></label><small data-card-team-status></small><label>Cor de destaque<select data-card-color-mode><option value="auto">Automática</option><option value="custom">Personalizar</option></select></label><input type="color" data-card-color value="#208aaa" aria-label="Cor de destaque" hidden><label>Foto só para este card (opcional)<input type="file" data-card-photo accept="image/png,image/jpeg,image/webp,image/avif"></label><button type="button" data-card-photo-reset>Usar foto do perfil</button><details class="pi-card-metrics" open><summary>Informações do card</summary><p>Marque o que deseja exibir. Altere os rótulos e valores ou deixe o valor vazio para usar o registro do site. Conquistas e participações refletem o acervo disponível.</p><div class="pi-card-metric-head"><span></span><span>Rótulo</span><span>Valor</span><span colspan="2">Ordem</span></div><div data-card-metrics>'+fields+'</div><button type="button" data-card-reset>Restaurar padrão</button></details><button type="button" data-card-preview>Ver prévia</button><button type="button" data-card-download disabled>Baixar PNG</button><button type="button" data-card-share hidden>Compartilhar</button></div><div class="pi-card-preview" hidden><img alt="Prévia do card do jogador"></div><p class="pi-card-status" role="status"></p>'));
 const panel=parent.lastElementChild,$=s=>panel.querySelector(s),period=$('[data-card-period]'),format=$('[data-card-format]'),preview=$('[data-card-preview]'),download=$('[data-card-download]'),shareButton=$('[data-card-share]'),box=$('.pi-card-preview'),image=box.querySelector('img'),status=$('[role=status]'),list=$('[data-card-metrics]'),teamMode=$('[data-card-team]');
 let result=null,url=null,photoURL=null;
 const selected=()=>cardPeriods(p)[Number(period.value)]||cardPeriods(p)[0];
 function team(){return teamMode.value==='none'?'':teamMode.value==='custom'?$('[data-card-team-name]').value.trim():teamMode.value==='period'?selected().team||'':confirmedCardTeam(p,career);}
 function refresh(){const values=cardValues(selected(),latestTitles);for(const row of list.children)row.querySelector('[data-card-value]').placeholder=values[row.dataset.cardMetric]??'—';$('[data-card-team-custom]').hidden=teamMode.value!=='custom';$('[data-card-color]').hidden=$('[data-card-color-mode]').value!=='custom';$('[data-card-team-status]').textContent=team()?'Equipe no card: '+team():'O card ficará sem nome de equipe.';}
 const queue=cardPreviewQueue(render);
 function pending(){result=null;download.disabled=true;shareButton.disabled=true;status.textContent=url?'Atualizando prévia…':'Gerando prévia…';box.setAttribute('aria-busy','true');}
 function schedule(immediate=false){refresh();pending();queue.schedule(immediate);}
 async function render(token){
  if(!queue.current(token)||!panel.open)return;
  pending();
  try{
   await enrich(p);await window.CFF_LOAD_PLAYER_TITLES?.();if(!queue.current(token))return;refresh();
   const choice=selected(),values=cardValues(choice,latestTitles),metrics=[...list.children].filter(row=>row.querySelector('input[type=checkbox]').checked).map(row=>[row.querySelector('[data-card-label]').value.trim()||CARD_METRICS.find(x=>x[0]===row.dataset.cardMetric)[1],row.querySelector('[data-card-value]').value.trim()||values[row.dataset.cardMetric]||'—']);
   const next=await createCard(p,choice,format.selectedIndex===1,parent,{name:$('[data-card-name]').value,heading:$('[data-card-heading]').value,team:team(),color:$('[data-card-color-mode]').value==='custom'?$('[data-card-color]').value:null,photo:photoURL,metrics});
   if(!queue.current(token))return;
   const nextURL=URL.createObjectURL(next.blob);
   try{
    // Decode first, keeping the previous card visible until the new one is ready.
    const decoded=new Image();decoded.src=nextURL;await decoded.decode();
    if(!queue.current(token)){URL.revokeObjectURL(nextURL);return;}
   }catch(error){URL.revokeObjectURL(nextURL);throw error;}
   const previousURL=url;url=nextURL;image.src=url;box.hidden=false;result=next;
   if(previousURL)URL.revokeObjectURL(previousURL);
   download.disabled=false;shareButton.disabled=false;try{shareButton.hidden=!navigator.canShare?.({files:[new File([next.blob],next.filename,{type:'image/png'})]});}catch{}status.textContent='Prévia pronta.';
  }catch(e){if(queue.current(token))status.textContent='Não foi possível atualizar a prévia. '+(e.message||'Tente novamente.')+(url?' A imagem anterior foi mantida.':'');}finally{if(queue.current(token))box.setAttribute('aria-busy','false');}
 }
 function dirty(){if(panel.open)schedule();else refresh();}
 panel.addEventListener('input',e=>{if(e.target.matches('input:not([type=file]):not([type=checkbox])'))dirty()});
 panel.addEventListener('change',e=>{if(e.target.matches('select,input[type=checkbox]'))dirty()});
 list.addEventListener('click',e=>{const row=e.target.closest('[data-card-metric]');if(!row)return;if(e.target.matches('[data-card-up]')&&row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);else if(e.target.matches('[data-card-down]')&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);else return;dirty()});
 $('[data-card-photo]').onchange=e=>{if(photoURL)URL.revokeObjectURL(photoURL);photoURL=e.target.files[0]?URL.createObjectURL(e.target.files[0]):null;dirty()};
 $('[data-card-photo-reset]').onclick=()=>{if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;$('[data-card-photo]').value='';dirty()};
 $('[data-card-reset]').onclick=()=>{list.innerHTML=fields;teamMode.value='auto';$('[data-card-name]').value=p.name;$('[data-card-heading]').value='';$('[data-card-team-name]').value='';$('[data-card-color-mode]').value='auto';dirty()};
 preview.onclick=()=>schedule(true);
 download.onclick=()=>{if(!result||!url)return;const a=document.createElement('a');a.href=url;a.download=result.filename;a.click()};
 shareButton.onclick=async()=>{if(!result)return;try{await navigator.share({files:[new File([result.blob],result.filename,{type:'image/png'})],title:p.name+' · Central Free Fire'});}catch(e){if(e.name!=='AbortError')status.textContent='Não foi possível compartilhar. Use Baixar PNG.';}};
 panel.addEventListener('toggle',e=>{if(e.target!==panel)return;if(panel.open)schedule(true);else{queue.cancel();box.setAttribute('aria-busy','false')}});
 if(active)active.refreshCard=()=>{if(panel.open)schedule();else refresh()};
 refresh();
 const shortcut=document.createElement('button');shortcut.type='button';shortcut.className='pi-card-shortcut';shortcut.textContent='Ver card do jogador';shortcut.onclick=()=>{panel.open=true;panel.scrollIntoView({behavior:'smooth',block:'start'});preview.focus({preventScroll:true})};parent.querySelector('.profile-identity')?.append(shortcut);
}

function profileNavigation(parent){
 const hero=parent.querySelector('.profile-hero');if(!hero)return;
 const candidates=[
 ['Desempenho','.player-performance-section','player-performance'],
 ['Carreira','.historical-grid','player-career'],
 ['Histórico por ano','[data-player-year-history]','player-annual'],
 ['Equipes','#profile-team-history','player-teams'],
 ['Títulos','#profile-trophies-section','profile-trophies-section'],
 ['Linha do tempo','[data-pi-time]','player-timeline'],
 ['Card','[data-card-preview]','player-card']
 ];
 const nav=document.createElement('nav');nav.className='pi-profile-nav';nav.setAttribute('aria-label','Seções do jogador');
 for(const [label,selector,id] of candidates){
  const node=parent.querySelector(selector),section=node?.closest('.profile-section');if(!section)continue;
  if(!section.id)section.id=id;
  const a=document.createElement('a');a.href=location.pathname+location.search+'#'+section.id;a.textContent=label;if(section.hidden&&label==='Títulos')a.dataset.piTitlesLink='1';a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(section.hidden)return;if(section.tagName==='DETAILS')section.open=true;section.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});history.replaceState(history.state,'',location.pathname+location.search+'#'+section.id);nav.querySelectorAll('a').forEach(link=>link.removeAttribute('aria-current'));a.setAttribute('aria-current','location')});nav.append(a);
 }
 hero.after(nav);
 const target=Array.from(parent.querySelectorAll('.profile-section[id]')).find(s=>'#'+s.id===location.hash);
 if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start'});}
}
function mount(parent,p,teamHref){
 cover(parent,p);const rxIdentity=parent.querySelector('.profile-identity');if(rxIdentity&&p.id){const a=document.createElement('a');a.href='/raio-x-jogador/?jogador='+encodeURIComponent(p.id);a.className='pi-card-shortcut';a.textContent='Raio-X do jogador';rxIdentity.append(a)}career=null;latestTitles=[];active={parent,p,teamHref};
 parent.insertAdjacentHTML('beforeend',section('Linha do tempo','<ol class="pi-time" data-pi-time></ol>'));
 const timeline=parent.lastElementChild;
 timeline.open=true;
 updateTimeline();
 if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();loadTimeline();}},{rootMargin:'320px'});
  observer.observe(timeline);
 }else loadTimeline();
 timeline.addEventListener('toggle',()=>{if(timeline.open&&timeline.matches(':focus-within'))loadTimeline();});
 analysisPanel(parent,p);comparison(parent,p);share(parent,p);profileNavigation(parent);
}
window.CFF_PROFILE_INSIGHTS={mount,analyze,registerTimelineResults,timelinePlacement,timelineTable,confirmedCardTeam,cardValues,cardPreviewQueue,placementFor:(edition,team)=>({position:placements.get(edition)?.get(clubKey(team)),label:placementLabels.get(edition)?.get(clubKey(team)),logo:timelineLogos.get(clubKey(team))}),setTitles(rows){latestTitles=rows;updateTimeline();active?.refreshCard?.()},setCareer(person){
 if(!active||career===person)return;
 career=person;updateTimeline();active.refreshCard?.();
 const hero=active.parent.querySelector('.profile-hero');let mark=hero?.querySelector('.pi-watermark');
 const team=person.managed?person.current?.[0]:null;
 if(person.managed){
  hero?.style.setProperty('--club',teamColor(team?.teamName));
  if(team&&hero&&!mark){mark=document.createElement('img');mark.className='pi-watermark';mark.alt='';hero.prepend(mark);}
  if(mark){mark.hidden=!team;if(team)mark.src=window.cffResolveTeamLogo?.(team.teamName,team.logo)||team.logo||'/escudo.webp';}
 }else if(hero){hero.style.setProperty('--club',teamColor(active.p.currentTeam||active.p.lastTeam));if(mark){const logo=hero.querySelector('.profile-team-logo');mark.hidden=!logo;if(logo)mark.src=logo.src;}}
}};
})();
