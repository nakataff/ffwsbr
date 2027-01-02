/* Player profile panels. Detailed tournament records are fetched on expansion. */
(()=>{
'use strict';
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(n,places=0)=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:places}):'—';
const sources=[
 {label:'WB 2026 S2',path:'/ffws-br-s2/stats/raio-x/',id:p=>p.id},
 {label:'FFWS Global Finals 2026',path:'/ffws-global-2026/stats/raio-x/',id:p=>p.global2026?.id}
];
function analyze(data,id,only=null){
 const player=data.players[id];
 if(!player)return null;
 const maps=new Map(),peers=new Map(),days=new Map(),bins=[0,0,0,0];
 let matches=0,teamMatches=0,best=null;
 for(const [phase,stage] of Object.entries(data.phases)){
  if(only&&phase!==only)continue;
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
 const split=window.CFF_PLAYER_YEAR_HISTORY?.loadFirstSplit?.(p).catch(()=>{});
 const bridge=window.CFF_COPA_2026_BRIDGE;
 if(bridge?.eligible(p)&&!p.copa2026){const data=await bridge.load(p);if(data?.generalId===p.id&&!data.failed)p.copa2026=data;}
 await split;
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

 if(photo&&p.global2026?.photoLarge)photo.src='/'+p.global2026.photoLarge;
 if(p.global2026?.result?.champion)hero.querySelector('.profile-badges')?.insertAdjacentHTML('afterbegin','<a class="profile-badge pi-champion" href="/ffws-global-2026/inicio"><img alt="" src="/ffws-global-2026/Free_Fire_World_Series_2021_icon_allmode.png">Campeão mundial 2026</a>');
}
let active,latestTitles=[],career,askSwitch=()=>false;
const teamKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const aliases=new Map(['MINERS','MINERSGG','NETSHOESMINERS'].map(key=>[key,'MINERS']));
const clubKey=name=>aliases.get(teamKey(name))||teamKey(name);
const placements=new Map(),placementLabels=new Map(),timelineLogos=new Map(),placementAliases=new Map();
const placementKey=(edition,team)=>placementAliases.get(edition)?.get(teamKey(team))||clubKey(team);
function registerTimelineResults(wb,copa,qual,rep,final,laff){
 const add=(edition,rows,label=' lugar',overwrite=true)=>{const positions=placements.get(edition)||new Map(),labels=placementLabels.get(edition)||new Map();for(const r of rows||[]){const team=r.team||r.equipe||r.name,rank=Number(r.position??r.rank);if(!team||!Number.isInteger(rank)||rank<1)continue;const k=clubKey(team);if(!overwrite&&positions.has(k))continue;positions.set(k,rank);labels.set(k,label)}placements.set(edition,positions);placementLabels.set(edition,labels)};
 if(wb?.final?.finished){const finalists=wb.final.rows||[],names=new Set(finalists.map(r=>clubKey(r.team)));add('WB 2026 S1',finalists);add('WB 2026 S1',(wb.classificatoria?.rows||[]).filter(r=>!names.has(clubKey(r.team))&&r.position>finalists.length),' lugar (classificatória)')}
 add('Copa FF 2026',copa?.copa?.standings);
 const q=qual?.laffStandings||qual?.rows||[],r=Array.isArray(rep)?rep:[],f=Array.isArray(final)?final:[];if(f.length===12){const names=new Set(f.map(x=>clubKey(x.team||x.equipe)));add('LAFF 2026 S1',f);add('LAFF 2026 S1',r.filter(x=>!names.has(clubKey(x.team||x.equipe))).map(x=>({...x,rank:x.rank+6})),' lugar (repescagem)');add('LAFF 2026 S1',q.filter(x=>x.rank>18),' lugar (classificatória)',false)}else{add('LAFF 2026 S1',q,' na classificatória',false)}
 const last=laff?.stages?.final;
 if(last?.complete){
  // Final encerrada: finalistas, depois a repescagem e por fim quem caiu na classificatória.
  const name=id=>laff.teams.find(t=>t.id===id)?.name,finalists=new Set(last.teams.map(t=>t.teamId)),second=laff.stages.repescagem?.teams||[],direct=last.teams.length-last.teams.filter(t=>second.some(x=>x.teamId===t.teamId)).length;
  add('LAFF 2026 S2',last.teams.map(t=>({team:name(t.teamId),position:t.rank})));
  add('LAFF 2026 S2',second.filter(t=>!finalists.has(t.teamId)).map(t=>({team:name(t.teamId),position:direct+t.rank})),' lugar (repescagem)');
  add('LAFF 2026 S2',laff.teams.map((t,i)=>({team:t.name,position:i+1})),' lugar (classificatória)',false);
  for(const t of laff.teams)if(t.logo)timelineLogos.set(clubKey(t.name),t.logo);
 }else if(laff?.teams?.length){add('LAFF 2026 S2',laff.teams.filter(t=>t.matches>0).map(t=>({...t,position:laff.teams.indexOf(t)+1})),laff.qualifierFinished?' lugar (classificatória)':' na classificação atual');for(const t of laff.teams)if(t.logo)timelineLogos.set(clubKey(t.name),t.logo)}
}

let seasonPlayers={},timelineLoad;
async function loadTimeline(){
 if(timelineLoad)return timelineLoad;
 async function json(path){const r=await fetch('/'+path);if(!r.ok)throw Error();return r.json();}
 timelineLoad=Promise.allSettled(['team-aliases.json','ranking-data/hall-edition-placements.json?v=20261214-data-audit-v1','ffws-br-2026-s2/career-summary.json','ffws-br-2026-s2/hall-player-stats.json','ffws-br-2026-s1/stages.json','ranking-data/brasil-2026-source.json','dados%20laff/classificacao.json','dados%20laff/repescagem.json','dados%20laff/final.json','laff-2026-s2/data.json','team-results-2026.json'].map(json)).then(results=>{
  const [teams,hall,s2,stats,wb,copa,qual,rep,final,laff,teamResults]=results.map(r=>r.value);
  for(const [canonical,list] of Object.entries(teams||{})){
   for(const name of [canonical,...list])aliases.set(teamKey(name),clubKey(canonical));
  }
  for(const [edition,table] of Object.entries(hall?.positions||{})){
   const positions=new Map(),labels=new Map(),names=new Map();
   for(const [team,rank] of Object.entries(table)){const key=clubKey(team);positions.set(key,rank);const stage=hall.stageByEdition?.[edition]?.[team];if(stage)labels.set(key,' lugar ('+stage+')');}
   for(const [alias,target] of Object.entries(hall.aliasesByEdition?.[edition]||{}))names.set(teamKey(alias),clubKey(target));
   placements.set(edition,positions);placementLabels.set(edition,labels);placementAliases.set(edition,names);
  }
  if(s2?.finished){
   const positions=new Map();
   for(const row of [...s2.classificatoria.rows.filter(r=>r.position>12),...s2.final.rows])positions.set(clubKey(row.team),row.position);
   placements.set('WB 2026 S2',positions);
  }
  registerTimelineResults(wb,copa,qual,rep,final,laff);
  const ewc=new Map(),ewcLabels=new Map(),ewcNames=new Map();
  for(const t of teamResults?.teams||[]){const last=t.tournaments?.find(x=>x.id==='ewc-2026')?.stages.at(-1);if(!last?.position)continue;const key=clubKey(t.canonical);ewc.set(key,last.position);for(const name of t.aliases||[])ewcNames.set(teamKey(name),key);if(last.id!=='final')ewcLabels.set(key,last.id==='survival'?' lugar (repescagem)':' lugar (fase de grupos)');}
  if(ewc.size){placements.set('EWC 2026',ewc);placementLabels.set('EWC 2026',ewcLabels);placementAliases.set('EWC 2026',ewcNames);}
  seasonPlayers=stats?.players||{};
  if(results.some(r=>r.status==='rejected'))timelineLoad=null;
  updateTimeline();
 });
 return timelineLoad;
}
function leagueOrder(name){
 const lbff=name?.match(/^LBFF\s*(\d+)/i);
 if(lbff)return ({1:2020.08,2:2020.32,3:2020.76,4:2021.20,5:2021.55,6:2021.77,7:2022.28,8:2022.77,9:2023.60})[Number(lbff[1])]||0;
 const historical={'LBFF Série B 2020':2020.80,'Acesso à LBFF 4':2020.85,'LBFF Série B 4':2021.24,'Acesso à LBFF 5':2021.26,'LBFF Série B 5':2021.57,'Acesso à LBFF 6':2021.58,'LBFF Série B 6':2021.81,'Acesso à LBFF 7':2021.85,'LBFF Série B 7':2022.27,'Acesso à LBFF 8':2022.31,'LBFF Série B 8':2022.81,'FFWS 2019':2019.87,'FFWS 2021 Singapura':2021.41,'FFWS 2022 Sentosa':2022.39,'Copa FF 2022':2022.50,'FFWS 2022 Bangkok':2022.90,'FFWS 2023':2023.90,'FFWS Global Finals 2024':2024.90,'FFWS Global Finals 2025':2025.87,'FFWS Global Finals 2026':2026.90};if(historical[name])return historical[name];
 const wb=name?.match(/^WB\s*(20\d\d).*?[FS]\s*(\d+)/i);
 if(wb)return Number(wb[1])+Number(wb[2])/10;const laff=name?.match(/^LAFF\s*(20\d\d).*?S\s*(\d+)/i);if(laff)return Number(laff[1])+Number(laff[2])/10+.05;const y=name?.match(/20\d\d/);return y?Number(y[0])+.12:0;
}
function timelinePlacement(row){
 if(row.teamConflict)return {position:null,label:''};
 const key=placementKey(row.name,row.team),pos=placements.get(row.name)?.get(key);
 if(pos)return {position:pos,label:placementLabels.get(row.name)?.get(key)||(row.name==='WB 2024 F1'?' na classificatória':row.name==='WB 2024 F2'?' na final':' lugar')};
 const archived=String(row.result||'').match(/^(\d+)º lugar da equipe$/);
 if(archived&&Number(archived[1])>0)return {position:Number(archived[1]),label:' lugar'};
 return {position:null,label:''};
}
/* Tabela única da carreira: uma linha por campeonato, do mais novo ao mais antigo. */
const eventName=name=>window.CFF_PERFIL?.eventName(name)||name;
function careerRows(p){
 const rows=yearRows(p),current=seasonPlayers[p.id]||seasonPlayers[teamKey(p.name).toLowerCase()];
 if(current?.matches>0){
  const index=rows.findIndex(r=>r.name==='WB 2026 S2'),row={...rows[index],...current,name:'WB 2026 S2',year:2026};
  if(index<0)rows.push(row);else rows[index]=row;
 }
 return rows;
}
/* Colocação e, quando a equipe não chegou à final, a fase em que parou. */
function careerPlacement(p,row){
 const known=timelinePlacement(row),world=p.global2026?.result;
 if(known.position){const note=known.label.replace(/^ lugar/,'').replace(/[()]/g,'').trim();return {place:known.position+'º',note:note==='na final'?'':note.replace(/^na /,'')};}
 if(/Global Finals 2026/.test(row.name)&&world){const stage={lastChance:'repescagem',classificatoria:'fase 1',segundaFase:'fase 2'}[world.stage];return world.champion?{place:'1º'}:world.position?{place:world.position+'º',note:world.stage==='final'?'':stage||''}:{place:'—',note:world.label};}
 const stopped=String(row.result||'').match(/^Parou na (Fase \d)$/);
 return stopped?{place:'—',note:stopped[1].toLowerCase()}:{place:'—'};
}
/* Amadores entram na mesma tabela; sem campeonato oficial, a lista já abre completa. */
let amateurs=[],amateurScope='';
const SCOPES=[['official','Torneios oficiais'],['amateur','Torneios amadores'],['all','Todos os torneios']];
const careerDate=r=>window.CFF_PERFIL?.sortDate(r.name,'')||String(r.year||''),careerYear=when=>/^\d{4}/.exec(when)?.[0]||'';
let yearFilter='';
/* Só aparecem os filtros que mudam alguma coisa: tipo com amadores, ano com mais de um ano na lista. */
function careerFilter(parent,rows){
 const head=parent.querySelector('#player-career .profile-section-head'),scope=!amateurs.length?'official':amateurScope||(rows.length?'official':'all');if(!head)return {scope,year:''};
 const years=[...new Set([...scope==='amateur'?[]:rows.map(careerDate),...scope==='official'?[]:amateurs.map(r=>r.when)].map(careerYear).filter(Boolean))].sort().reverse(),year=years.includes(yearFilter)?yearFilter:'';
 let box=head.querySelector('.perfil-filtros');if(!box){box=document.createElement('div');box.className='perfil-filtros';head.append(box);}
 const paint=(name,label,options,value,pick)=>{
  let select=box.querySelector('[data-pi-'+name+']');if(options.length<2){select?.remove();return;}
  if(!select){select=document.createElement('select');select.setAttribute('data-pi-'+name,'1');select.className='perfil-filtro';select.setAttribute('aria-label',label);select.onchange=()=>{pick(select.value);updateTimeline();};box[name==='scope'?'prepend':'append'](select);}
  const html=options.map(([id,text])=>'<option value="'+id+'">'+text+'</option>').join('');if(select.dataset.last!==html){select.dataset.last=html;select.innerHTML=html;}select.value=value;
 };
 paint('scope','Quais torneios mostrar',amateurs.length?SCOPES:[],scope,v=>{amateurScope=v;});
 paint('year','Ano dos torneios',years.length>1?[['','Todos os anos'],...years.map(y=>[y,y])]:[],year,v=>{yearFilter=v;});
 return {scope,year};
}
function careerTable(p,rows,teamHref,extra=[],only=''){
 const P=window.CFF_PERFIL;if(!P||!rows.length&&!extra.length)return '';
 const clubs=new Map();const known=v=>Number.isFinite(v)&&v>=0?number(v):'—';let shown=null;
 return '<div class="perfil-tabela-caixa"><table class="perfil-tabela perfil-carreira"><thead><tr><th>Ano</th><th>Campeonato</th><th>Equipe</th><th class="num">Colocação</th><th class="num">Abates</th><th class="num">Quedas</th><th class="num">Média</th><th class="num">Dano</th></tr></thead><tbody>'+
  [...rows.map(r=>({when:careerDate(r),r})),...extra].filter(x=>!only||careerYear(x.when)===only).sort((a,b)=>b.when.localeCompare(a.when)).map(({when,r,html})=>{
   const year=careerYear(when),divider=year===shown?'':'<tr class="perfil-ano"><th colspan="8" scope="rowgroup">'+(year||'Sem data')+'</th></tr>';shown=year;
   if(html)return divider+html;
   // Um só jeito de escrever cada equipe: o da passagem mais recente.
   const key=clubKey(r.team);if(r.team&&!clubs.has(key))clubs.set(key,r.team);r={...r,team:clubs.get(key)||r.team};
   const href=P.eventHref(r.name),name=safe(P.eventName(r.name)),{place,note}=careerPlacement(p,r),average=Number.isFinite(r.kills)&&r.matches>0?(r.kills/r.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
   const logo=window.cffResolveTournamentLogo?.(r.name,'trofeu.webp')||'trofeu.webp',club=r.team&&(window.cffResolveTeamLogo?.(r.team,timelineLogos.get(clubKey(r.team)))||'/escudo.webp');
   return divider+'<tr><td class="perfil-data">'+safe(r.year||'—')+'</td><td><span class="perfil-camp"><img data-tournament-name="'+safe(r.name)+'" src="'+safe(logo)+'" width="28" height="28" alt="" loading="lazy"><span>'+(href?'<a href="'+safe(href)+'">'+name+'</a>':'<strong>'+name+'</strong>')+(r.team?'<small class="perfil-equipe-curta">'+safe(r.team)+'</small>':'')+'</span></span></td><td>'+
    (r.team?'<a class="perfil-equipe" href="'+safe(teamHref(r.team))+'"><img data-team-logo="'+safe(r.team)+'" src="'+safe(club)+'" width="24" height="24" alt="" loading="lazy">'+safe(r.team)+'</a>':'—')+
    '</td><td class="num"><b class="perfil-lugar'+(note?'':P.medal(place))+'">'+safe(place)+'</b>'+(note?'<small class="perfil-fase">'+safe(note)+'</small>':'')+'</td><td class="num">'+known(r.kills)+'</td><td class="num">'+known(r.matches)+'</td><td class="num">'+average+'</td><td class="num">'+known(r.damage)+'</td></tr>';
  }).join('')+'</tbody></table></div>';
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
  return '<tr><th scope="row">'+safe(eventName(row.name))+'</th>'+cell('Abates',format(kills),kills===null)+cell('Quedas',format(matches),matches===null)+cell('Média',average,average==='—')+cell('Colocação',placement,!position)+'</tr>';
 }).join('')+'</tbody></table>';
}
/* Quem também foi comissão tem outra aba para isso; aqui ficam só as passagens de jogador. */
function playerPassages(tenures){
 const rows=tenures.filter(t=>!t.deleted),player=rows.filter(t=>!t.role||t.role==='player');
 return player.length?player:rows;
}
function updateTimeline(){
 if(!active)return;
 const {p,parent,teamHref}=active,box=parent.querySelector('[data-pi-time]'),table=parent.querySelector('[data-pi-career]');
 if(table){const rows=careerRows(p),{scope,year}=careerFilter(parent,rows),html=careerTable(p,scope==='amateur'?[]:rows,teamHref,scope==='official'?[]:amateurs,year);if(table.dataset.last!==html){table.dataset.last=html;table.innerHTML=html;}table.closest('.profile-section').hidden=!html;}
 if(!box)return;
 const rows=yearRows(p).filter(r=>leagueOrder(r.name)&&r.team);
 const current=seasonPlayers[p.id]||seasonPlayers[teamKey(p.name).toLowerCase()];
 if(current?.matches>0){
  const row={...current,name:'WB 2026 S2',year:2026};
  const index=rows.findIndex(r=>r.name===row.name);
  if(index<0)rows.push(row);else rows[index]=row;
 }
 rows.sort((a,b)=>leagueOrder(a.name)-leagueOrder(b.name));
 const history=career?.tenures?.length?playerPassages(career.tenures).map(t=>({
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
  const label=safe([t.type,eventName(t.event),t.team].filter(Boolean).join(' · '));
  return '<li>'+(href?'<a href="'+safe(href)+'">'+label+'</a>':label)+(t.date?' · '+safe(date(t.date)):'')+'</li>';
 }).join('');
 const content=html+(titles?'<li class="pi-stop"><strong>Conquistas</strong><ul class="pi-honours">'+titles+'</ul></li>':'');
 if(box.dataset.last!==content){box.dataset.last=content;box.innerHTML=content;}
 box.hidden=!content;
}
const CARD_METRICS=[
 ['kills','Abates'],['matches','Quedas'],['avg','Abates / queda'],['individual','Títulos individuais'],['selections','Seleções LBFF / WB'],['collective','Títulos coletivos'],['worlds','Mundiais disputados'],['worldWins','Mundiais conquistados'],['editions','Edições disputadas'],['elite','Competições de elite'],['eliteWins','Títulos de elite'],['mvp','Prêmios MVP'],['revelation','Jogador Revelação'],['absurdo','Player Absurdo'],['damage','Dano'],['damageAvg','Dano / queda'],['assists','Assistências'],['assistsAvg','Assistências / queda'],['finalKills','Abates em finais'],['finalMatches','Quedas em finais'],['finalAvg','Abates / queda em finais'],['finalDamage','Dano em finais'],['annualRank','Ranking de abates do ano'],['evolution','Evolução da média no ano'],['bestPlacement','Melhor colocação'],['bestMap','Melhor mapa registrado'],['teams','Equipes registradas'],['bestEdition','Melhor edição em abates'],['bestAverage','Melhor média por edição'],['bestDay','Melhor dia registrado'],['bestDrop','Melhor queda registrada'],['runnersUp','Vice-campeonatos'],['podiums','Pódios registrados'],['finals','Finais registradas (elite / Mundiais)'],['seasons','Temporadas disputadas'],['debut','Ano de estreia registrado'],['historicalRank','Ranking de abates LBFF / WB'],['editionRankKills','Posição em abates na edição'],['editionRankMatches','Posição em quedas na edição'],['editionRankAvg','Posição em média na edição'],['teamPlacement','Colocação da equipe na edição'],['custom','Destaque personalizado']
];
const eventKey=name=>String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^ffwsbr(?:asil)?/,'wb').replace(/^copafreefire/,'copaff').replace(/^wb2024[fs][12]$/,'wb2024').replace(/^globalseries2026$/,'ffwsglobalfinals2026');
const isWorld=name=>/^(?:mundial|ffwsglobal(?:finals|series)|freefireworldseries|ffws20\d{2}(?:singapur[ae]|singapore|sentosa|bangkok)?$)/.test(cardScopeKey(name))&&!/^ffwsbr/.test(eventKey(name));
const isElite=name=>/^(?:lbff\d+|wb20\d{2}(?:[fs][12])?|copaff20\d{2}.*)$/.test(eventKey(name));
function confirmedCardTeam(p,person){
 if(person){if(person.availability==='free_agent'||person.availability==='retired'||person.playerRetired)return '';return person.current?.find(t=>t.role==='player'||!t.role)?.teamName||'';}
 const roster=p.currentRoster||{};if(roster.left||/saiu/i.test(roster.rosterStatus||''))return '';
 return p.laffRegistration?.team||(p.profileType==='full'&&roster.team?roster.team:'')||'';
}
// Scope identity keeps distinct national splits and joins equivalent event names.
function cardScopeKey(name){
 return String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^ffwsbr(?:asil)?/,'wb').replace(/^copafreefire/,'copaff').replace(/^ffws2019(?:brasil|brazil)$/,'ffws2019').replace(/^ffws2021(?:singapura|singapore)$/,'ffws2021singapore').replace(/^globalseries2026$/,'ffwsglobalfinals2026');
}
function cardScopeOptions(period,titles=[]){
 const opts=new Map();
 for(const r of period.rows||[])if(r.name)opts.set(cardScopeKey(r.name),r.name);
 const year=String(period.label).match(/^Temporada (\d{4})$/)?.[1];
 for(const t of titles){if(!t.event)continue;const key=cardScopeKey(t.event);if(period.label==='Carreira'||opts.has(key)||year&&String(t.date||t.event).includes(year)||/^LBFF \(todas/.test(period.label)&&/^lbff\d+$/.test(key)||/^WB \(todos/.test(period.label)&&/^wb20\d{2}(?:[fs][12])?$/.test(key)||/^LBFF \+ WB/.test(period.label)&&/^(?:lbff\d+|wb20\d{2}(?:[fs][12])?)$/.test(key))if(!opts.has(key))opts.set(key,t.event);}
 return [...opts].map(([key,name])=>({key,name}));
}
function cardScopedPeriod(period,titles,selection){
 if(selection==null)return {period,titles,caption:'',partial:!!period.partial};
 const options=cardScopeOptions(period,titles),chosen=new Set(selection),available=options.filter(o=>chosen.has(o.key));
 const rows=(period.rows||[]).filter(r=>chosen.has(cardScopeKey(r.name)));
 const filtered=titles.filter(t=>available.some(o=>o.key===cardScopeKey(t.event)));
 const sum=k=>rows.some(r=>Number.isFinite(r[k]))?rows.reduce((n,r)=>n+(Number.isFinite(r[k])?r[k]:0),0):null;
 const pairs=rows.filter(r=>Number.isFinite(r.kills)&&Number.isFinite(r.matches)&&r.matches>0);
 const partial=rows.some(r=>r.kills==null||r.matches==null);
 return {period:{label:'Edições selecionadas',rows,kills:sum('kills'),matches:sum('matches'),damage:sum('damage'),assists:sum('assists'),avg:pairs.length?pairs.reduce((n,r)=>n+r.kills,0)/pairs.reduce((n,r)=>n+r.matches,0):null,partial,scoped:true},titles:filtered,caption:available.length?available.map(o=>o.name).join(' · '):'Nenhuma edição selecionada',partial};
}
/* Totais de um conjunto de edições. Médias usam só as edições que têm os dois números. */
function cardTotals(rows){
 const has=(r,k)=>Number.isFinite(r[k]),sum=k=>rows.some(r=>has(r,k))?rows.reduce((n,r)=>n+(has(r,k)?r[k]:0),0):null;
 const per=k=>{const known=rows.filter(r=>has(r,k)&&r.matches>0);return known.length?known.reduce((n,r)=>n+r[k],0)/known.reduce((n,r)=>n+r.matches,0):null;};
 return {kills:sum('kills'),matches:sum('matches'),damage:sum('damage'),assists:sum('assists'),avg:per('kills'),damageAvg:per('damage'),assistsAvg:per('assists')};
}
/* Troca os números de cada edição pelos da final. Quem não tem registro na final fica de fora. */
const finalRowsOf=rows=>(rows||[]).filter(r=>r.final).map(r=>({...r,...r.final}));
function cardFinalPeriod(period){
 const rows=finalRowsOf(period.rows);
 return {...period,rows,...cardTotals(rows),partial:rows.length<(period.rows||[]).length};
}
// Só estes indicadores mudam em "Só finais"; títulos e participações continuam do período inteiro.
const FINAL_METRICS=['kills','matches','avg','damage','damageAvg','assists','assistsAvg','bestEdition','bestAverage','bestDay','bestDrop','bestMap'];
const FULL_ONLY_METRICS=['editionRankKills','editionRankMatches','editionRankAvg','annualRank','historicalRank','evolution'];
function cardStageDetails(period,titles,scopes,extras={},stage='all'){
 const full=cardMetricDetails(period,titles,scopes,extras);if(stage!=='final')return full;
 const final=cardMetricDetails(cardFinalPeriod(period),titles,scopes,extras),out={...full,values:{...full.values},legends:{...full.legends},partial:final.partial};
 for(const id of FINAL_METRICS){out.values[id]=final.values[id];out.legends[id]=final.legends[id];}
 for(const id of FULL_ONLY_METRICS){out.values[id]='—';out.legends[id]='';}
 return out;
}
/* 312.102 vira 312k no card; abaixo de mil fica como está. */
function compactDamage(value){
 const n=typeof value==='number'?value:/^\d[\d.]*$/.test(String(value))?Number(String(value).replace(/\./g,'')):NaN;
 if(!Number.isFinite(n))return value;
 if(n<1000)return number(n);
 if(n<999500)return number(n/1000,n<10000?1:0)+'k';
 return number(n/1e6,2)+'M';
}
const COMP_COLUMNS=[['place','Colocação','COL.'],['kills','Abates','ABATES'],['matches','Quedas','QUEDAS'],['avg','Abates / queda','MÉDIA'],['damage','Dano','DANO'],['assists','Assistências','ASSIST.']];
/* Linhas da tabela por competição, da mais nova à mais antiga; sem número registrado não entra. */
function competitionRows(p,period,{stage='all',withFinal=false,pick=null}={}){
 const chosen=pick&&new Set(pick);
 return (stage==='final'?finalRowsOf(period.rows):period.rows||[]).filter(r=>(r.kills!=null||r.matches!=null)&&(!chosen||chosen.has(cardScopeKey(r.name))))
  .sort((a,b)=>careerDate(b).localeCompare(careerDate(a))).flatMap(r=>{
   const {place,note}=careerPlacement(p,r),line=x=>({kills:x.kills,matches:x.matches,avg:x.kills!=null&&x.matches>0?x.kills/x.matches:null,damage:x.damage,assists:x.assists});
   const main={key:cardScopeKey(r.name),name:eventName(r.name),event:r.name,team:r.team||'',place:place==='—'?null:place,note:note||'',...line(r)};
   return stage!=='final'&&withFinal&&r.final?[main,{sub:true,key:main.key,name:'Só a final',place:null,...line(r.final)}]:[main];
  });
}
function cardMetricDetails(period,titles,scopes,extras={}){
 const base=cardDetails(period,titles,extras.all||{}),out={values:{...base.values},legends:{...base.legends},captions:{},partial:!!period.partial};
 for(const [id,selection] of Object.entries(scopes||{})){
  if(selection==null)continue;
  const scoped=cardScopedPeriod(period,titles,selection),d=cardDetails(scoped.period,scoped.titles,extras[id]||{});
  out.values[id]=d.values[id];out.legends[id]=d.legends[id];out.captions[id]=scoped.caption;out.partial=out.partial||scoped.partial;
  if(!cardScopeOptions(period,titles).some(o=>selection.includes(o.key))){out.values[id]='—';out.legends[id]='';}
 }
 return out;
}
function cardTeamNames(rows,history=[]){
 const names=[...rows.map(r=>r.team),...history].map(t=>String(t||'').trim()).filter(t=>t&&!/^(?:—|-|n\/a|sem equipe|desconhecid[oa]|a confirmar)$/i.test(t));
 return [...new Map(names.map(name=>[clubKey(name),name])).values()];
}
function recordedCareerTeams(p,person){
 const staff=/coach|t[eé]cnico|analist|manager|treinador/i;
 const legacy=(p.teamHistory||[]).filter(t=>!staff.test(t.cargo||t.role||'')).map(t=>t.team);
 const tenures=(person?.tenures||[]).filter(t=>!t.deleted&&String(t.role||'').toLowerCase()==='player').map(t=>t.teamName);
 return [...legacy,...tenures];
}
function cardPeriods(p,person=career){
 const rows=yearRows(p),years=[...new Set(rows.map(r=>r.year).filter(Boolean))].sort((a,b)=>b-a);
 const aggregate=(label,selected)=>{const sum=k=>selected.some(r=>r[k]!=null)?selected.reduce((n,r)=>n+(r[k]??0),0):null;const pairs=selected.filter(r=>Number.isFinite(r.kills)&&r.matches>0);return {label,rows:selected,kills:sum('kills'),matches:sum('matches'),damage:sum('damage'),assists:sum('assists'),avg:pairs.length?pairs.reduce((n,r)=>n+r.kills,0)/pairs.reduce((n,r)=>n+r.matches,0):null,partial:selected.some(r=>r.kills==null||r.matches==null)}};
 return [{...(rows.length?aggregate('Carreira',rows):{label:'Carreira',rows:[],...p.allTime}),teamHistory:recordedCareerTeams(p,person)},...years.map((y,i)=>{const now=aggregate('Temporada '+y,rows.filter(r=>r.year===y)),before=years.slice(i+1).map(v=>({year:v,avg:cardTotals(rows.filter(r=>r.year===v)).avg})).find(v=>v.avg!=null);return {...now,year:y,previous:before||null};}),...rows.map(r=>({...aggregate(r.name,[r]),team:r.team})),...[['LBFF (todas as edições)',rows.filter(r=>/^LBFF\b(?! S[eé]rie B)/i.test(r.name))],['WB (todos os splits)',rows.filter(r=>/^WB\b|^FFWS Brasil\b|^FFWS BR\b/i.test(r.name))],['LBFF + WB (carreira nacional)',rows.filter(r=>/^LBFF\b(?! S[eé]rie B)|^WB\b|^FFWS Brasil\b|^FFWS BR\b/i.test(r.name))]].filter(([,r])=>r.length).map(([label,r])=>aggregate(label,r))];
}
function cardDetails(period,titles=[],extra={}){
 const rows=period.rows||[],keys=new Set(rows.map(r=>cardScopeKey(r.name))),year=period.label.match(/^Temporada (\d{4})$/)?.[1];
 const group=/^LBFF \(todas|^LBFF \+ WB|^WB \(todos/.test(period.label);const groupMatch=t=>group&&(/^LBFF \(todas/.test(period.label)?/^lbff\d+$/.test(cardScopeKey(t.event)):/^WB \(todos/.test(period.label)?/^wb20\d{2}(?:[fs][12])?$/.test(cardScopeKey(t.event)):/^(?:lbff\d+|wb20\d{2}(?:[fs][12])?)$/.test(cardScopeKey(t.event)));const scoped=period.scoped||period.label==='Carreira'?titles:titles.filter(t=>keys.has(cardScopeKey(t.event))||year&&String(t.date||t.event).includes(year)||groupMatch(t));
 const individual=scoped.filter(t=>t.kind==='Individual'&&!/^\s*MVA\b/i.test(t.type||'')&&!/coach|técnico/i.test(t.type||'')),collective=scoped.filter(t=>t.kind==='Coletivo'&&!/coach|técnico/i.test(t.type||''));
 const uniq=items=>[...new Map(items.map(x=>[cardScopeKey(x.name||x.event),x])).values()];
 const names=items=>uniq(items).map(x=>x.name||x.event).filter(Boolean);
 const list=items=>names(items).join(' · ');
 const awards=items=>[...new Set(items.map(t=>[t.event,t.type].filter(Boolean).join(' — ')))].join(' · ');
 const selections=individual.filter(t=>/sele[cç][aã]o.*(?:lbff|wb)|time das estrelas|favorite roster|elenco favorito/i.test(t.type||''));
 const revelation=individual.filter(t=>/^(?:jogador revela[cç][aã]o|revela[cç][aã]o|revelation player)$/i.test(t.type||'')),absurdo=individual.filter(t=>/^player absurdo$/i.test(t.type||''));
 const mvp=individual.filter(t=>/\bMVP\b/i.test(t.type||''));
 const worlds=rows.filter(r=>isWorld(r.name)),worldWins=collective.filter(t=>isWorld(t.event)),elite=rows.filter(r=>isElite(r.name)),eliteWins=collective.filter(t=>isElite(t.event));
 const known=rows.filter(r=>Number.isFinite(r.kills)&&r.matches>0);
 const best=[...known].sort((a,b)=>b.kills-a.kills)[0],bestAvg=[...known].sort((a,b)=>b.kills/b.matches-a.kills/a.matches)[0];
 const years=[...new Set(rows.map(r=>r.year).filter(y=>Number.isInteger(y)&&y>1900))].sort((a,b)=>a-b);
 // Only confirmed final results, never a qualifier / partial standing. A final roster does not imply individual drops.
 const finalRows=rows.filter(r=>isWorld(r.name)||isElite(r.name)).filter(r=>{
  const pos=timelinePlacement(r);
  return pos.position>0&&pos.position<=12&&!/classifica|repescagem|atual|grupos|fase|parcial/i.test(pos.label||'');
 });
 const placed=finalRows.map(r=>({...r,position:timelinePlacement(r).position}));
 const podiums=placed.filter(r=>r.position<=3),runners=placed.filter(r=>r.position===2);
 const fmt=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
 const count=items=>fmt(uniq(items).length);
 const teams=cardTeamNames(rows,period.label==='Carreira'&&!period.scoped?period.teamHistory:[]);
 const only=rows.length===1?rows[0]:null,rank=only?extra.editionRanks:null,place=only?timelinePlacement(only):null,rankText=n=>Number.isInteger(n)&&n>0?'#'+n:'—';
 const totals=cardTotals(rows),finals=finalRowsOf(rows),finalTotals=cardTotals(finals),finalNames=list(finals);
 const bestPlace=rows.map(r=>({name:r.name,position:timelinePlacement(r)})).filter(r=>r.position.position>0&&r.position.label.trim()==='lugar').sort((a,b)=>a.position.position-b.position.position),topPlace=bestPlace.filter(r=>r.position.position===bestPlace[0].position.position);
 const previous=!period.scoped&&period.previous,change=previous&&period.avg!=null?period.avg-previous.avg:null;
 const result={
  damageAvg:fmt(totals.damageAvg),assistsAvg:fmt(totals.assistsAvg,2),finalKills:fmt(finalTotals.kills),finalMatches:fmt(finalTotals.matches),finalAvg:fmt(finalTotals.avg,2),finalDamage:fmt(finalTotals.damage),
  annualRank:extra.annual?extra.annual.rank+'º':'—',evolution:change===null?'—':(change>=.005?'+':'')+fmt(Math.abs(change)<.005?0:change,2),bestPlacement:topPlace.length?topPlace[0].position.position+'º':'—',bestMap:extra.map?.name||'—',
  editionRankKills:rankText(rank?.kills),editionRankMatches:rankText(rank?.matches),editionRankAvg:rankText(rank?.avg),teamPlacement:place?.position?place.position+'º':'—',
  kills:fmt(period.kills),matches:fmt(period.matches),avg:fmt(period.scoped?period.avg:period.avg??(period.matches>0&&Number.isFinite(period.kills)?period.kills/period.matches:null),2),
  individual:fmt(individual.length),selections:count(selections),collective:count(collective),worlds:count(worlds),worldWins:count(worldWins),editions:fmt(new Set(rows.map(r=>cardScopeKey(r.name)).filter(Boolean)).size),elite:count(elite),eliteWins:count(eliteWins),mvp:fmt(mvp.length),revelation:count(revelation),absurdo:count(absurdo),
  damage:fmt(period.damage),assists:fmt(period.assists),teams:teams.length?fmt(teams.length):'—',
  bestEdition:fmt(best?.kills),bestAverage:fmt(bestAvg?bestAvg.kills/bestAvg.matches:null,2),bestDay:fmt(extra.day?.kills),bestDrop:fmt(extra.drop?.kills),
  runnersUp:placed.length?count(runners):'—',podiums:placed.length?count(podiums):'—',finals:placed.length?count(placed):'—',seasons:years.length?fmt(years.length):'—',debut:years.length?String(years[0]):'—',historicalRank:period.label==='Carreira'&&Number.isInteger(extra.rank)?extra.rank+'º':'—',custom:'—'
 };
 const legends={finalKills:finalNames,finalMatches:finalNames,finalAvg:finalNames,finalDamage:finals.some(r=>r.damage!=null)?list(finals.filter(r=>r.damage!=null)):'',annualRank:extra.annual?'Brasil '+extra.annual.year+' · '+fmt(extra.annual.kills)+' abates':'',evolution:change===null?'':previous.year+': '+fmt(previous.avg,2)+' · '+period.year+': '+fmt(period.avg,2),bestPlacement:list(topPlace),bestMap:extra.map?extra.map.caption:'',editionRankKills:rank?.kills?only.name+' · ranking LBFF / WB':'',editionRankMatches:rank?.matches?only.name+' · ranking LBFF / WB':'',editionRankAvg:rank?.avg?only.name+' · ranking LBFF / WB':'',teamPlacement:place?.position?[only.name,only.team,place.label.trim()].filter(Boolean).join(' · '):'',individual:awards(individual),selections:list(selections),collective:list(collective),worlds:list(worlds),worldWins:list(worldWins),editions:[...new Map(rows.map(r=>[cardScopeKey(r.name),r.name])).values()].join(' · '),elite:list(elite),eliteWins:list(eliteWins),mvp:awards(mvp),revelation:list(revelation),absurdo:list(absurdo),
  bestEdition:best?.name||'',bestAverage:bestAvg?.name||'',bestDay:extra.day?.caption||'',bestDrop:extra.drop?.caption||'',runnersUp:list(runners),podiums:list(podiums),finals:list(placed),seasons:years.join(' · '),debut:years.length?list(rows.filter(r=>r.year===years[0])):'',historicalRank:period.label==='Carreira'&&extra.rank?'Acervo LBFF / WB · abates':'',teams:teams.join(' · ')};
 return {values:result,legends};
}
function cardValues(period,titles,extra){return cardDetails(period,titles,extra).values}
const CARD_FORMATS={feed:{w:1080,h:1350,label:'Feed · 4:5'},story:{w:1080,h:1920,label:'Story · 9:16'},square:{w:1080,h:1080,label:'Quadrado · 1:1'},portrait:{w:1080,h:1440,label:'Retrato · 3:4'},poster:{w:1080,h:1620,label:'Pôster · 2:3'},wide:{w:1920,h:1080,label:'Paisagem · 16:9'}};
function cardDimensions(story,config={}){const f=CARD_FORMATS[config.format]||CARD_FORMATS[story?'story':'feed'];return {...f,wide:f.w>f.h,logicalHeight:f.w>f.h?f.h/(1056/1080):f.h};}
const CARD_STYLES={
 classic:{label:'Clássico',header:0,photo:1},
 stats:{label:'Estatístico',header:310,photo:.85,side:'right'},
 history:{label:'Histórico / legado',header:490,photo:.95,side:'left'},
 compact:{label:'Compacto clean',header:270,photo:.7,side:'right'},
 trophies:{label:'Trophy wall / conquistas',header:350,photo:.88,side:'right'},
 record:{label:'Recorde / destaque',header:460,photo:1,side:'right'}
};
const AVERAGE_IDS=['avg','damageAvg','assistsAvg','finalAvg'];
const CARD_PRESETS={
 classic:{label:'Clássico',ids:['kills','matches','avg'],style:'classic'},
 stats:{label:'Estatístico',ids:['kills','matches','avg','damage','assists','bestEdition'],style:'stats'},
 averages:{label:'Só médias',ids:AVERAGE_IDS,style:'stats'},
 history:{label:'Histórico / legado',ids:['collective','worlds','elite','kills','debut','seasons'],legend:'inline',style:'history',settings:{'span-mode':'auto'}},
 compact:{label:'Compacto clean',ids:['kills','matches','avg'],style:'compact',settings:{watermark:false,fade:'35'}},
 awards:{label:'Premiações individuais',ids:['individual','mvp','selections','revelation','absurdo'],legend:'inline',style:'trophies',settings:{columns:'2'}},
 trophies:{label:'Conquistas',ids:['collective','individual','worldWins','selections'],legend:'inline',style:'trophies',settings:{columns:'2','legend-lines':'auto'}},
 record:{label:'Recorde',ids:['kills','bestEdition','bestAverage'],highlight:'kills',style:'record'},
 season:{label:'Desempenho por competição',ids:['kills','matches','avg','damage'],style:'stats',settings:{'comp-table':true}},
 finals:{label:'Só finais',ids:['kills','matches','avg','bestPlacement'],style:'stats',settings:{stage:'final','comp-table':true}},
 hall:{label:'Hall da Fama',ids:['historicalRank','kills','elite','eliteWins','worldWins'],legend:'inline',style:'stats',highlight:'historicalRank'}
};
function shortCardLegend(value){
 return String(value||'').split(/( · |\n)/).map(part=>part
  .replace(/\b(FFWS\s+2019)\s+BRASIL\b/gi,'$1')
  .replace(/\b(FFWS\s+2021)\s+(?:Singapore|Singapura)\b/gi,'$1')
  .replace(/\bFFWS Global Finals\s+(20\d{2})\b/gi,'FFWS $1')
  .replace(/\bTime das Estrelas\s+(LBFF\s+\d+)\b/gi,'$1')
  .replace(/\bSeleção (?:da |do )?(LBFF\s+\d+)\b/gi,'$1')
  .replace(/\b(LBFF\s+\d+)\s*[—–-]\s*(?:Time das Estrelas|Seleção(?: da LBFF)?)\b/gi,'$1')).join('');
}
// Only split actual lists of achievements/editions, not contextual labels such as map and day.
const CARD_LIST_LEGENDS=new Set(['individual','selections','collective','worlds','worldWins','editions','elite','eliteWins','mvp','revelation','absurdo','runnersUp','podiums','finals','seasons','debut','teams','finalKills','finalMatches','finalAvg','finalDamage','bestPlacement']);
function formatCardLegend(id,value,{mode='vertical',short=false,manual=''}={}){
 const edited=String(manual||'').trim();
 if(edited)return edited;
 const text=short?shortCardLegend(value):String(value||'');
 if(!CARD_LIST_LEGENDS.has(id)||mode==='manual')return text;
 const items=text.split(/(?:\s+·\s+|\r?\n)/).map(t=>t.trim()).filter(Boolean);
 return items.join(mode==='vertical'?'\n':mode==='text'?'; ':' · ');
}
function cardLegendLines(value,width,measure){
 const out=[];
 for(const paragraph of String(value||'').replace(/\r/g,'').split('\n')){
  let line='';const words=paragraph.trim().split(/\s+/).filter(Boolean);
  if(!words.length){if(out.length)out.push('');continue;}
  for(let word of words){
   if(line&&measure(line+' '+word)<=width){line+=' '+word;continue;}
   if(line){out.push(line);line='';}
   while(word.length>1&&measure(word)>width){let n=word.length-1;while(n>1&&measure(word.slice(0,n))>width)n--;out.push(word.slice(0,n));word=word.slice(n);}
   line=word;
  }
  if(line)out.push(line);
 }
 return out;
}
// Use actual canvas text widths to fit captions, preserving manual newlines.
function fitCardLegend(value,width,height,maxLines,measure,preferred=19,onePerLine=false){
 const limit=maxLines==='auto'?Infinity:Math.max(1,Number(maxLines)||2);
 let lines=[],size=preferred;
 if(onePerLine){const items=String(value||'').replace(/\r/g,'').split('\n').filter(t=>t.trim());for(let n=preferred;n>=10;n--){if(items.length<=limit&&items.length*n*1.2<=height&&items.every(t=>measure(t,n)<=width))return {lines:items,size:n,truncated:false};}}
 for(;size>=10;size--){lines=cardLegendLines(value,width,t=>measure(t,size));if(lines.length<=limit&&lines.length*size*1.2<=height)return {lines,size,truncated:false};}
 size=10;lines=cardLegendLines(value,width,t=>measure(t,size));
 const cap=Math.max(0,Math.min(limit,Math.floor(height/(size*1.2))));
 if(!cap)return {lines:[],size,truncated:!!lines.length};
 if(lines.length<=cap)return {lines,size,truncated:false};
 const shown=lines.slice(0,cap);let last=shown[cap-1];while(last.length&&measure(last+'…',size)>width)last=last.slice(0,-1);shown[cap-1]=last.trimEnd()+'…';
 return {lines:shown,size,truncated:true};
}
let cardRankingPromise;
function buildCardRanks(p,historical,current,idx,edition=null){
 const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[Øø]/g,'o').replace(/[^a-z0-9]/gi,'').toLowerCase(),owners=new Map(),ids=new Set();
 for(const person of idx.players||[]){ids.add(person.id);for(const name of [person.id,person.name,...(person.aliases||[])]){const k=norm(name);if(!k)continue;if(!owners.has(k))owners.set(k,new Set());owners.get(k).add(person.id);}}
 const unique=name=>{const set=owners.get(norm(name));return set?.size===1?[...set][0]:null},raw=name=>'raw:'+norm(name),keyFor=(name,id)=>id&&ids.has(id)?id:unique(name)||raw(name),buckets=new Map();
 const n=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
 function add(name,ed,k,q,id){const kills=n(k),matches=n(q);if(kills===null&&matches===null||!(kills>0||matches>0))return;const key=cardScopeKey(ed),person=keyFor(name,id),rows=buckets.get(person)||new Map(),prev=rows.get(key);if(prev&&(prev.kills!==kills||prev.matches!==matches)){rows.set(key,{conflict:true,kills:null,matches:null});}else if(!prev)rows.set(key,{kills,matches});buckets.set(person,rows);}
 for(const [name,eds] of Object.entries(historical||{}))for(const [ed,r] of Object.entries(eds||{}))if(/^(?:lbff|wb|ffws br)/i.test(ed))add(name,ed,r.k,r.q);
 for(const [id,r] of Object.entries(current?.players||{}))add(r.name||id,'WB 2026 S2',r.kills??r.k,r.matches??r.q,id);
 const personId=ids.has(p.id)?p.id:unique(p.name)||(!owners.has(norm(p.name))?raw(p.name):null);if(!personId)return null;
 const wanted=edition?cardScopeKey(edition):null,eligible=[];
 for(const [id,rows] of buckets){const list=wanted?[rows.get(wanted)].filter(Boolean):[...rows.values()];if(!list.length||list.some(r=>r.conflict))continue;const sum=metric=>list.every(r=>r[metric]!==null)?list.reduce((n,r)=>n+r[metric],0):null,kills=sum('kills'),matches=sum('matches');eligible.push({id,kills,matches,avg:kills!==null&&matches>0?kills/matches:null});}
 const own=eligible.find(r=>r.id===personId);if(!own)return null;const position=metric=>own[metric]!==null?1+eligible.filter(r=>r[metric]!==null&&r[metric]>own[metric]).length:null;
 return {kills:position('kills'),matches:position('matches'),avg:position('avg')};
}
async function cardRanking(p,edition=null){
 if(!cardRankingPromise)cardRankingPromise=Promise.all(['/lbffData.json?v=20261229-mitomvp10','/ffws-br-2026-s2/hall-player-stats.json?v=20261023-full-s2-v1','/player-data/aliases.json?v=20261229-mitomvp10'].map(url=>fetch(url,{cache:'default'}).then(r=>{if(!r.ok)throw Error();return r.json()}))).catch(()=>{cardRankingPromise=null;return null;});
 const data=await cardRankingPromise;return data?buildCardRanks(p,...data,edition):null;
}
let annualKillsLoad;
/* A linha do ranking só vale para este jogador se o nome e os números de uma competição baterem. */
async function annualKills(p,period){
 if(period.year!==2026||period.scoped)return null;
 if(!annualKillsLoad)annualKillsLoad=fetch('/ranking-data/abates-brasil-2026.json?v=20261222-v1').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>{annualKillsLoad=null;return null;});
 const data=await annualKillsLoad,names=new Set([p.id,p.name,...(p.aliases||[])].map(teamKey).filter(Boolean));
 const row=data?.rows.find(r=>names.has(teamKey(r.name))&&r.results.some(e=>period.rows.some(x=>x.kills===e.kills&&x.matches===e.matches)));
 return row?{rank:row.rank,kills:row.kills,year:data.year}:null;
}
async function cardExtra(p,period,ids,stage='all'){
 const out={};
 if(ids.includes('annualRank'))out.annual=await annualKills(p,period);
 if(ids.some(id=>['runnersUp','podiums','finals','teamPlacement','bestPlacement'].includes(id)))await loadTimeline().catch(()=>{});
 if(ids.includes('historicalRank')&&period.label==='Carreira'&&!period.scoped)out.rank=(await cardRanking(p).catch(()=>null))?.kills??null;
 if(period.rows?.length===1&&ids.some(id=>['editionRankKills','editionRankMatches','editionRankAvg'].includes(id)))out.editionRanks=await cardRanking(p,period.rows[0].name).catch(()=>null);
 if(ids.includes('bestDay')||ids.includes('bestDrop')||ids.includes('bestMap')){
  const maps=new Map(),used=[];
  const wanted=new Set((period.rows||[]).map(r=>eventKey(r.name)));
  const eligible=sources.filter((s,i)=> (i?s.id(p):p.s2||p.availableSeasons?.includes('s2'))&&(period.label==='Carreira'||wanted.has(eventKey(s.label))));
  await Promise.all(eligible.map(async s=>{try{const a=analyze(await loadSource(s),s.id(p),stage==='final'?'final':null);if(a?.matches){used.push(s.label);for(const [map,v] of a.maps){const m=maps.get(map)||{kills:0,drops:0};m.kills+=v.kills.reduce((n,k)=>n+k,0);m.drops+=v.kills.length;maps.set(map,m);}}if(a?.best&&(!out.drop||a.best.kills>out.drop.kills))out.drop={kills:a.best.kills,caption:s.label+' · '+a.best.stage+' · Q'+a.best.drop};if(a?.day&&(!out.day||a.day.kills>out.day.kills))out.day={kills:a.day.kills,caption:s.label+' · '+a.day.date};}catch{}}));
  // Poucas quedas num mapa não dizem nada sobre ele.
  const top=[...maps].filter(([name,m])=>name!=='Mapa sem registro'&&m.drops>=(stage==='final'?2:5)).sort((a,b)=>b[1].kills/b[1].drops-a[1].kills/a[1].drops)[0];
  if(top)out.map={name:top[0],caption:number(top[1].kills/top[1].drops,2)+' abates por queda em '+top[1].drops+' quedas · '+used.sort().join(' + ')};
 }
 return out;
}
/* No celular um arquivo pode nunca responder: o card espera um tempo e segue sem ele. */
const LATE=Symbol('late');
function within(promise,ms){let timer;return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(LATE),ms);})]).finally(()=>clearTimeout(timer));}
// O decode() às vezes não termina no Safari; o evento de carregamento serve igual.
function loadedImage(src,cors=true){
 return new Promise((resolve,reject)=>{const image=new Image(),done=()=>image.naturalWidth?resolve(image):reject(Error('Imagem inválida.'));if(cors)image.crossOrigin='anonymous';image.onload=done;image.onerror=()=>reject(Error('Imagem indisponível.'));image.src=src;if(image.complete&&image.naturalWidth)done();});
}
async function cardImage(src){
 if(!src)return null;
 try{const image=await within(loadedImage(src),15000);return image===LATE?null:image}catch{return null}
}
let cardFontLoad,cardFontReady=false,cardFontLate=false;
async function cardFont(){
 if(cardFontReady)return;
 cardFontLoad||=document.fonts.load('80px ProfileDisplay').then(()=>{cardFontReady=true;},()=>{cardFontLoad=null;});
 if(await within(cardFontLoad,cardFontLate?0:5000)===LATE&&!cardFontLate){cardFontLate=true;cardFontLoad.then(()=>active?.refreshCard?.());}
}
/* Foto sem a margem transparente: lado a lado, os jogadores ficam do mesmo tamanho. */
const portraits=new Map();
async function portraitImage(src){
 const image=await cardImage(src);if(!image)return null;if(portraits.has(image.src))return portraits.get(image.src);
 let out=image;
 try{
  const k=Math.min(1,240/Math.max(image.naturalWidth,image.naturalHeight)),w=Math.max(1,Math.round(image.naturalWidth*k)),h=Math.max(1,Math.round(image.naturalHeight*k)),c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d');x.drawImage(image,0,0,w,h);const d=x.getImageData(0,0,w,h).data;let l=w,t=h,rt=-1,b=-1;
  for(let i=0;i<w*h;i++)if(d[i*4+3]>40){const px=i%w,py=(i-px)/w;if(px<l)l=px;if(px>rt)rt=px;if(py<t)t=py;if(py>b)b=py;}
  if(rt>l&&b>t&&(rt-l+1<w*.97||b-t+1<h*.97)){
   const cut=document.createElement('canvas'),sx=l/k,sy=t/k,sw=Math.min(image.naturalWidth-sx,(rt-l+1)/k),sh=Math.min(image.naturalHeight-sy,(b-t+1)/k);cut.width=Math.round(sw);cut.height=Math.round(sh);
   cut.getContext('2d').drawImage(image,sx,sy,sw,sh,0,0,cut.width,cut.height);cut.naturalWidth=cut.width;cut.naturalHeight=cut.height;out=cut;
  }
 }catch{}
 portraits.set(image.src,out);return out;
}
/* Logo toda branca some no painel claro (e a toda preta no escuro): ganha um fundo próprio. */
function blendsIn(image,darkPanel){
 try{
  const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.drawImage(image,0,0,24,24);
  const d=x.getImageData(0,0,24,24).data;let light=0,seen=0;
  for(let i=0;i<d.length;i+=4)if(d[i+3]>128){seen++;light+=d[i]*.299+d[i+1]*.587+d[i+2]*.114;}
  return seen>0&&(darkPanel?light/seen<45:light/seen>215);
 }catch{return false;}
}
/* Colunas para as linhas ficarem iguais: 6 vira 3 e 3, 8 vira 4 e 4, 10 vira 5 e 5. */
function evenColumns(n,max=4){
 if(n<=3)return Math.max(1,n);
 if(n%max&&n%5===0&&n>5&&max<5)return 5;
 return Math.ceil(n/Math.ceil(n/max));
}
// A bounded layout keeps long titles and dense grids within the safe area.
function cardLayout(metrics,story,config={}){
 const n=metrics.length;
 const highlight=metrics.find(m=>m.id===config.highlight),second=metrics.find(m=>m.id===config.highlight2&&m!==highlight);
 const featured=[highlight,second].filter(Boolean),rest=metrics.filter(m=>!featured.includes(m)),count=rest.length,requested=Number(config.columns)?Math.max(1,Math.min(4,n||1,Number(config.columns))):count===4&&!config.tableRows?2:!config.tableRows&&count%3===0&&count<=12?3:evenColumns(count),legendMode=config.legendMode||'none';
 const footerItems=legendMode==='footer'?[...new Set(metrics.map(m=>m.legend?.trim()).filter(Boolean))]:[];
 const style=CARD_STYLES[config.style]||CARD_STYLES.classic,dim=cardDimensions(story,config),h=dim.logicalHeight,footer=story?h-118:h-46;
 const chosenLines=config.legendLines||'auto',lineTarget=chosenLines==='auto'?Math.max(2,Math.min(12,Number(config.measuredLines)||3)):Math.max(1,Number(chosenLines)||2);
 const footLines=chosenLines==='auto'?Math.max(2,Math.min(14,Number(config.footerLines)||4)):lineTarget;
 const footSpace=footerItems.length?Math.min(44+footLines*23,h*.28):0,customSpace=config.footer?32:0;
 const footTop=footer-48-footSpace-customSpace,tableRows=config.tableRows||0,limitY=dim.wide?0:Math.min(h*(tableRows>8?.29:.36),style.header?Math.max(story?290:230,style.header*.78):story?640:430);
 // A tabela por competição divide o painel com os indicadores e encolhe as linhas antes de cortar alguma.
 const guess=n?Math.ceil(rest.length/requested)+(featured.length?1:0):0,roomForTable=footTop-limitY-94-guess*(legendMode==='inline'?125:104);
 let tableSpace=tableRows?Math.max(0,Math.min(tableRows*62+46,roomForTable)):0;let gridBottom=footTop-tableSpace;
 const capacity=gridBottom-limitY-94,minRow=metrics.some(m=>m.scope)||legendMode==='inline'?Math.max(95,65+lineTarget*15):76;
 let cols=requested,normalRows=Math.ceil(rest.length/cols);
 const weight=featured.length?(rest.length?1.4:1):0;
 // Só aumenta as colunas quando isso tira uma linha; senão a última linha ficaria quebrada à toa.
 while(cols<4&&capacity/Math.max(1,normalRows+weight)<minRow){let next=cols+1;while(next<4&&Math.ceil(count/next)===normalRows)next++;if(Math.ceil(count/next)>=normalRows)break;cols=next;normalRows=Math.ceil(count/cols);}
 const units=Math.max(tableRows&&!n?0:1,normalRows+weight),rows=normalRows+(featured.length?1:0);
 const desired=(tableRows?h-footTop+94:205+footSpace+customSpace)+units*(legendMode==='inline'||metrics.some(m=>m.scope)?125+lineTarget*24:tableRows?116:136)+tableSpace;
 const panelH=Math.min(h-limitY,Math.max(story?530:420,desired)),panelY=dim.wide?0:config.panelY?config.panelY:style.header&&tableRows?Math.max(limitY,Math.min(h*.6,h-panelH)):style.header?Math.max(limitY,Math.min(story?style.header*1.35:style.header,h-panelH)):h-panelH;
 const gridTop=panelY+94;
 // O espaço que sobrar engorda a tabela até um limite e só depois os indicadores.
 if(tableRows){tableSpace=Math.max(tableSpace,Math.min(tableRows*84+46,footTop-gridTop-units*(legendMode==='inline'?150:128)));gridBottom=footTop-tableSpace;}
 const rowH=units?Math.min(tableRows&&legendMode!=='inline'?150:Infinity,(gridBottom-gridTop)/units):0,tableTop=tableRows&&units?gridTop+units*rowH:gridBottom,highlightH=featured.length?rowH*weight:0;
 return {cols,highlight,second,featured,rest,rows,panelY,footer,gridTop,gridBottom,rowH,highlightH,footerItems,footSpace,footTop,tableTop,tableSpace,customSpace,warning:n>0&&rowH<(legendMode==='inline'?95:76)||n>12||n>0&&cols!==requested};
}
async function createCard(p,period,story,parent,config){
 const canvas=document.createElement('canvas'),dim=cardDimensions(story,config);canvas.width=dim.w;canvas.height=dim.h;
 const h=dim.logicalHeight,ctx=canvas.getContext('2d'),metrics=config.metrics,style=CARD_STYLES[config.style]||CARD_STYLES.classic,side=dim.wide?null:style.side;
 await cardFont();
 const measure=(t,size)=>{ctx.font=size+'px Arial, sans-serif';return ctx.measureText(t).width;};
 const table=config.table?.rows.length?config.table:null;config={...config,tableRows:Math.max(table?.rows.length||0,config.tableSlots||0)};
 const first=cardLayout(metrics,story,config),width=960/first.cols-20;
 const measuredLines=Math.max(1,...metrics.map(m=>cardLegendLines([m.scope,config.legendMode==='inline'?m.legend:''].filter(Boolean).join('\n'),width,t=>measure(t,19)).length)),footerText=first.footerItems.join(config.footerGroup||config.legendFormat==='vertical'?'\n':' · ');
 const footerLines=cardLegendLines(footerText,960,t=>measure(t,19)).length;
 const layout=cardLayout(metrics,story,{...config,measuredLines,footerLines});
 const {cols,featured,rest,panelY:statsY,footer,gridTop,gridBottom,rowH,highlightH,footerItems,footSpace,footTop,tableTop,tableSpace}=layout,panelY=dim.wide?1350:statsY;
 const paper=config.paper||'#f2f0e7',darkPanel=(()=>{const rgb=paper.slice(1).match(/../g)?.map(x=>parseInt(x,16));return rgb?.length===3&&rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<140})(),ink=darkPanel?'#f4f7fa':'#10161c',muted=darkPanel?'#c0cbd3':'#46515b';
 const bg=config.background||'#10161c',top=story?144:66;
 function type(value,x,y,size,color,width,display=false){
  const label=String(value??''),face=display?'ProfileDisplay, Impact, sans-serif':'Arial, sans-serif';
  if(!label||size<=0||width<=0)return;
  ctx.font=(display?'':'bold ')+size+'px '+face;
  const measured=ctx.measureText(label).width;
  if(measured>width)ctx.font=(display?'':'bold ')+Math.max(1,Math.floor(size*width/measured))+'px '+face;
  ctx.fillStyle=color;ctx.fillText(label,x,y);
 }
 function rect(x,y,w,height,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,height);}
 let truncated=false;
 function caption(value,x,y,width,height,preferred=19){
  if(!value)return;
  const fit=fitCardLegend(value,width,height,config.legendLines||'auto',measure,preferred,config.legendFormat==='vertical');
  ctx.font=fit.size+'px Arial, sans-serif';ctx.fillStyle=muted;
  fit.lines.forEach((line,i)=>ctx.fillText(line,x,y+fit.size*(1+i*1.2)));
  truncated=truncated||fit.truncated;
 }
 const name=String(config.name||p.name||p.id).toUpperCase(),team=config.team||'',accent=config.color||teamColor(team);
 rect(0,0,canvas.width,canvas.height,bg);
 ctx.save();if(dim.wide)ctx.scale(.8,.8);
 ctx.save();ctx.beginPath();ctx.rect(0,0,1080,panelY);ctx.clip();
 const backgroundMode=config.backgroundMode||'gradient';
 if(backgroundMode==='spotlight'){const glow=ctx.createRadialGradient(540,panelY*.35,0,540,panelY*.35,Math.max(700,panelY));glow.addColorStop(0,accent);glow.addColorStop(1,bg);rect(0,0,1080,panelY,glow);}
 else if(backgroundMode==='split'){rect(0,0,1080,panelY,bg);rect(540,0,540,panelY,accent);}
 else if(backgroundMode==='vertical'||backgroundMode==='horizontal'||backgroundMode==='gradient'){
  const glow=backgroundMode==='vertical'?ctx.createLinearGradient(0,panelY,0,0):backgroundMode==='horizontal'?ctx.createLinearGradient(0,0,1080,0):ctx.createLinearGradient(0,panelY,1080,0);
  glow.addColorStop(0,bg);glow.addColorStop(1,accent);rect(0,0,1080,panelY,glow);
 }else if(backgroundMode==='editorial'){rect(0,0,1080,panelY,bg);ctx.globalAlpha=.65;ctx.fillStyle=accent;ctx.beginPath();ctx.moveTo(700,0);ctx.lineTo(1080,0);ctx.lineTo(1080,panelY);ctx.lineTo(410,panelY);ctx.closePath();ctx.fill();ctx.globalAlpha=1;}
 if(config.backgroundPhoto){const image=await cardImage(config.backgroundPhoto);if(image){const scale=Math.max(1080/image.naturalWidth,panelY/image.naturalHeight),w=image.naturalWidth*scale,hh=image.naturalHeight*scale;ctx.drawImage(image,(1080-w)/2,(panelY-hh)/2,w,hh);rect(0,0,1080,panelY,'rgba(0,0,0,'+Math.min(.9,Math.max(0,Number(config.backgroundDim??45)/100))+')');}}
 if(config.watermark!==false)type(name,52,panelY*.55,side?220:380,'rgba(255,255,255,.12)',976,true);
 if(config.crestWatermark&&team){const crest=await cardImage(window.cffResolveTeamLogo?.(team));if(crest){const max=Math.min(panelY*.9,650),ratio=Math.min(max/crest.naturalWidth,max/crest.naturalHeight),w=crest.naturalWidth*ratio,hh=crest.naturalHeight*ratio;ctx.globalAlpha=.13;ctx.drawImage(crest,(1080-w)/2,(panelY-hh)/2,w,hh);ctx.globalAlpha=1;}}
 const source=config.photo||parent.querySelector('.profile-photo')?.src,photo=config.photoSize==='none'?null:await (config.evenPhotos?portraitImage:cardImage)(source);
 if(source&&!photo&&config.photoSize!=='none')throw Error('A foto não carregou ou não permite exportação. Toque em Ver prévia para tentar de novo. Envie um arquivo no editor do card ou use uma foto hospedada no Cloudinary.');
 const chosenSide=config.photoPosition&&config.photoPosition!=='auto'?config.photoPosition:side||'center';
 if(photo){
  const height=Math.max(100,panelY-(side?15:top)+55),presetFactor=({small:.55,medium:.78,large:1.12})[config.photoSize]||1,scale=Math.min((side?(config.tableRows&&panelY>450?config.evenPhotos?600:640:450):1000)/photo.naturalWidth,height/photo.naturalHeight)*(Number(config.scale)||100)/100*style.photo*presetFactor;
  const w=photo.naturalWidth*scale,ph=photo.naturalHeight*scale,center=chosenSide==='left'?(side?245:320):chosenSide==='right'?(side?835:760):540;
  ctx.drawImage(photo,center-w/2+Number(config.x||0)*7,panelY-ph+Number(config.y||0)*7,w,ph);
 }
 const fade=Math.max(0,Math.min(100,Number(config.fade??100)))/100;
 if(fade>0){const shade=ctx.createLinearGradient(0,panelY*(1-.52*fade),0,panelY);shade.addColorStop(0,'transparent');shade.addColorStop(1,bg);rect(0,panelY*(1-.52*fade),1080,panelY*.52*fade,shade);}
 ctx.restore();
 const textX=side&&chosenSide==='left'?480:60,textWidth=side&&config.photoSize!=='none'?540:960;
 type('CENTRAL FREE FIRE',textX,Math.min(top,panelY*.28),side?24:30,'white',textWidth);
 const logoSlots=[];
 if(config.teamLogo&&team)logoSlots.push(window.cffResolveTeamLogo?.(team)||'');
 if(config.eventLogo&&config.event)logoSlots.push(window.cffResolveTournamentLogo?.(config.event)||'');
 const logos=await Promise.all(logoSlots.filter(Boolean).map(cardImage));
 logos.filter(Boolean).forEach((logo,i)=>{const size=side?50:82,ratio=Math.min(size/logo.naturalWidth,size/logo.naturalHeight),w=logo.naturalWidth*ratio,hh=logo.naturalHeight*ratio;const x=side?textX+i*65:1020-size-i*102,y=side?Math.min(top,panelY*.28)+10:top-30;ctx.drawImage(logo,x+(size-w)/2,y+(size-hh)/2,w,hh);});
 const ns=Math.max(36,Math.min(side?115:180,Number(config.nameSize)||157,side?panelY*.39:panelY*.42)),lineY=panelY-28;
 const detail=[team,config.subtitle,config.careerSpan].filter(Boolean).join(' · ');
 if(detail)type(detail.toUpperCase(),textX,lineY-ns*.86-12,side?24:29,'white',textWidth);
 type(name,textX,lineY,ns,'white',textWidth,true);
 ctx.restore();ctx.save();if(dim.wide){ctx.translate(864,0);ctx.scale(1056/1080,1056/1080);}
 rect(0,statsY,1080,h-statsY,paper);
 type(String(config.heading||period.label+(config.stageFinal?' · só finais':'')).toUpperCase(),60,statsY+61,42,ink,960,true);
 const colW=960/cols;
 function metric(m,x,y,width,height,large=false){
  if(height<=0)return;
  const legend=config.legendMode==='inline'?m.legend:'',inline=!!(m.scope||legend),weight=({large:1.2,small:.78})[m.weight]||1;
  const labelSize=Math.min(25,height*(inline?.15:.19)),size=Math.min(large?140:98,height*(inline?.30:.57)*weight);
  // A fonte do card não tem o "º".
  const ordinal=/^(\d+)º$/.exec(m.value);
  if(ordinal){type(ordinal[1],x,y+size,size,ink,width,true);const w=ctx.measureText(ordinal[1]).width;type('º',x+w+4,y+size*.72,size*.55,ink,width);}
  else type(m.value,x,y+size,size,ink,width,true);
  if(config.numbersOnly&&!inline)return;
  const labelY=y+size+labelSize*1.2;
  type(String(m.label).toUpperCase(),x,labelY,labelSize,muted,width);
  if(inline){
   let available=Math.max(0,y+height-labelY-9),cy=labelY+5;
   if(m.scope){const fit=fitCardLegend(m.scope,width,legend?available*.55:available,'auto',measure,17);ctx.font=fit.size+'px Arial, sans-serif';ctx.fillStyle=muted;fit.lines.forEach((line,i)=>ctx.fillText(line,x,cy+fit.size*(1+i*1.2)));const used=fit.lines.length*fit.size*1.2+3;cy+=used;available=Math.max(0,available-used);truncated=truncated||fit.truncated;}
   if(legend)caption(legend,x,cy,width,available);
  }
 }
 if(featured.length){const fw=960/featured.length;featured.forEach((m,i)=>metric(m,60+i*fw,gridTop,fw-20,highlightH,true));}
 rest.forEach((m,i)=>{
  const x=60+(i%cols)*colW,y=gridTop+highlightH+Math.floor(i/cols)*rowH;
  metric(m,x,y,colW-20,rowH);
  if(config.separators&&i%cols===0&&i+cols<rest.length)rect(60,y+rowH-3,960,1,darkPanel?'#ffffff28':'#10161c22');
 });
 let hiddenRows=0;
 if(table&&tableSpace>70){
  const columns=table.columns.filter(([id])=>table.rows.some(x=>x[id]!=null)),y0=tableTop+6,head=30,room=tableSpace-head-10;
  // Nunca corta entre a competição e a linha da final dela.
  let rows=table.rows;const fits=Math.max(1,Math.floor(room/33));
  if(rows.length>fits){let cut=fits;while(cut>1&&rows[cut]?.sub)cut--;hiddenRows=rows.slice(cut).filter(x=>!x.sub).length;rows=rows.slice(0,cut);}
  const rh=Math.min(84,room/rows.length),right=1020,cw=Math.min(112,560/Math.max(1,columns.length)),nameW=960-cw*columns.length-12,big=rh>=46;
  const cell=(value,x,y,size,color)=>{ctx.font='bold '+size+'px Arial, sans-serif';const w=Math.min(cw-10,ctx.measureText(value).width);type(value,x-w,y,size,color,cw-10);};
  type(config.stageFinal?'COMPETIÇÃO · SÓ FINAIS':'COMPETIÇÃO',60,y0+20,17,muted,nameW);
  columns.forEach(([,,label],i)=>cell(label,right-(columns.length-1-i)*cw,y0+20,17,muted));
  const logoFor=new Map();for(const x of rows)if(!x.sub)logoFor.set(x,window.cffResolveTournamentLogo?.(x.event)||'');
  const images=new Map(await Promise.all([...new Set(logoFor.values())].filter(Boolean).map(async src=>[src,await cardImage(src)])));
  rows.forEach((x,i)=>{
   const y=y0+head+i*rh,mid=y+rh/2,size=Math.round(Math.min(x.sub?22:27,rh*(x.sub?.42:.5)));
   if(!x.sub)rect(60,y,960,1,darkPanel?'#ffffff30':'#10161c26');
   const logoSize=Math.min(46,rh*.78),tx=60+logoSize+14,logo=x.sub?null:images.get(logoFor.get(x));
   if(logo){const k=Math.min(logoSize/logo.naturalWidth,logoSize/logo.naturalHeight),w=logo.naturalWidth*k,hh=logo.naturalHeight*k;if(blendsIn(logo,darkPanel)){ctx.fillStyle=darkPanel?'#f2f0e7':'#10161c';ctx.beginPath();ctx.roundRect(56,mid-logoSize/2-4,logoSize+8,logoSize+8,8);ctx.fill();}ctx.drawImage(logo,60+(logoSize-w)/2,mid-hh/2,w,hh);}
   const under=x.sub||!big?'':[x.team,x.note].filter(Boolean).join(' · ');
   if(under){type(x.name,tx,mid-1,Math.min(24,size),ink,nameW-logoSize-14);type(under.toUpperCase(),tx,mid+19,15,muted,nameW-logoSize-14);}
   else type(x.name,tx,mid+size*.35,Math.min(24,size),x.sub?muted:ink,nameW-logoSize-14);
   columns.forEach(([id],c)=>{
    const v=x[id],text=id==='place'?(v&&(big||!x.note)?v:x.sub?'':'—'):v==null?'—':id==='avg'?v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):id==='damage'&&config.compactDamage?compactDamage(v):number(v);
    if(text)cell(text,right-(columns.length-1-c)*cw,mid+size*.35,size,x.sub?muted:ink);
   });
  });
 }else if(table)hiddenRows=table.rows.filter(x=>!x.sub).length;
 if(footerItems.length){
  type('CONQUISTAS E REGISTROS',60,footTop+23,20,ink,960);
  caption(footerItems.join(config.footerGroup||config.legendFormat==='vertical'?'\n':' · '),60,footTop+31,960,footSpace-33);
 }
 if(config.footer)type(config.footer,60,footer-44,19,muted,960);
 // Branding is mandatory in every footer, with contrast and safe margins.
 const brand='centralfreefire.com.br',footerMode=config.footerMode||'normal';
 const text=footerMode==='period'?period.label+' · '+brand:footerMode==='source'?'Fonte: acervo · '+brand:footerMode==='normal'&&period.partial?'Dados disponíveis no acervo · '+brand:brand;
 if(footerMode==='bar'){rect(0,footer-29,1080,44,'#10161c');type(brand,60,footer,22,'#ffffff',960);}
 else if(footerMode==='center'||footerMode==='right'){ctx.font='bold 22px Arial, sans-serif';const tw=ctx.measureText(brand).width;type(brand,footerMode==='center'?(1080-tw)/2:1020-tw,footer,22,muted,960);}
 else type(text,60,footer,22,muted,960);
 ctx.restore();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Não foi possível exportar.');
 return {blob,panelY:statsY,warning:layout.warning||truncated,truncated,hiddenRows,filename:p.id+'-'+period.label.replace(/[^a-z0-9]+/gi,'-')+'-'+(config.format||(story?'story':'feed'))+'.png'};
}
/* ---- Comparação: até quatro jogadores no mesmo card ---- */
const COMPARE_LIMIT=4;
const COMPARE_LOWER=new Set(['annualRank','bestPlacement','historicalRank','editionRankKills','editionRankMatches','editionRankAvg','teamPlacement']);
const COMPARE_NEUTRAL=new Set(['custom','bestMap','debut','teams']);
function compareNumber(value){
 const m=/^([+-]?)#?(\d[\d.]*(?:,\d+)?)º?$/.exec(String(value??'').trim());
 return m?Number((m[1]==='-'?'-':'')+m[2].replace(/\./g,'').replace(',','.')):null;
}
/* Quem leva cada indicador. Empate destaca os empatados; todos iguais, ninguém. */
function compareWinners(id,values){
 if(COMPARE_NEUTRAL.has(id))return values.map(()=>false);
 const nums=values.map(compareNumber),known=nums.filter(n=>n!==null);
 if(known.length<2)return values.map(()=>false);
 const best=COMPARE_LOWER.has(id)?Math.min(...known):Math.max(...known);
 return known.every(n=>n===best)?values.map(()=>false):nums.map(n=>n===best);
}
/* Cada formato tem um encaixe próprio:
   em pé com 2, duelo com o nome do dado no meio; em pé com 3 ou 4, colunas com o dado em cima;
   deitado com 2, painel entre as fotos; deitado com 3 ou 4, tabela com os dados à esquerda. */
function compareLayout(count,rows,format='feed',{footer=false}={}){
 const f=CARD_FORMATS[format]||CARD_FORMATS.feed,W=f.w,H=f.h,wide=W>H,story=format==='story',bottom=story?H-118:H-40;
 const mode=wide?(count===2?'sides':'grid'):count===2?'duel':'columns',foot=footer?78:48,n=Math.max(1,rows);
 if(mode==='sides'){
  const side=530,top=150,rowH=Math.min(120,(bottom-foot-top)/n);
  return {mode,W,H,bottom,photos:[[0,0,side,H],[W-side,0,side,H]],panel:[side,0,W-side*2,H],headY:86,top:top+Math.max(0,(bottom-foot-top-rowH*n)/2),rowH,centers:[side+165,W-side-165],label:W/2,labelW:300,valueW:230,dense:rowH<54};
 }
 const wanted=mode==='duel'?104:mode==='columns'?116:84,head=wide?22:92,left=mode==='grid'?430:0;
 const room=bottom-foot-H*(wide?.36:story?.34:.33)-head,rowH=Math.min(wanted,room/n),panelY=bottom-foot-head-rowH*n,colW=(W-left)/count;
 const cap=H*(wide?.46:story?.42:.5),y0=Math.min(panelY,cap),grown=Math.min(wanted*(wide?1.5:2),(bottom-foot-head-y0)/n),y=Math.min(H*.6,bottom-foot-head-grown*n);
 return {mode,W,H,bottom,photos:Array.from({length:count},(_,i)=>[left+i*colW,0,colW,y]),panel:[0,y,W,H-y],headY:y+62,top:y+head,rowH:grown,
  centers:mode==='duel'?[W*.19,W*.81]:Array.from({length:count},(_,i)=>left+(i+.5)*colW),label:mode==='grid'?60:W/2,labelW:mode==='duel'?W*.32:mode==='grid'?left-80:W-120,valueW:mode==='duel'?W*.3:colW-28,left,dense:grown<(mode==='columns'?70:54)};
}
async function createCompareCard(people,rows,period,config){
 const format=CARD_FORMATS[config.format]?config.format:'feed',x=compareLayout(people.length,rows.length,format,{footer:!!config.footer});
 const canvas=document.createElement('canvas');canvas.width=x.W;canvas.height=x.H;const ctx=canvas.getContext('2d'),story=format==='story';
 await cardFont();
 const paper=config.paper||'#f2f0e7',rgb=paper.slice(1).match(/../g)?.map(v=>parseInt(v,16)),dark=rgb?.length===3&&rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<140;
 const ink=dark?'#f4f7fa':'#10161c',muted=dark?'#c0cbd3':'#46515b',bg=config.background||'#10161c';
 const face=(size,display)=>(display?'':'bold ')+size+'px '+(display?'ProfileDisplay, Impact, sans-serif':'Arial, sans-serif');
 const wide=(value,size,display)=>{ctx.font=face(size,display);return ctx.measureText(String(value)).width;};
 const fit=(value,size,max,display)=>{const w=wide(value,size,display);return w>max?Math.max(1,Math.floor(size*max/w)):size;};
 // Escreve centralizado em cx; a fonte do card não tem o "º".
 function centered(value,cx,y,size,color,max,display=false){
  value=String(value??'');if(!value)return 0;
  const ordinal=display&&/^(\d+)º$/.exec(value);size=fit(ordinal?ordinal[1]:value,size,max,display);
  const w=wide(ordinal?ordinal[1]:value,size,display);ctx.fillStyle=color;ctx.fillText(ordinal?ordinal[1]:value,cx-w/2,y);
  if(ordinal){ctx.font=face(size*.5,false);ctx.fillText('º',cx+w/2+3,y-size*.3);}
  return w;
 }
 const accents=people.map(o=>o.color||teamColor(o.team));
 ctx.fillStyle=bg;ctx.fillRect(0,0,x.W,x.H);
 const photos=config.photoSize==='none'?[]:await Promise.all(people.map(async o=>await portraitImage(o.photo)||await portraitImage('/silhueta.webp')));
 const logos=config.teamLogo?await Promise.all(people.map(o=>o.team?cardImage(window.cffResolveTeamLogo?.(o.team)):null)):[];
 const nameMax=Math.min(...x.photos.map(b=>b[2]))-30,nameBase=Math.min(x.mode==='sides'?120:people.length===2?118:people.length===3?84:68,x.photos[0][3]*.21);
 // Um tamanho só para todos os nomes, senão o nick curto parece mais importante.
 const names=people.map(o=>String(o.name).toUpperCase()),nameSize=Math.max(24,Math.min(...names.map(n=>fit(n,nameBase,nameMax,true))));
 const fade=Math.max(0,Math.min(100,Number(config.fade??100)))/100;
 x.photos.forEach(([bx,by,bw,bh],i)=>{
  ctx.save();ctx.beginPath();ctx.rect(bx,by,bw,bh);ctx.clip();
  const glow=ctx.createLinearGradient(bx,by+bh,bx+bw,by);glow.addColorStop(0,bg);glow.addColorStop(1,accents[i]);ctx.fillStyle=glow;ctx.fillRect(bx,by,bw,bh);
  const photo=photos[i],crop=x.mode==='sides'?1.75:(people.length===2?1.3:people.length===3?1.75:2.1)*(story?1.25:1),head=story?150:x.mode==='sides'?130:70;
  if(photo){
   const scale=Math.min(bw*crop/photo.naturalWidth,Math.max(120,bh-head)/photo.naturalHeight)*(i===0?(Number(config.scale)||100)/100:1),w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;
   ctx.drawImage(photo,bx+(bw-w)/2+(i===0?Number(config.x||0)*4:0),by+bh-h+(i===0?Number(config.y||0)*4:0),w,h);
  }
  // O nome sempre precisa de fundo escuro, mesmo com o degradê desligado.
  const depth=bh*(.3+.22*fade),shade=ctx.createLinearGradient(0,by+bh-depth,0,by+bh);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(.75,'rgba(8,12,17,.82)');shade.addColorStop(1,'rgba(8,12,17,.95)');ctx.fillStyle=shade;ctx.fillRect(bx,by+bh-depth,bw,depth);
  if(i&&x.mode!=='sides'){ctx.fillStyle='#ffffff40';ctx.fillRect(bx,by,2,bh);}
  const base=by+bh-(x.mode==='sides'?56:26),cx=bx+bw/2;
  centered(names[i],cx,base,nameSize,'#ffffff',nameMax,true);
  const team=String(o_team(people[i])).toUpperCase();if(team)centered(team,cx,base-nameSize*.86-8,people.length===2?25:19,'#e4ecf1',bw-34);
  const logo=logos[i];if(logo){const max=people.length===2?74:54,k=Math.min(max/logo.naturalWidth,max/logo.naturalHeight),w=logo.naturalWidth*k,h=logo.naturalHeight*k;ctx.drawImage(logo,bx+bw-w-18,by+(story?165:x.mode==='sides'?24:62),w,h);}
  ctx.restore();
 });
 function o_team(o){return o.team||'';}
 const left=(value,px,y,size,color,max,display=false)=>{size=fit(value,size,max,display);ctx.font=face(size,display);ctx.fillStyle=color;ctx.fillText(value,px,y);};
 const heading=String(config.heading||period.label+(config.stageFinal?' · só finais':'')).toUpperCase(),[px,py,pw,ph]=x.panel;
 ctx.fillStyle=paper;ctx.fillRect(px,py,pw,ph);
 if(x.mode==='grid'){
  left('CENTRAL FREE FIRE',60,66,26,'#ffffff',x.left-80);
  left('COMPARAÇÃO',60,py-(config.subtitle?104:72),64,'#ffffff',x.left-80,true);left(heading,60,py-(config.subtitle?64:32),27,'#e4ecf1',x.left-80);
  if(config.subtitle)left(config.subtitle,60,py-30,21,'#c0cbd3',x.left-80);
 }else if(x.mode==='sides'){
  centered(heading,x.W/2,x.headY,50,ink,pw-60,true);centered(config.subtitle||'CENTRAL FREE FIRE',x.W/2,x.headY+38,22,muted,pw-60);
 }else{
  ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=12;centered('CENTRAL FREE FIRE',x.W/2,story?144:52,story?30:25,'#ffffff',x.W-120);ctx.shadowBlur=0;
  centered(heading,x.W/2,x.headY,44,ink,x.W-120,true);if(config.subtitle)centered(config.subtitle,x.W/2,x.headY+25,20,muted,x.W-120);
 }
 if(x.mode==='duel'){ctx.fillStyle=paper;ctx.beginPath();ctx.arc(x.W/2,py-70,40,0,Math.PI*2);ctx.fill();centered('VS',x.W/2,py-55,42,ink,64,true);}
 rows.forEach((row,r)=>{
  const y=x.top+r*x.rowH,mid=y+x.rowH/2,stacked=x.mode==='columns',winners=config.best===false?[]:compareWinners(row.id,row.raw||row.values);
  const labelSize=stacked?Math.min(26,x.rowH*.2):Math.min(28,x.rowH*.3),size=Math.min(stacked?92:x.mode==='grid'?70:100,x.rowH*(stacked?.48:.66)),baseline=stacked?y+labelSize+18+size*.86:mid+size*.36;
  ctx.fillStyle=dark?'#ffffff28':'#10161c22';if(r||x.mode==='sides')ctx.fillRect(px+44,y,pw-88,1);
  const label=String(row.label).toUpperCase();
  if(x.mode==='grid')left(label,x.label,mid+labelSize*.36,labelSize,muted,x.labelW);
  else centered(label,x.label,stacked?y+labelSize+8:mid+labelSize*.36,labelSize,muted,x.labelW);
  const scale=Math.min(...row.values.map(v=>fit(/^\d+º$/.test(v)?v.slice(0,-1):v,size,x.valueW-22,true)));
  row.values.forEach((value,i)=>{
   const w=wide(/^\d+º$/.test(value)?value.slice(0,-1):value,scale,true);
   if(winners[i]){
    const pad=16,extra=/^\d+º$/.test(value)?scale*.3:0,h=scale*1.02,bw=w+extra+pad*2;
    ctx.fillStyle=dark?'#f2f0e7':'#10161c';ctx.beginPath();ctx.roundRect(x.centers[i]-w/2-pad,baseline-scale*.72-(h-scale*.72)/2,bw,h,10);ctx.fill();
   }
   centered(value,x.centers[i],baseline,scale,winners[i]?(dark?'#10161c':'#ffffff'):ink,x.valueW,true);
  });
 });
 const brand='centralfreefire.com.br';
 if(x.mode==='grid'){if(config.footer)left(config.footer,60,x.bottom-28,19,muted,x.W-120);left(brand,60,x.bottom,22,muted,x.W-120);}
 else{const cx=x.W/2,max=pw-80;if(config.footer)centered(config.footer,cx,x.bottom-30,19,muted,max);centered(brand,cx,x.bottom,22,muted,max);}
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Não foi possível exportar.');
 return {blob,warning:x.dense,truncated:false,hiddenRows:0,filename:people.map(o=>o.id).join('-x-').slice(0,120)+'-'+period.label.replace(/[^a-z0-9]+/gi,'-')+'-'+format+'.png'};
}
/* Resumo em uma foto: um bloco por competição, uma linha por jogador e os dados nas colunas. */
function summaryLayout(count,blocks,format='feed'){
 const f=CARD_FORMATS[format]||CARD_FORMATS.feed,W=f.w,H=f.h,wide=W>H,story=format==='story',bottom=story?H-118:H-34,cols=wide?(blocks>6?3:2):1;
 const top=wide?250:story?430:Math.round(H*.2),start=top+(wide?66:74),room=bottom-44-start,per=Math.ceil(blocks/cols);
 let shown=per,row=0,head=0;
 for(;shown>0;shown--){row=Math.min(wide?46:44,(room-shown*12)/(shown*(count+1.15)));if(row>=18)break;}
 shown=Math.max(1,shown);head=row*1.15;
 return {W,H,wide,story,bottom,top,start,cols,per:shown,row,head,gap:12,colW:(W-120-(cols-1)*50)/cols,hidden:Math.max(0,blocks-shown*cols)};
}
/* Cor de cada jogador: a escolhida, a da equipe ou, se repetir a de outro, uma cor livre. */
const SPARE_COLORS=['#e0483b','#2c8ecf','#e8a21a','#7b4fd0','#2fa36b','#d84c93'];
function comparisonColors(people){
 const rgb=c=>/^#[\da-f]{6}$/i.test(c||'')?c.slice(1).match(/../g).map(v=>parseInt(v,16)):null;
 const close=(a,b)=>{const x=rgb(a),y=rgb(b);return x&&y?Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])<35:a===b;};
 const out=people.map(o=>o.color||null);
 people.forEach((o,i)=>{if(out[i])return;const own=teamColor(o.team),taken=out.filter(Boolean),free=c=>!taken.some(t=>close(c,t));out[i]=free(own)?own:SPARE_COLORS.find(free)||own;});
 return out;
}
async function cardBoard(W,H,config){
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');
 await cardFont();
 const paper=config.paper||'#f2f0e7',rgb=paper.slice(1).match(/../g)?.map(v=>parseInt(v,16)),dark=rgb?.length===3&&rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<140;
 const ink=dark?'#f4f7fa':'#10161c',muted=dark?'#c0cbd3':'#46515b',bg=config.background||'#10161c';
 const text=(value,px,y,size,color,max,{align='left',display=false}={})=>{value=String(value??'');if(!value)return;const face=n=>(display?'':'bold ')+n+'px '+(display?'ProfileDisplay, Impact, sans-serif':'Arial, sans-serif');ctx.font=face(size);let w=ctx.measureText(value).width;if(w>max){size=Math.max(1,Math.floor(size*max/w));ctx.font=face(size);w=ctx.measureText(value).width;}ctx.fillStyle=color;ctx.fillText(value,align==='right'?px-w:align==='center'?px-w/2:px,y);return w;};
 return {canvas,ctx,paper,dark,ink,muted,bg,text};
}
async function createSummaryCard(people,blocks,columns,period,config){
 const format=CARD_FORMATS[config.format]?config.format:'feed',x=summaryLayout(people.length,blocks.length,format);
 const {canvas,ctx,paper,dark,ink,muted,bg,text}=await cardBoard(x.W,x.H,config);
 ctx.fillStyle=paper;ctx.fillRect(0,0,x.W,x.H);
 const accents=people.map(o=>o.color||teamColor(o.team)),cw=x.W/people.length;
 const photos=config.photoSize==='none'?[]:await Promise.all(people.map(async o=>await portraitImage(o.photo)||await portraitImage('/silhueta.webp')));
 people.forEach((o,i)=>{
  ctx.save();ctx.beginPath();ctx.rect(i*cw,0,cw,x.top);ctx.clip();
  const glow=ctx.createLinearGradient(i*cw,x.top,(i+1)*cw,0);glow.addColorStop(0,bg);glow.addColorStop(1,accents[i]);ctx.fillStyle=glow;ctx.fillRect(i*cw,0,cw,x.top);
  const photo=photos[i];if(photo){const k=Math.min(cw*1.6/photo.naturalWidth,(x.top-(x.story?150:26))/photo.naturalHeight),w=photo.naturalWidth*k,h=photo.naturalHeight*k;ctx.drawImage(photo,i*cw+(cw-w)/2,x.top-h,w,h);}
  const shade=ctx.createLinearGradient(0,x.top*.5,0,x.top);shade.addColorStop(0,'rgba(8,12,17,0)');shade.addColorStop(.8,'rgba(8,12,17,.9)');ctx.fillStyle=shade;ctx.fillRect(i*cw,x.top*.5,cw,x.top*.5);
  if(i){ctx.fillStyle='#ffffff40';ctx.fillRect(i*cw,0,2,x.top);}
  text(String(o.name).toUpperCase(),i*cw+cw/2,x.top-18,people.length>2?48:62,'#ffffff',cw-24,{align:'center',display:true});
  ctx.restore();
 });
 ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=12;text('CENTRAL FREE FIRE',x.W/2,x.story?144:38,x.story?30:22,'#ffffff',x.W-120,{align:'center'});ctx.shadowBlur=0;
 text(String(config.heading||period.label+(config.stageFinal?' · só finais':'')).toUpperCase(),60,x.top+52,40,ink,x.W-120,{display:true});
 const logos=await Promise.all(blocks.map(b=>b.event?cardImage(window.cffResolveTournamentLogo?.(b.event)||''):null));
 const used=columns.filter(([id])=>blocks.some(b=>b.rows.some(v=>v?.[id]!=null))),shown=blocks.slice(0,x.per*x.cols),nameW=x.colW*(x.wide?.3:.31),step=(x.colW-nameW)/Math.max(1,used.length);
 const show=(id,v)=>v==null?'—':id==='place'?v:['avg','assistsAvg'].includes(id)?v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):id==='damageAvg'?number(Math.round(v)):id==='damage'&&config.compactDamage?compactDamage(v):number(v);
 shown.forEach((b,n)=>{
  const left=60+Math.floor(n/x.per)*(x.colW+50),y=x.start+(n%x.per)*(x.head+people.length*x.row+x.gap),mid=y+x.head/2,size=Math.min(25,x.head*.58),logo=logos[n];
  ctx.fillStyle=dark?'#ffffff1c':'#10161c12';ctx.beginPath();ctx.roundRect(left-12,y,x.colW+24,x.head,7);ctx.fill();
  let tx=left;if(logo){const box=x.head*.82,k=Math.min(box/logo.naturalWidth,box/logo.naturalHeight),w=logo.naturalWidth*k,h=logo.naturalHeight*k;if(blendsIn(logo,dark)){ctx.fillStyle=dark?'#f2f0e7':'#10161c';ctx.beginPath();ctx.roundRect(left-2,mid-box/2-1,box+4,box+2,5);ctx.fill();}ctx.drawImage(logo,left+(box-w)/2,mid-h/2,w,h);tx+=box+10;}
  text(b.name,tx,mid+size*.36,size,ink,nameW+step*.25-(tx-left));
  used.forEach(([,,label],c)=>text(label,left+nameW+step*(c+1),mid+size*.3,Math.min(15,size*.72),muted,step-8,{align:'right'}));
  b.rows.forEach((v,i)=>{
   const cy=y+x.head+(i+.5)*x.row,fs=Math.min(25,x.row*.62);
   ctx.fillStyle=accents[i];ctx.fillRect(left,cy-x.row*.3,5,x.row*.6);
   text(people[i].name,left+16,cy+fs*.36,fs,v?ink:muted,nameW-22);
   used.forEach(([id],c)=>{
    const best=config.best!==false&&v?.[id]!=null&&(()=>{const nums=b.rows.map(o=>o?.[id]==null?null:id==='place'?Number.parseInt(o[id],10):o[id]),known=nums.filter(k=>k!==null),top=id==='place'?Math.min(...known):Math.max(...known);return known.length>1&&nums[i]===top&&!known.every(k=>k===top);})();
    const value=show(id,v?.[id]),right=left+nameW+step*(c+1);
    if(best){ctx.font='bold '+fs+'px Arial, sans-serif';const w=Math.min(step-8,ctx.measureText(value).width);ctx.fillStyle=ink;ctx.beginPath();ctx.roundRect(right-w-7,cy-fs*.62,w+14,fs*1.24,5);ctx.fill();}
    if(b.event||id!=='place')text(value,right,cy+fs*.36,fs,best?paper:v?.[id]==null?muted:ink,step-8,{align:'right'});
   });
  });
 });
 text([config.footer,'centralfreefire.com.br'].filter(Boolean).join(' · '),x.W/2,x.bottom,20,muted,x.W-120,{align:'center'});
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Não foi possível exportar.');
 return {blob,warning:false,truncated:false,hiddenRows:x.hidden,filename:people.map(o=>o.id).join('-x-').slice(0,110)+'-resumo-'+format+'.png'};
}
// Nomes curtos para caber na faixa sem encolher a letra.
const DATA_LABELS={bestEdition:'Melhor edição',assistsAvg:'Assist. / queda',bestPlacement:'Melhor posição',finalAvg:'Média em finais',annualRank:'Ranking do ano',evolution:'Evolução no ano',individual:'Títulos indiv.'};
/* Só os dados em uma foto: uma faixa por jogador, com a foto pequena e todos os números dele. */
function dataLayout(count,metrics,format='feed'){
 const f=CARD_FORMATS[format]||CARD_FORMATS.feed,W=f.w,H=f.h,wide=W>H,story=format==='story',top=wide?130:story?270:150,bottom=story?H-118:H-34,gap=wide?14:18;
 const cols=wide?(metrics>5?Math.min(8,Math.ceil(metrics/2)):metrics):metrics===4?2:evenColumns(metrics),lines=Math.ceil(metrics/cols),left=wide?290:230,band=(bottom-48-top-gap*(count-1))/count;
 return {W,H,wide,story,top,bottom,gap,cols,lines,left,band,cellW:(W-80-left-36)/cols,cellH:(band-24)/lines};
}
async function createDataCard(people,metrics,period,config){
 const format=CARD_FORMATS[config.format]?config.format:'feed',x=dataLayout(people.length,metrics.length,format),{canvas,ctx,paper,dark,ink,muted,bg,text}=await cardBoard(x.W,x.H,config);
 ctx.fillStyle=paper;ctx.fillRect(0,0,x.W,x.H);
 text(String(config.heading||period.label+(config.stageFinal?' · só finais':'')).toUpperCase(),40,x.top-34,x.story?78:66,ink,x.W-420,{display:true});
 text('CENTRAL FREE FIRE',x.W-40,x.top-38,24,muted,330,{align:'right'});
 const photos=config.photoSize==='none'?[]:await Promise.all(people.map(async o=>await portraitImage(o.photo)||await portraitImage('/silhueta.webp'))),wins=metrics.map(m=>config.best===false?[]:compareWinners(m.id,m.raw));
 people.forEach((o,i)=>{
  const y=x.top+i*(x.band+x.gap),accent=o.color||teamColor(o.team),w=x.W-80;
  ctx.fillStyle=dark?'#ffffff14':'#10161c0d';ctx.beginPath();ctx.roundRect(40,y,w,x.band,16);ctx.fill();
  ctx.save();ctx.beginPath();ctx.roundRect(40,y,x.left,x.band,[16,0,0,16]);ctx.clip();
  const glow=ctx.createLinearGradient(40,y+x.band,40+x.left,y);glow.addColorStop(0,bg);glow.addColorStop(1,accent);ctx.fillStyle=glow;ctx.fillRect(40,y,x.left,x.band);
  const photo=photos[i];if(photo){const k=Math.min(x.left*(x.band>350?2.3:1.5)/photo.naturalWidth,(x.band-14)/photo.naturalHeight),pw=photo.naturalWidth*k,ph=photo.naturalHeight*k;ctx.drawImage(photo,40+(x.left-pw)/2,y+x.band-ph,pw,ph);}
  const shade=ctx.createLinearGradient(0,y+x.band*.45,0,y+x.band);shade.addColorStop(0,'rgba(8,12,17,0)');shade.addColorStop(.75,'rgba(8,12,17,.9)');ctx.fillStyle=shade;ctx.fillRect(40,y+x.band*.45,x.left,x.band*.55+1);
  text(String(o.name).toUpperCase(),40+x.left/2,y+x.band-16,52,'#ffffff',x.left-24,{align:'center',display:true});
  if(o.team&&x.band>150)text(String(o.team).toUpperCase(),40+x.left/2,y+x.band-66,17,'#e8eef2',x.left-24,{align:'center'});
  ctx.restore();
  metrics.forEach((m,n)=>{
   const cx=40+x.left+24+(n%x.cols)*x.cellW,cy=y+12+Math.floor(n/x.cols)*x.cellH,size=Math.min(112,x.cellH*.56),label=Math.min(27,Math.max(13,x.cellH*.21)),base=cy+(x.cellH-size-label)/2+size*.86,value=String(m.values[i]);
   if(wins[n][i]){ctx.font=size+'px ProfileDisplay, Impact, sans-serif';const vw=Math.min(x.cellW-20,ctx.measureText(value).width);ctx.fillStyle=ink;ctx.beginPath();ctx.roundRect(cx-8,base-size*.87,vw+16,size*1.02,7);ctx.fill();}
   text(value,cx,base,size,wins[n][i]?paper:value==='—'?muted:ink,x.cellW-20,{display:true});
   text(m.label.toUpperCase(),cx,base+size*.18+label,label,muted,x.cellW-14);
  });
 });
 text([config.footer,'centralfreefire.com.br'].filter(Boolean).join(' · '),x.W/2,x.bottom,20,muted,x.W-80,{align:'center'});
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Não foi possível exportar.');
 return {blob,warning:x.cellH<43,truncated:false,hiddenRows:0,filename:people.map(o=>o.id).join('-x-').slice(0,110)+'-dados-'+format+'.png'};
}
/* ZIP sem compressão: PNG já é comprimido. */
function cardZip(files){
 const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;}),parts=[],central=[];let offset=0;
 const now=new Date(),time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1,date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
 for(const {name,bytes} of files){
  let crc=0xffffffff;for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
  const label=new TextEncoder().encode(name),head=new DataView(new ArrayBuffer(30)),dir=new DataView(new ArrayBuffer(46));
  const shared=(v,at)=>{v.setUint16(at,20,true);v.setUint16(at+2,0x0800,true);v.setUint16(at+6,time,true);v.setUint16(at+8,date,true);v.setUint32(at+10,crc,true);v.setUint32(at+14,bytes.length,true);v.setUint32(at+18,bytes.length,true);v.setUint16(at+22,label.length,true);};
  head.setUint32(0,0x04034b50,true);shared(head,4);dir.setUint32(0,0x02014b50,true);dir.setUint16(4,20,true);shared(dir,6);dir.setUint32(42,offset,true);
  parts.push(new Uint8Array(head.buffer),label,bytes);central.push(new Uint8Array(dir.buffer),label);offset+=30+label.length+bytes.length;
 }
 const size=central.reduce((n,c)=>n+c.length,0),end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
 return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:'application/zip'});
}
const COMPARE_MODES=[['carousel','Temporada + card de cada jogador (carrossel)'],['summary','Resumo por competição (uma foto)'],['season','Só a temporada (uma foto)'],['averages','Só as médias (uma foto)'],['data','Só os dados de todos (uma foto)']];
// O que o resumo consegue separar por competição.
const SUMMARY_COLUMNS=[...COMP_COLUMNS.slice(0,5),['damageAvg','Dano / queda','DANO/Q'],COMP_COLUMNS[5],['assistsAvg','Assistências / queda','ASSIST/Q']];
/* ---- Troca de jogador levando o estilo do card ---- */
const CARRY_KEY='cff:card-carry';
function takeCarry(ids){
 try{const x=JSON.parse(sessionStorage.getItem(CARRY_KEY)||'null');sessionStorage.removeItem(CARRY_KEY);return x&&ids.includes(x.id)&&Date.now()-x.at<300000&&x.model?.settings&&Array.isArray(x.model.metrics)?x:null;}catch{return null;}
}
// Coalesce quick edits and discard stale asynchronous renders.
function cardPreviewQueue(render,{delay=160,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let timer=null,version=0;
 function cancel(){version++;if(timer!==null){clearTimer(timer);timer=null;}return version;}
 function schedule(immediate=false){const token=cancel();if(immediate)render(token);else timer=setTimer(()=>{timer=null;if(token===version)render(token)},delay);return token;}
 return {schedule,cancel,current:token=>token===version};
}
const CARD_MODEL_KEY='cff:card-models:v1';
function cardModels(){try{const x=JSON.parse(localStorage.getItem(CARD_MODEL_KEY)||'[]');return Array.isArray(x)?x.filter(m=>m&&typeof m.name==='string'&&m.settings&&Array.isArray(m.metrics)).slice(0,20):[]}catch{return []}}
function share(parent,p,{standalone=false}={}){
 const fields=CARD_METRICS.map(([id,label],i)=>'<div class="pi-card-metric" data-card-metric="'+id+'"><input type="checkbox" aria-label="Exibir '+safe(label)+'" '+(i<3?'checked':'')+'><span class="pi-card-simple-name">'+safe(label)+'</span><span class="pi-card-simple-value" data-card-simple-value>—</span><input class="pi-card-advanced" data-card-label aria-label="Rótulo de '+safe(label)+'" maxlength="45" value="'+safe(label)+'"><input class="pi-card-advanced" data-card-value aria-label="Valor de '+safe(label)+'" maxlength="24" placeholder="Auto"><button class="pi-card-advanced" type="button" data-card-up aria-label="Subir '+safe(label)+'">↑</button><button class="pi-card-advanced" type="button" data-card-down aria-label="Descer '+safe(label)+'">↓</button><button class="pi-card-scope-toggle" type="button" data-card-scope-toggle aria-label="Selecionar edições de '+safe(label)+'" aria-expanded="false" title="Selecionar edições">⋯</button><div class="pi-card-scope" data-card-scope hidden><small data-card-scope-summary></small><div class="pi-card-scope-actions"><button type="button" data-card-scope-all>Todas</button><button type="button" data-card-scope-none>Limpar</button><button type="button" data-card-scope-copy>Aplicar aos marcados</button></div><div data-card-scope-options></div></div><div class="pi-card-legend-row pi-card-advanced" hidden><label>Legenda <textarea data-card-legend maxlength="1000" rows="3" placeholder="Automática"></textarea></label><small data-card-legend-original></small><span><button type="button" data-card-edit-legend>Editar automática</button><button type="button" data-card-restore-legend>Restaurar</button></span><span><input type="checkbox" data-card-no-legend> Ocultar legenda</span><span>Peso do indicador <select data-card-weight><option value="normal">Médio</option><option value="large">Grande</option><option value="small">Pequeno</option></select></span></div></div>').join('');
 const detail=(label,body,open=false)=>'<details class="pi-card-metrics" '+(open?'open':'')+'><summary>'+label+'</summary><div class="pi-card-detail">'+body+'</div></details>';
 const select=(key,items)=>'<select data-card-'+key+'>'+items.map(([v,t])=>'<option value="'+safe(v)+'">'+safe(t)+'</option>').join('')+'</select>';
 const range=(key,label,min,max,val)=>'<label>'+label+' <output data-card-output="'+key+'">'+val+'</output><input type="range" data-card-'+key+' min="'+min+'" max="'+max+'" value="'+val+'"></label>';
 const check=(key,label,on=false)=>'<label class="pi-card-check"><input type="checkbox" data-card-'+key+(on?' checked':'')+'> '+label+'</label>';
 const textInput=(key,label,max,placeholder='')=>'<label>'+label+'<input data-card-'+key+' maxlength="'+max+'" placeholder="'+safe(placeholder)+'"></label>';
 const modeHtml='<div class="pi-card-mode" role="group" aria-label="Modo de edição"><button type="button" data-card-edit-mode="simple" aria-pressed="true">Simples</button><button type="button" data-card-edit-mode="advanced" aria-pressed="false">Avançado</button></div><small class="pi-card-mode-help" data-card-mode-help>Escolha o estilo e marque os dados que quer na arte.</small>';
 const configHtml=modeHtml+detail('Modelos', '<label>Modelo por objetivo'+select('preset',[['','Personalizado'],...Object.entries(CARD_PRESETS).map(([k,v])=>[k,v.label])])+'</label><div class="pi-card-ask" data-card-preset-ask role="group" aria-label="Trocar de modelo" hidden></div><button type="button" data-card-smart>Montar card automaticamente</button><label>Meus modelos<select data-card-model><option value="">Selecionar</option></select></label>'+textInput('model-name','Nome do modelo',45,'Ex.: Lendas da LBFF')+'<div class="pi-card-actions"><button type="button" data-card-save-model>Salvar modelo</button><button type="button" data-card-delete-model>Excluir</button></div><small>Os modelos ficam neste navegador e reaproveitam os dados automáticos de cada jogador.</small>',true)
 +detail('Informações','<label>Período<select data-card-period>'+cardPeriods(p).map(r=>'<option value="'+safe(r.label)+'">'+safe(r.label)+'</option>').join('')+'</select></label><label>Fases'+select('stage',[['all','Campeonato completo'],['final','Só finais (quando disponível)']])+'</label><small data-card-stage-note hidden></small><label>Formato'+select('format',Object.entries(CARD_FORMATS).map(([k,f])=>[k,f.label]))+'</label><label>Nome no card<input data-card-name maxlength="60" value="'+safe(p.name)+'"></label>'+textInput('heading','Título da seção',50,'Automático')+textInput('subtitle','Subtítulo',70,'Ex.: Lenda do competitivo')+'<label>Período da carreira'+select('span-mode',[['none','Oculto'],['auto','Anos registrados'],['custom','Personalizado']])+'</label><label data-card-span-custom hidden>Período personalizado<input data-card-span maxlength="30"></label><label>Equipe'+select('team',[['auto','Equipe atual (se confirmada)'],['none','Sem equipe'],['period','Equipe da edição'],['custom','Personalizar']])+'</label><label data-card-team-custom hidden>Nome da equipe<input data-card-team-name maxlength="65"></label><small data-card-team-status></small>',true)
 +detail('Desempenho por competição',check('comp-table','Mostrar tabela por competição')+'<div class="pi-card-comp" data-card-comp-box hidden>'+check('comp-final','Mostrar também a linha da final')+'<fieldset><legend>Colunas</legend>'+COMP_COLUMNS.map(([id,label])=>check('col-'+id,label,id!=='assists')).join('')+'</fieldset><fieldset data-card-comp-fieldset><legend>Competições</legend><div class="pi-card-scope-actions"><button type="button" data-card-pick-all>Todas</button><button type="button" data-card-pick-none>Limpar</button></div><div data-card-comp-list></div></fieldset></div>',true)
 +detail('Comparar jogadores','<p>Junte até '+COMPARE_LIMIT+' jogadores no mesmo card. Entram os indicadores marcados e o período escolhido.</p><div class="pi-card-chips" data-card-compare-list></div><label data-card-compare-search>Adicionar jogador<input type="search" data-card-compare-input autocomplete="off" placeholder="Nick atual ou antigo"></label><div class="pi-card-found" data-card-compare-found></div><small data-card-compare-note aria-live="polite"></small><div class="pi-card-comp" data-card-compare-box hidden><label>Modelo da comparação'+select('compare-mode',COMPARE_MODES)+'</label><small data-card-mode-note></small>'+check('compare-best','Destacar o melhor de cada indicador',true)+'<fieldset><legend>Competições na comparação</legend><div class="pi-card-scope-actions"><button type="button" data-card-pick-all>Todas</button><button type="button" data-card-pick-none>Limpar</button></div><div data-card-compare-comps></div><small data-card-pick-note hidden>Nenhuma marcada: o card usa o período inteiro.</small></fieldset></div>',true)
 +detail('Indicadores e conquistas',check('compact-damage','Dano abreviado (312k)',true)+'<p>Marque os indicadores que deseja incluir. Dados indisponíveis aparecem como —.</p><label>Legendas das conquistas'+select('legend-mode',[['none','Sem legendas'],['inline','Abaixo do indicador'],['footer','No rodapé']])+'</label><label class="pi-card-advanced">Organização das conquistas'+select('legend-format',[['vertical','Uma conquista por linha'],['compact','Separadas por ponto'],['text','Texto corrido'],['manual','Manual / texto original']])+'</label><label class="pi-card-advanced">Máximo de linhas'+select('legend-lines',[['auto','Automático (ajustar para caber)'],['1','1 linha'],['2','2 linhas'],['3','3 linhas'],['4','4 linhas']])+'</label>'+check('short-legend','Usar nomes curtos automaticamente')+check('footer-group','Agrupar legendas do rodapé por indicador')+'<small class="pi-card-advanced">Uma conquista por linha separa os títulos automaticamente. Use Enter para editar manualmente. Os valores não mudam.</small><div class="pi-card-metric-head pi-card-advanced"><span></span><span>Rótulo</span><span>Valor</span><span>Ordem</span></div><div data-card-metrics>'+fields+'</div>',true)
 +detail('Foto','<label>Foto só para este card<input type="file" data-card-photo accept="image/png,image/jpeg,image/webp,image/avif"></label><button type="button" data-card-photo-reset>Usar foto do perfil</button>'+ '<label>Tamanho da foto'+select('photo-size',[['auto','Automático'],['large','Grande'],['medium','Média'],['small','Pequena'],['none','Sem foto']])+'</label><label>Posição da foto'+select('photo-position',[['auto','Automática'],['center','Centro'],['left','Esquerda'],['right','Direita']])+'</label>'+range('scale','Escala da foto (%)',50,200,100)+range('x','Posição horizontal',-70,70,0)+range('y','Posição vertical',-70,70,0)+range('fade','Degradê inferior (%)',0,100,100))
 +detail('Aparência','<label>Estilo visual'+select('style',Object.entries(CARD_STYLES).map(([k,v])=>[k,v.label]))+'</label><label>Fundo'+select('background-mode',[['gradient','Degradê diagonal'],['vertical','Degradê vertical'],['horizontal','Degradê horizontal'],['spotlight','Iluminação central'],['split','Duas cores em blocos'],['editorial','Recorte editorial'],['solid','Cor lisa']])+'</label><label class="pi-card-advanced">Imagem de fundo<input type="file" data-card-background-photo accept="image/png,image/jpeg,image/webp,image/avif"></label><button class="pi-card-advanced" type="button" data-card-background-reset>Remover imagem de fundo</button>'+range('background-dim','Escurecer imagem de fundo (%)',0,90,45)+'<label>Cor de destaque'+select('color-mode',[['auto','Automática'],['custom','Personalizar']])+'</label><input type="color" data-card-color value="#208aaa" aria-label="Cor de destaque" hidden><label>Segunda cor do fundo<input type="color" data-card-background value="#10161c"></label><label>Cor do painel<input type="color" data-card-paper value="#f2f0e7"></label>'+range('name-size','Tamanho do nickname',66,180,157)+check('watermark','Nickname em marca d’água',true)+check('crest-watermark','Escudo grande transparente')+check('team-logo','Escudo da equipe')+check('event-logo','Logo da competição')+'<label data-card-event-wrap hidden>Competição do escudo<select data-card-event><option value="">Selecionar</option>'+[...new Set(yearRows(p).map(r=>r.name))].map(n=>'<option value="'+safe(n)+'">'+safe(n)+'</option>').join('')+'</select></label>')
 +detail('Layout','<label>Colunas'+select('columns',[['0','Automático'],['1','1 coluna'],['2','2 colunas'],['3','3 colunas'],['4','4 colunas']])+'</label><label>Destaque principal<select data-card-highlight><option value="">Sem destaque</option>'+CARD_METRICS.map(([id,label])=>'<option value="'+id+'">'+safe(label)+'</option>').join('')+'</select></label><label>Segundo destaque<select data-card-highlight2><option value="">Sem destaque</option>'+CARD_METRICS.map(([id,label])=>'<option value="'+id+'">'+safe(label)+'</option>').join('')+'</select></label>'+check('numbers-only','Modo só números (sem rótulo quando não há legenda)')+check('separators','Mini divisórias entre linhas')+'<label>Rodapé'+select('footer-mode',[['normal','Normal'],['period','Recorte temporal'],['source','Fonte dos dados'],['minimal','Apenas endereço'],['center','Endereço centralizado'],['right','Endereço à direita'],['bar','Faixa de cor']])+'</label>'+textInput('footer','Rodapé personalizado',120,'Opcional')+'<small>O painel se ajusta à quantidade de indicadores. Prefira poucos destaques para preservar a foto.</small>');
 parent.insertAdjacentHTML('beforeend',section('Card do jogador','<div class="pi-controls pi-card-editor" data-edit-mode="simple">'+configHtml+'<button type="button" data-card-reset>Restaurar padrão</button><button type="button" data-card-preview>Ver prévia</button><button type="button" data-card-download disabled>Baixar PNG</button><button type="button" data-card-zip hidden>Baixar todas (ZIP)</button><button type="button" data-card-share hidden>Compartilhar</button></div><div class="pi-card-preview" hidden><img alt="Prévia do card do jogador"><div class="pi-card-slides" data-card-slides role="group" aria-label="Imagens do carrossel" hidden></div></div><p class="pi-card-status" role="status"></p><section class="pi-card-switch" aria-label="Card de outro jogador"><h3>Fazer o card de outro jogador</h3><p>Procure pelo nick. Você escolhe se quer manter o estilo que está usando.</p><input type="search" data-card-switch-input autocomplete="off" aria-label="Procurar outro jogador" placeholder="Nick atual ou antigo"><div class="pi-card-found" data-card-switch-found></div></section>'));
 const panel=parent.lastElementChild;panel.id='player-card';/* Fora do corpo, para a prévia fixa não passar por cima da busca. */panel.append(panel.querySelector('.pi-card-switch'));const $=s=>panel.querySelector(s),get=k=>$('[data-card-'+k+']'),val=k=>get(k).value,on=k=>get(k).checked,period=get('period'),format=get('format'),preview=get('preview'),download=get('download'),shareButton=get('share'),box=$('.pi-card-preview'),image=box.querySelector('img'),status=$('[role=status]'),list=get('metrics'),teamMode=get('team');
 const settingKeys=['compare-best','compare-mode','stage','comp-table','comp-final',...COMP_COLUMNS.map(([id])=>'col-'+id),'compact-damage','format','heading','team','color-mode','color','background','paper','scale','x','y','fade','name-size','watermark','team-logo','event-logo','columns','highlight','legend-mode','span-mode','subtitle','footer','event','style','legend-lines','legend-format','short-legend','footer-group','photo-size','photo-position','background-mode','crest-watermark','highlight2','numbers-only','separators','footer-mode','background-dim'];
 let result=null,url=null,photoURL=null,backgroundURL=null,extra={},extraKey='';let scopes={},compPick=null,rivals=[],slides=[],slide=0,autoColors=new Map(),applied='',lastPreset='',beforeAverages=null;
 const actions=document.createElement('div');actions.className='pi-card-preview-actions';box.append(actions);actions.append(download,get('zip'),shareButton);
 const editor=panel.querySelector('.pi-card-editor'),modeHelp=get('mode-help');
 // Hide advanced controls without resetting their values, even when a model is loaded.
 const advancedKeys=['model-name','save-model','delete-model','name','heading','subtitle','span-mode','span-custom','team-custom','short-legend','footer-group','photo-position','scale','x','y','fade','background-dim','color-mode','color','background','paper','name-size','watermark','crest-watermark','team-logo','event-logo','event-wrap','columns','highlight','highlight2','numbers-only','separators','footer-mode','footer'];
 for(const key of advancedKeys){const control=get(key);if(control)(control.closest('label')||control).classList.add('pi-card-advanced');}
 get('save-model').parentElement.classList.add('pi-card-advanced');
 get('columns').closest('details').classList.add('pi-card-advanced');
 // Style and image choice remain in simple mode; detailed image transformations are advanced.
 function setMode(mode){
  editor.dataset.editMode=mode;
  for(const b of editor.querySelectorAll('[data-card-edit-mode]'))b.setAttribute('aria-pressed',String(b.dataset.cardEditMode===mode));
  modeHelp.textContent=mode==='advanced'?'Edite os textos, as legendas, a foto e a composição.':'Escolha o estilo e marque os dados que quer na arte. Seus ajustes avançados são preservados.';
 }
 for(const b of editor.querySelectorAll('[data-card-edit-mode]'))b.onclick=()=>setMode(b.dataset.cardEditMode);
 setMode('simple');
 const selected=()=>cardPeriods(p).find(r=>r.label===period.value)||cardPeriods(p)[0];
 function syncCardPeriods(){const picked=period.value,choices=cardPeriods(p);period.innerHTML=choices.map(r=>'<option value="'+safe(r.label)+'">'+safe(r.label)+'</option>').join('');period.value=choices.some(r=>r.label===picked)?picked:'Carreira';}
 const team=()=>teamMode.value==='none'?'':teamMode.value==='custom'?val('team-name').trim():teamMode.value==='period'?selected().team||'':confirmedCardTeam(p,career);
 const checkedRows=()=>[...list.children].filter(row=>row.querySelector('input[type=checkbox]').checked);
 const activeIds=()=>checkedRows().map(row=>row.dataset.cardMetric);
 const autoSpan=(rows=selected().rows)=>{const years=(rows||[]).map(r=>r.year).filter(Number.isInteger);return years.length?(Math.min(...years)===Math.max(...years)?String(years[0]):Math.min(...years)+'–'+Math.max(...years)):''};
 /* As competições escolhidas valem para os totais, a tabela e a comparação. */
 const picked=()=>compPick?.length&&(rivals.length||on('comp-table'))?compPick:null;
 function pickContext(base,titles){
  if(!picked())return {period:base,titles};
  const cutout=cardScopedPeriod(base,titles,picked());return {period:{...cutout.period,label:base.label,team:base.team},titles:cutout.titles};
 }
 const scopeKey=()=>JSON.stringify([selected().label,picked(),val('stage'),activeIds().sort().map(id=>[id,scopes[id]??null])]);
 const detailData=()=>{const now=pickContext(selected(),latestTitles),data=cardStageDetails(now.period,now.titles,scopes,extraKey===scopeKey()?extra:{},val('stage'));if(on('compact-damage'))for(const id of ['damage','finalDamage'])data.values[id]=compactDamage(data.values[id]);return data;};
 const everyone=()=>[[p,selected()],...rivals.filter(o=>o.data).map(o=>[o.data.p,cardPeriods(o.data.p,o.data.person).find(r=>r.label===selected().label)])].filter(([,period])=>period);
 const compOptions=()=>[...new Map(everyone().flatMap(([who,period])=>competitionRows(who,period,{stage:val('stage')})).map(r=>[r.key,r])).values()].sort((a,b)=>careerDate({name:b.event}).localeCompare(careerDate({name:a.event}))).map(r=>[r.key,r.name]);
 const compColumns=()=>COMP_COLUMNS.filter(([id])=>on('col-'+id));
 const compTable=(who=p,period=selected())=>on('comp-table')?{columns:compColumns(),rows:competitionRows(who,period,{stage:val('stage'),withFinal:on('comp-final'),pick:compPick})}:null;
 function refreshComp(){
  const options=compOptions(),finals=finalRowsOf(selected().rows).length,note=get('stage-note'),key=JSON.stringify(options);
  note.hidden=val('stage')!=='final';note.textContent=finals?finals+(finals===1?' final com números registrados':' finais com números registrados')+' neste período. Títulos e participações continuam do período inteiro.':'Este período ainda não tem números separados da final.';
  get('compare-note').textContent=rivals.some(o=>o.error)?'Não foi possível carregar '+rivals.filter(o=>o.error).map(o=>o.name).join(', ')+'. Remova e tente de novo.':'';get('pick-note').hidden=!compPick||!!compPick.length;
  get('compare-box').hidden=!rivals.length;get('mode-note').textContent=val('compare-mode')==='summary'?'As colunas são os indicadores marcados que existem por competição: abates, quedas, dano, assistências e médias.':'Aparecem só os indicadores marcados em “Indicadores e conquistas”.';get('comp-fieldset').hidden=!!rivals.length;
  get('comp-box').hidden=!on('comp-table');get('comp-final').disabled=val('stage')==='final'||!finals;
  for(const target of [get('comp-list'),get('compare-comps')]){
  if(target.dataset.key!==key){target.dataset.key=key;target.innerHTML=options.length?options.map(([k,name])=>'<label class="pi-card-check"><input type="checkbox" data-card-comp-pick value="'+safe(k)+'"> '+safe(name)+'</label>').join(''):'<small>Sem números por competição neste período.</small>';}
  for(const cb of target.querySelectorAll('[data-card-comp-pick]'))cb.checked=!compPick||compPick.includes(cb.value);
  }
 }
 const selectedScopeOptions=()=>cardScopeOptions(selected(),latestTitles);
 function refreshScope(row,options){
  const id=row.dataset.cardMetric,box=row.querySelector('[data-card-scope]'),toggle=row.querySelector('[data-card-scope-toggle]'),selection=scopes[id],picked=selection==null?options:options.filter(o=>selection.includes(o.key));
  toggle.hidden=id==='historicalRank'||id==='custom';
  toggle.classList.toggle('is-filtered',selection!=null);
  toggle.title=selection==null?'Todas as edições':'Recorte: '+picked.map(o=>o.name).join(', ');
  toggle.setAttribute('aria-label',(selection==null?'Todas as edições; selecionar recorte':'Editar recorte')+' — '+CARD_METRICS.find(m=>m[0]===id)[1]);
  if(box.hidden)return;
  box.querySelector('[data-card-scope-summary]').textContent=selection==null?'Todas as edições do período selecionado':picked.length+' de '+options.length+' edições selecionadas';
  const target=box.querySelector('[data-card-scope-options]'),key=JSON.stringify(options);
  if(target.dataset.optionsKey!==key){target.dataset.optionsKey=key;target.innerHTML=options.length?options.map(o=>'<label><input type="checkbox" data-card-edition value="'+safe(o.key)+'"> '+safe(o.name)+'</label>').join(''):'<small>Sem edições disponíveis neste período.</small>';}
  for(const cb of target.querySelectorAll('[data-card-edition]'))cb.checked=selection==null||selection.includes(cb.value);
 }
 async function loadCardExtras(choice,ids,who=p,titles=latestTitles){
  const result={all:await cardExtra(who,choice,ids.filter(id=>scopes[id]==null),val('stage'))};
  await Promise.all(ids.filter(id=>scopes[id]!=null&&['bestDay','bestDrop','bestMap','bestPlacement','runnersUp','podiums','finals','teamPlacement','editionRankKills','editionRankMatches','editionRankAvg'].includes(id)).map(async id=>{const scoped=cardScopedPeriod(choice,titles,scopes[id]);result[id]=await cardExtra(who,scoped.period,[id],val('stage'));}));
  return result;
 }
 /* Um adversário no mesmo período, fases e competições do jogador principal. */
 async function rivalDetails(o,ids){
  if(!o.data){try{const data=await within(window.CFF_CARD_PLAYERS.load(o.id),20000);if(data===LATE)throw Error();o.data=data;o.name=o.data.p.name;o.error=false;}catch{o.error=true;return null;}}
  const {p:who,person,titles:won,photo}=o.data,label=selected().label;await within(enrich(who),5000);
  const found=cardPeriods(who,person).find(r=>r.label===label),base=found||{label,rows:[],...cardTotals([])},now=pickContext(base,won),mode=teamMode.value;
  const loaded=found?await within(loadCardExtras(now.period,ids,who,now.titles),10000):{},extras=loaded===LATE?{}:loaded,details=found?cardStageDetails(now.period,now.titles,scopes,extras,val('stage')):{values:{},legends:{},captions:{}};
  return {id:o.id,color:o.color,who,base,period:now.period,name:o.name,photo,details,team:mode==='none'?'':mode==='period'?base.team||'':confirmedCardTeam(who,person)};
 }
 const shorten=(id,v)=>on('compact-damage')&&['damage','finalDamage'].includes(id)?compactDamage(v):v;
 const metricLabel=row=>row.querySelector('[data-card-label]').value.trim()||CARD_METRICS.find(m=>m[0]===row.dataset.cardMetric)[1];
 /* Indicadores marcados com os valores de um jogador; edições manuais só valem para o principal. */
 function metricsFor(details,main){
  return checkedRows().map(row=>{const id=row.dataset.cardMetric,q=k=>row.querySelector('[data-card-'+k+']');return {id,label:metricLabel(row),value:main&&q('value').value.trim()||shorten(id,details.values[id])||'—',weight:q('weight').value,scope:details.captions?.[id]?'Recorte: '+details.captions[id]:'',legend:q('no-legend').checked?'':formatCardLegend(id,details.legends[id],{mode:val('legend-format'),short:on('short-legend'),manual:main?q('legend').value:''})};});
 }
 /* Um jogador só: serve para o card normal e para cada imagem do carrossel. */
 function personCard(x,main,tableSlots,panelY){
  const list=picked()&&!on('comp-table')?compNames():'',metrics=metricsFor(x.details,main),table=compTable(x.who,x.base);
  return createCard(x.who,{...x.period,partial:x.period.partial||x.details.partial},format.value==='story',parent,{format:format.value,backgroundPhoto:backgroundURL,backgroundDim:val('background-dim'),name:x.name,heading:val('heading'),team:x.team,color:x.color,photo:x.photo,metrics,table,stageFinal:val('stage')==='final',compactDamage:on('compact-damage'),legendMode:val('legend-mode'),legendLines:val('legend-lines'),legendFormat:val('legend-format'),style:val('style'),photoSize:val('photo-size'),photoPosition:val('photo-position'),backgroundMode:val('background-mode'),crestWatermark:on('crest-watermark'),highlight2:val('highlight2'),numbersOnly:on('numbers-only'),separators:on('separators'),footerMode:val('footer-mode'),footerGroup:on('footer-group'),columns:val('columns'),highlight:val('highlight'),scale:main?val('scale'):100,x:main?val('x'):0,y:main?val('y'):0,fade:val('fade'),nameSize:val('name-size'),background:val('background'),paper:val('paper'),subtitle:val('subtitle'),careerSpan:val('span-mode')==='auto'?autoSpan(x.base.rows):main&&val('span-mode')==='custom'?val('span'):'',footer:[val('footer'),list].filter(Boolean).join(' · '),watermark:on('watermark'),teamLogo:on('team-logo'),eventLogo:on('event-logo'),event:val('event')||(x.period.rows?.length===1?x.period.rows[0].name:''),panelY,tableSlots,evenPhotos:rivals.length>0});
 }
 const compNames=()=>compOptions().filter(([key])=>!compPick||compPick.includes(key)).map(([,name])=>name).join(' · ');
 const perMatch=(rows,id)=>{const known=rows.filter(r=>r[id]!=null&&r.matches>0),games=known.reduce((n,r)=>n+r.matches,0);return games?known.reduce((n,r)=>n+r[id],0)/games:null;};
 // O resumo segue os indicadores marcados; sem nenhum que exista por competição, usa as colunas da tabela.
 const summaryColumns=ids=>{const chosen=SUMMARY_COLUMNS.filter(([id])=>ids.includes(id));return chosen.length?[...(on('col-place')?[SUMMARY_COLUMNS[0]]:[]),...chosen]:compColumns();};
 async function compareSlides(main,token){
  const mode=val('compare-mode'),ids=activeIds();

  const loaded=await Promise.all(rivals.map(o=>rivalDetails(o,ids)));if(!queue.current(token))return null;refreshComp();
  const people=[main,...loaded.filter(Boolean)];
  comparisonColors(people).forEach((color,i)=>{people[i].color=color;});autoColors=new Map(people.map(x=>[x.id,x.color]));drawRivals();if(people.length<2)return null;
  // Uma foto que não abre não pode derrubar o carrossel inteiro.
  await Promise.all(people.slice(1).map(async x=>{if(!await cardImage(x.photo))x.photo='/silhueta.webp';}));
  const count=compOptions().length,note=picked()||count<=6?compNames():'';
  const common={format:format.value,heading:val('heading'),subtitle:val('subtitle'),stageFinal:val('stage')==='final',background:val('background'),paper:val('paper'),fade:val('fade'),scale:val('scale'),x:val('x'),y:val('y'),photoSize:val('photo-size'),teamLogo:on('team-logo'),best:on('compare-best'),compactDamage:on('compact-damage')},cards=people.map(x=>({id:x.id,name:x.name,team:x.team,color:x.color,photo:x.photo||parent.querySelector('.profile-photo')?.src}));
  const rows=checkedRows().map(row=>{const id=row.dataset.cardMetric,raw=people.map(x=>x===main&&row.querySelector('[data-card-value]').value.trim()||x.details.values[id]||'—');return {id,label:metricLabel(row),raw,values:raw.map(v=>shorten(id,v))};});
  const lead=rows.findIndex(row=>row.id===val('highlight'));if(lead>0)rows.unshift(rows.splice(lead,1)[0]);
  if(mode==='data')return [{...await createDataCard(cards,rows.map(m=>({...m,label:m.label===CARD_METRICS.find(x=>x[0]===m.id)[1]&&DATA_LABELS[m.id]||m.label})),selected(),{...common,footer:[val('footer'),note].filter(Boolean).join(' · ')}),label:'Dados'}];
  if(mode==='summary'){
   const rowsOf=x=>new Map(competitionRows(x.who,x.base,{stage:val('stage'),pick:picked()}).map(r=>[r.key,{...r,damageAvg:perMatch([r],'damage'),assistsAvg:perMatch([r],'assists')}])),each=people.map(rowsOf);
   const totals=people.map(x=>{const all=val('stage')==='final'?finalRowsOf(x.period.rows):x.period.rows||[],t=cardTotals(all);return t.matches==null&&t.kills==null?null:{...t,damageAvg:perMatch(all,'damage'),assistsAvg:perMatch(all,'assists'),place:null};});
   const blocks=compOptions().filter(([key])=>!picked()||picked().includes(key)).map(([key,name])=>({name,event:each.map(m=>m.get(key)).find(Boolean)?.event,rows:each.map(m=>m.get(key)||null)}));
   if(blocks.length>1)blocks.unshift({name:'Total',rows:totals});
   return [{...await createSummaryCard(cards,blocks,summaryColumns(ids),selected(),{...common,footer:val('footer')}),label:'Resumo'}];
  }
  const out=[{...await createCompareCard(cards,rows,selected(),{...common,footer:[val('footer'),note].filter(Boolean).join(' · ')}),label:'Comparação'}];
  if(mode==='carousel'){
   const singles=[],slots=Math.max(0,...people.map(x=>compTable(x.who,x.base)?.rows.length||0));for(const x of people){if(!queue.current(token))return null;singles.push(await personCard(x,x===main,slots));}
   // A área da foto é a mesma em todos, mesmo com número diferente de competições.
   const panelY=Math.min(...singles.map(x=>x.panelY));
   for(const [i,x] of people.entries()){if(!queue.current(token))return null;out.push({...(panelY&&singles[i].panelY!==panelY?await personCard(x,x===main,slots,panelY):singles[i]),label:x.name});}
  }
  return out;
 }
 const automaticLegend=(id,original)=>formatCardLegend(id,original,{mode:val('legend-format'),short:on('short-legend')});
 function refresh(){
  const {values,legends}=detailData(),scopeOptions=selectedScopeOptions();
  for(const row of list.children){const id=row.dataset.cardMetric;refreshScope(row,scopeOptions);row.querySelector('[data-card-value]').placeholder=values[id]??'—';row.querySelector('[data-card-simple-value]').textContent=row.querySelector('[data-card-value]').value.trim()||values[id]||'—';row.querySelector('.pi-card-simple-name').textContent=row.querySelector('[data-card-label]').value.trim()||CARD_METRICS.find(x=>x[0]===id)[1];const original=legends[id]||'';row.querySelector('[data-card-legend]').placeholder=automaticLegend(id,original)||'Automática';row.querySelector('[data-card-legend-original]').textContent=original?'Original: '+original:'Sem legenda automática';row.querySelector('[data-card-legend-original]').title=original;row.querySelector('.pi-card-legend-row').hidden=!row.querySelector('input[type=checkbox]').checked;}
  refreshComp();get('team-custom').hidden=teamMode.value!=='custom';get('color').hidden=val('color-mode')!=='custom';get('span-custom').hidden=val('span-mode')!=='custom';get('event-wrap').hidden=!on('event-logo');
  get('team-status').textContent=team()?'Equipe no card: '+team():'O card ficará sem nome de equipe.';
  for(const out of panel.querySelectorAll('[data-card-output]'))out.value=val(out.dataset.cardOutput);
 }
 const queue=cardPreviewQueue(render);
 /* Mostra uma das imagens geradas; o ZIP leva todas. */
 function showSlide(n){
  slide=Math.max(0,Math.min(slides.length-1,n));const now=slides[slide];if(!now)return;result=now;url=now.url;image.src=url;
  const nav=get('slides'),many=slides.length>1;nav.hidden=!many;get('zip').hidden=!many;download.textContent=many?'Baixar esta (PNG)':'Baixar PNG';
  nav.replaceChildren(...(many?slides.map((s,i)=>{const b=document.createElement('button');b.type='button';b.textContent=(i+1)+'. '+s.label;b.setAttribute('aria-pressed',String(i===slide));b.onclick=()=>showSlide(i);return b;}):[]));
 }
 get('zip').onclick=async()=>{
  if(!result||slides.length<2)return;
  const ready=slides,files=await Promise.all(ready.map(async s=>({name:s.filename,bytes:new Uint8Array(await s.blob.arrayBuffer())}))),href=URL.createObjectURL(cardZip(files)),a=document.createElement('a');
  a.href=href;a.download=[p.id,...rivals.map(o=>o.id)].join('-x-').slice(0,110)+'-carrossel.zip';a.click();setTimeout(()=>URL.revokeObjectURL(href),60000);
 };
 function pending(){result=null;download.disabled=true;get('zip').disabled=true;shareButton.disabled=true;status.textContent=url?'Atualizando prévia…':'Gerando prévia…';box.setAttribute('aria-busy','true');}
 function schedule(immediate=false){refresh();pending();queue.schedule(immediate);}
 /* Espera um dado opcional sem travar: se atrasar, o card sai sem ele e se refaz quando chegar. */
 const slow=new Set();
 async function settle(name,promise,token,ms=5000){
  // Quem já atrasou uma vez não segura as próximas mudanças de opção.
  const value=await within(promise,slow.has(name)?600:ms);
  if(value===LATE){slow.add(name);promise.then(()=>{slow.delete(name);if(queue.current(token))dirty();},()=>{});}else slow.delete(name);
  return value;
 }
 async function render(token){
  if(!queue.current(token)||!panel.open)return;pending();
  try{
   await settle('enrich',enrich(p),token);await settle('titles',window.CFF_LOAD_PLAYER_TITLES?.(),token);if(!queue.current(token))return;syncCardPeriods();
   const choice=selected(),now=pickContext(choice,latestTitles),ids=activeIds(),key=scopeKey();
   if(on('comp-table')||rivals.length)await settle('timeline',loadTimeline().catch(()=>{}),token);if(!queue.current(token))return;
   if(extraKey!==key){const nextExtra=await settle('extras',loadCardExtras(now.period,ids,p,now.titles),token,10000);if(!queue.current(token))return;if(nextExtra===LATE){extra={};extraKey='';}else{extra=nextExtra;extraKey=key;}}
   refresh();
   const main={id:p.id,who:p,base:choice,period:now.period,name:val('name')||p.name,team:team(),photo:photoURL,color:val('color-mode')==='custom'?val('color'):null,details:cardStageDetails(now.period,now.titles,scopes,extra,val('stage'))};
   const made=(rivals.length&&await compareSlides(main,token))||(queue.current(token)?[{...await personCard(main,true),label:p.name}]:null);
   if(!made||!queue.current(token))return;
   const many=made.length>1;made.forEach((x,i)=>{x.url=URL.createObjectURL(x.blob);if(many)x.filename=(i+1)+'-'+x.filename;});
   try{for(const x of made){await within(loadedImage(x.url,false),8000);}if(!queue.current(token)){made.forEach(x=>URL.revokeObjectURL(x.url));return;}}catch(error){made.forEach(x=>URL.revokeObjectURL(x.url));throw error;}
   const old=slides,keep=many&&old.length===made.length?slide:0;slides=made;box.hidden=false;showSlide(keep);old.forEach(x=>URL.revokeObjectURL(x.url));
   const next={hiddenRows:Math.max(...made.map(x=>x.hiddenRows||0)),truncated:made.some(x=>x.truncated),warning:made.some(x=>x.warning)};
   download.disabled=false;get('zip').disabled=false;shareButton.disabled=false;try{shareButton.hidden=!navigator.canShare?.({files:made.map(x=>new File([x.blob],x.filename,{type:'image/png'}))});}catch{}status.textContent=val('stage')==='final'&&!finalRowsOf(choice.rows).length?'Este período ainda não tem números separados da final. Escolha outro período ou o campeonato completo.':next.hiddenRows?'Prévia pronta. '+(next.hiddenRows===1?'1 competição não coube':next.hiddenRows+' competições não couberam')+': use o formato Story, desmarque competições ou reduza os indicadores.':next.truncated?'Prévia pronta. Uma legenda não coube: escolha quebra automática, menos colunas ou rodapé.':many?'Prévia pronta. '+made.length+' imagens no carrossel.':next.warning?'Prévia pronta. Layout denso: considere reduzir os indicadores.':'Prévia pronta.';
  }catch(e){if(queue.current(token))status.textContent='Não foi possível atualizar a prévia. '+(e.message||'Tente novamente.')+(url?' A imagem anterior foi mantida.':'');}finally{if(queue.current(token))box.setAttribute('aria-busy','false');}
 }
 function dirty(){if(panel.open)schedule();else refresh();}
 function modelsUI(){const chosen=val('model');get('model').innerHTML='<option value="">Selecionar</option>'+cardModels().map((m,i)=>'<option value="'+i+'">'+safe(m.name)+'</option>').join('');if([...get('model').options].some(o=>o.value===chosen))get('model').value=chosen;}
 function capture(){return {settings:Object.fromEntries(settingKeys.map(k=>[k,get(k).type==='checkbox'?on(k):val(k)])),metrics:[...list.children].map(row=>({id:row.dataset.cardMetric,checked:row.querySelector('input[type=checkbox]').checked,label:row.querySelector('[data-card-label]').value,weight:row.querySelector('[data-card-weight]').value,hideLegend:row.querySelector('[data-card-no-legend]').checked}))};}
 /* O que se perde ao trocar de modelo; formato, modelo da comparação e cores continuam. */
 const presetState=()=>{const now=capture();for(const k of ['format','stage','compare-mode','compare-best','color-mode','color'])delete now.settings[k];return JSON.stringify([now,val('name'),[...list.querySelectorAll('[data-card-value],[data-card-legend]')].map(x=>x.value).filter(Boolean)]);};
 function applyModel(m){
  for(const k of settingKeys){const v=m.settings[k]??defaults.settings[k],el=get(k);if(v===undefined)continue;if(el.type==='checkbox')el.checked=!!v;else{el.value=v;if(el.tagName==='SELECT'&&el.selectedIndex<0)el.value=defaults.settings[k];}}
  scopes={};compPick=null;beforeAverages=null;list.innerHTML=fields;for(const item of m.metrics){const row=[...list.children].find(r=>r.dataset.cardMetric===item.id);if(!row)continue;row.querySelector('input[type=checkbox]').checked=!!item.checked;row.querySelector('[data-card-label]').value=String(item.label||CARD_METRICS.find(x=>x[0]===item.id)[1]).slice(0,45);row.querySelector('[data-card-no-legend]').checked=!!item.hideLegend;row.querySelector('[data-card-weight]').value=['normal','large','small'].includes(item.weight)?item.weight:'normal';list.append(row);}
  if(val('team')==='custom')get('team').value='auto';if(val('span-mode')==='custom')get('span-mode').value='auto';get('name').value=p.name;get('span').value='';get('team-name').value='';applied=presetState();lastPreset=val('preset');get('preset-ask').hidden=true;dirty();
 }
 const defaults=capture();
 function applyPreset(key,keepTable=false){
  const model=CARD_PRESETS[key],pick=compPick,now=capture().settings;
  // A carreira inteira não cabe bem na tabela: o modelo começa pela temporada mais recente.
  if(!keepTable&&model.settings?.['comp-table']&&period.value==='Carreira'){const latest=cardPeriods(p).find(r=>r.year&&(model.settings.stage!=='final'||finalRowsOf(r.rows).length));if(latest)period.value=latest.label;}
  const kept={format:now.format,'compare-best':now['compare-best'],'compare-mode':now['compare-mode']==='averages'?'season':now['compare-mode'],'color-mode':now['color-mode'],color:now.color},table=keepTable?Object.fromEntries(Object.entries(now).filter(([k])=>k.startsWith('comp-')||k.startsWith('col-')||k==='stage')):{};
  const settings={...defaults.settings,...kept,style:model.style||'classic','legend-mode':model.legend||'none',highlight:model.highlight||'',...model.settings,...table},ordered=[...model.ids,...CARD_METRICS.map(x=>x[0]).filter(id=>!model.ids.includes(id))];
  get('preset').value=key;applyModel({settings,metrics:ordered.map(id=>({id,checked:model.ids.includes(id),label:CARD_METRICS.find(x=>x[0]===id)[1]}))});
  if(keepTable&&pick){compPick=pick;dirty();}
 }
 get('preset').onchange=()=>{
  const key=val('preset'),model=CARD_PRESETS[key],ask=get('preset-ask');ask.hidden=true;if(!model)return;
  const losesTable=on('comp-table')&&!model.settings?.['comp-table'],edited=presetState()!==applied;
  if(!losesTable&&!edited){applyPreset(key);return;}
  const text=document.createElement('p'),row=document.createElement('div');
  text.textContent='Trocar para “'+model.label+'” muda os indicadores marcados e o visual.'+(losesTable?' A divisão por competição também sai do card.':'')+(edited?' Os ajustes que você fez serão perdidos.':'');
  const button=(label,run)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;row.append(b);};
  if(losesTable)button('Trocar e manter a divisão',()=>applyPreset(key,true));
  button(losesTable?'Trocar sem a divisão':'Trocar',()=>applyPreset(key));
  button('Cancelar',()=>{get('preset').value=lastPreset;ask.hidden=true;});
  ask.replaceChildren(text,row);ask.hidden=false;
 };
 // "Só as médias" marca os indicadores de média e devolve os anteriores ao sair.
 get('compare-mode').addEventListener('change',()=>{
  const averages=val('compare-mode')==='averages',boxes=[...list.children].map(row=>[row.dataset.cardMetric,row.querySelector('input[type=checkbox]')]);
  if(averages){beforeAverages=boxes.filter(([,c])=>c.checked).map(([id])=>id);const ids=AVERAGE_IDS.filter(id=>id!=='finalAvg'||val('stage')!=='final');boxes.forEach(([id,c])=>{c.checked=ids.includes(id);});}
  else if(beforeAverages){boxes.forEach(([id,c])=>{c.checked=beforeAverages.includes(id);});beforeAverages=null;}
 });
 get('smart').onclick=async()=>{await window.CFF_LOAD_PLAYER_TITLES?.();const {values}=detailData();const key=Number(values.worldWins)>0||Number(values.collective)>=2?'trophies':Number(values.worlds)>0?'history':Number(values.kills?.replace(/\./g,''))>=1000?'record':'stats';get('preset').value=key;get('preset').onchange();};
 get('model').onchange=()=>{if(val('model')==='')return;const model=cardModels()[Number(val('model'))];if(model){get('model-name').value=model.name;get('preset').value='';applyModel(model);}};
 get('save-model').onclick=()=>{const name=val('model-name').trim();if(!name){status.textContent='Informe o nome do modelo.';return;}try{const all=cardModels().filter(m=>m.name!==name);all.unshift({name,...capture()});localStorage.setItem(CARD_MODEL_KEY,JSON.stringify(all.slice(0,20)));modelsUI();get('model').value='0';status.textContent='Modelo salvo neste navegador.';}catch{status.textContent='Não foi possível salvar o modelo no navegador.';}};
 get('delete-model').onclick=()=>{if(val('model')==='')return;try{const all=cardModels();all.splice(Number(val('model')),1);localStorage.setItem(CARD_MODEL_KEY,JSON.stringify(all));get('model').value='';modelsUI();status.textContent='Modelo removido.';}catch{status.textContent='Não foi possível remover o modelo.';}};
 panel.addEventListener('input',e=>{if(e.target.matches('textarea,input:not([type=file]):not([type=checkbox])')&&!e.target.matches('[data-card-model-name]'))dirty()});
 panel.addEventListener('change',e=>{
  if(e.target.matches('[data-card-edition]')){const row=e.target.closest('[data-card-metric]'),id=row.dataset.cardMetric,options=selectedScopeOptions(),chosen=[...row.querySelectorAll('[data-card-edition]:checked')].map(c=>c.value);scopes[id]=chosen.length===options.length?null:chosen;dirty();return;}
  if(e.target.matches('[data-card-comp-pick]')){const all=[...e.target.closest('fieldset').querySelectorAll('[data-card-comp-pick]')],chosen=all.filter(c=>c.checked).map(c=>c.value);compPick=chosen.length===all.length?null:chosen;}
  if(e.target===period||e.target===get('stage')){compPick=null;}
  if(e.target===period){scopes={};}
  if(e.target===teamMode&&teamMode.value==='custom')setMode('advanced');if(e.target.matches('select,input[type=checkbox]')&&!e.target.matches('[data-card-preset],[data-card-model]'))dirty()});
 list.addEventListener('click',e=>{const row=e.target.closest('[data-card-metric]');if(!row)return;
  const id=row.dataset.cardMetric,scopeBox=row.querySelector('[data-card-scope]'),toggle=row.querySelector('[data-card-scope-toggle]');
  if(e.target.matches('[data-card-scope-toggle]')){const opening=scopeBox.hidden;for(const other of list.children){other.querySelector('[data-card-scope]').hidden=true;other.querySelector('[data-card-scope-toggle]').setAttribute('aria-expanded','false');}scopeBox.hidden=!opening;toggle.setAttribute('aria-expanded',String(opening));refreshScope(row,selectedScopeOptions());return;}
  if(e.target.matches('[data-card-scope-all],[data-card-scope-none],[data-card-scope-copy]')){
   if(e.target.matches('[data-card-scope-all]'))scopes[id]=null;
   else if(e.target.matches('[data-card-scope-none]'))scopes[id]=[];
   else for(const other of activeIds())if(!['custom','historicalRank'].includes(other))scopes[other]=scopes[id]==null?null:[...scopes[id]];
   dirty();return;
  }
  if(e.target.matches('[data-card-edit-legend]')){row.querySelector('[data-card-legend]').value=automaticLegend(row.dataset.cardMetric,detailData().legends[row.dataset.cardMetric]);if(val('legend-mode')==='none')get('legend-mode').value='inline';row.querySelector('[data-card-legend]').focus();dirty();return;}if(e.target.matches('[data-card-restore-legend]')){row.querySelector('[data-card-legend]').value='';row.querySelector('[data-card-no-legend]').checked=false;dirty();return;}if(e.target.matches('[data-card-up]')&&row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);else if(e.target.matches('[data-card-down]')&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);else return;dirty()});
 get('background-photo').onchange=e=>{if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=e.target.files[0]?URL.createObjectURL(e.target.files[0]):null;dirty()};
 get('background-reset').onclick=()=>{if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;get('background-photo').value='';dirty()};
 get('photo').onchange=e=>{if(photoURL)URL.revokeObjectURL(photoURL);photoURL=e.target.files[0]?URL.createObjectURL(e.target.files[0]):null;dirty()};
 get('photo-reset').onclick=()=>{if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;get('photo').value='';dirty()};
 get('reset').onclick=()=>{get('preset').value='';get('model').value='';applyModel(defaults);period.value='Carreira';rivals=[];drawRivals();if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;get('photo').value='';if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;get('background-photo').value='';dirty()};
 for(const b of panel.querySelectorAll('[data-card-pick-all]'))b.onclick=()=>{compPick=null;dirty()};for(const b of panel.querySelectorAll('[data-card-pick-none]'))b.onclick=()=>{compPick=[];dirty()};
 /* Busca de jogadores usada na comparação e na troca. */
 function finder(input,found,pick){
  let turn=0,timer;
  const search=async()=>{const mine=++turn,text=input.value.trim();if(!text){found.replaceChildren();return;}
   let list;try{list=(await window.CFF_CARD_PLAYERS.search(text)).filter(r=>r.id!==p.id&&r.id!==parent.dataset.careerPersonId).slice(0,12);}catch{list=null;}
   if(mine!==turn)return;found.replaceChildren();
   if(!list?.length){const empty=document.createElement('small');empty.textContent=list?'Nenhum jogador encontrado.':'Não foi possível buscar agora. Tente de novo.';found.append(empty);return;}
   for(const r of list){const b=document.createElement('button'),name=document.createElement('strong'),club=document.createElement('small');b.type='button';name.textContent=r.name;club.textContent=r.team||'Perfil histórico';b.append(name,club);b.onclick=()=>{turn++;pick(r);};found.append(b);}
  };
  // A digitação da busca não redesenha o card.
  input.addEventListener('input',e=>{e.stopPropagation();clearTimeout(timer);timer=setTimeout(search,140);});
  input.addEventListener('change',e=>e.stopPropagation());
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();found.querySelector('button')?.focus();}});
 }
 function drawRivals(){
  const box=get('compare-list'),people=rivals.length?[{id:p.id,name:p.name},...rivals]:[],key=JSON.stringify(people.map(o=>[o.id,o.name]));
  // Recriar a lista fecharia o seletor de cor que a pessoa está usando.
  if(box.dataset.key!==key){
   box.dataset.key=key;box.replaceChildren();
   people.forEach((o,i)=>{
    const chip=document.createElement('span'),pickColor=document.createElement('input'),auto=document.createElement('button');chip.dataset.id=o.id;
    pickColor.type='color';pickColor.title='Cor de '+o.name;pickColor.setAttribute('aria-label','Cor de '+o.name);
    auto.type='button';auto.textContent='↺';auto.title='Voltar para a cor automática';auto.setAttribute('aria-label','Voltar '+o.name+' para a cor automática');
    const choose=color=>{if(i)o.color=color;else{get('color-mode').value=color?'custom':get('color-mode').options[0].value;if(color)get('color').value=color;}auto.hidden=!color;dirty();};
    pickColor.oninput=e=>{e.stopPropagation();choose(pickColor.value);};auto.onclick=()=>choose(null);
    chip.append(pickColor,o.name,auto);
    if(i){const b=document.createElement('button');b.type='button';b.textContent='×';b.setAttribute('aria-label','Tirar '+o.name+' da comparação');b.onclick=()=>{rivals=rivals.filter(v=>v!==o);drawRivals();dirty();};chip.append(b);}
    box.append(chip);
   });
  }
  [...box.children].forEach((chip,i)=>{const custom=i?rivals[i-1].color:val('color-mode')==='custom'?val('color'):null,color=custom||autoColors.get(chip.dataset.id),input=chip.querySelector('input');chip.querySelector('button').hidden=!custom;if(color&&/^#[\da-f]{6}$/i.test(color)&&input!==document.activeElement)input.value=color;});
  get('compare-search').hidden=rivals.length>=COMPARE_LIMIT-1;
 }
 finder(get('compare-input'),get('compare-found'),r=>{get('compare-input').value='';get('compare-found').replaceChildren();if(rivals.length<COMPARE_LIMIT-1&&!rivals.some(o=>o.id===r.id)){
  // Card ainda no padrão: a comparação começa no Estatístico, na temporada mais recente.
  const first=!rivals.length&&JSON.stringify({...capture(),settings:{...capture().settings,format:'',stage:''}})===JSON.stringify({...defaults,settings:{...defaults.settings,format:'',stage:''}})&&val('name')===p.name;
  rivals.push({id:r.id,name:r.name});drawRivals();
  if(first){
   const latest=cardPeriods(p).find(v=>v.year),kept={format:val('format'),stage:val('stage')},ids=CARD_PRESETS.stats.ids;if(period.value==='Carreira'&&latest)period.value=latest.label;get('preset').value='stats';
   applyModel({settings:{...defaults.settings,...kept,style:'stats','comp-table':true,'col-assists':true},metrics:[...ids,...CARD_METRICS.map(x=>x[0]).filter(id=>!ids.includes(id))].map(id=>({id,checked:ids.includes(id),label:CARD_METRICS.find(x=>x[0]===id)[1]}))});
  }else dirty();}});
 async function carryTo(r){
  const x={id:r.id,at:Date.now(),model:capture(),period:period.value,pick:compPick,rivals:rivals.filter(o=>o.id!==r.id).map(o=>({id:o.id,name:o.name,color:o.color}))};
  // A imagem de fundo enviada pela pessoa vai junto; a foto do jogador, não.
  if(backgroundURL){const img=await cardImage(backgroundURL);if(img){const k=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);x.backgroundPhoto=c.toDataURL('image/jpeg',.85);}}
  try{sessionStorage.setItem(CARRY_KEY,JSON.stringify(x));}catch{delete x.backgroundPhoto;try{sessionStorage.setItem(CARRY_KEY,JSON.stringify(x));}catch{}}
 }
 askSwitch=(holder,r)=>{
  if(!panel.isConnected||r.id===p.id||r.id===parent.dataset.careerPersonId)return false;
  const box=document.createElement('div'),text=document.createElement('p'),row=document.createElement('div');box.className='pi-card-ask';box.setAttribute('role','group');text.textContent='Quer fazer o card de '+r.name+' com o mesmo estilo deste?';box.append(text,row);
  const href=standalone?'/gerador-de-card.html?id='+encodeURIComponent(r.id):'/jogador.html?id='+encodeURIComponent(r.id)+'#player-card';
  const button=(label,run,keep)=>{const b=document.createElement('button');b.type='button';b.textContent=label;if(keep)b.dataset.keep='1';b.onclick=run;row.append(b);return b;};
  const first=button('Sim, manter o estilo',async e=>{e.target.disabled=true;await carryTo(r);location.href=href;},true);
  button('Não, começar do zero',()=>{try{sessionStorage.removeItem(CARRY_KEY);}catch{}location.href=href;});
  button('Cancelar',()=>box.remove());
  holder.replaceChildren(box);first.focus();return true;
 };
 finder(get('switch-input'),get('switch-found'),r=>askSwitch(get('switch-found'),r));
 preview.onclick=()=>schedule(true);
 download.onclick=()=>{if(!result||!url)return;const a=document.createElement('a');a.href=url;a.download=result.filename;a.click()};
 shareButton.onclick=async()=>{if(!result)return;try{await navigator.share({files:slides.map(x=>new File([x.blob],x.filename,{type:'image/png'})),title:p.name+' · Central Free Fire'});}catch(e){if(e.name!=='AbortError')status.textContent='Não foi possível compartilhar. Use Baixar PNG.';}};
 panel.addEventListener('toggle',e=>{if(e.target!==panel)return;if(panel.open)schedule(true);else{queue.cancel();box.setAttribute('aria-busy','false')}});
 if(active)active.refreshCard=()=>{if(panel.open)schedule();else refresh()};
 applied=presetState();modelsUI();
 const carry=takeCarry([p.id,parent.dataset.careerPersonId]);
 if(carry){
  applyModel(carry.model);const names=[...period.options].map(o=>o.value);
  period.value=names.includes(carry.period)?carry.period:/^Temporada/.test(carry.period)&&names.find(n=>/^Temporada/.test(n))||'Carreira';
  rivals=(Array.isArray(carry.rivals)?carry.rivals:[]).filter(o=>o?.id&&o.id!==p.id).slice(0,COMPARE_LIMIT-1).map(o=>({id:String(o.id),name:String(o.name||o.id),color:/^#[\da-f]{6}$/i.test(o.color||'')?o.color:null}));
  if(/^data:image\/jpeg;base64,/.test(carry.backgroundPhoto||''))backgroundURL=carry.backgroundPhoto;
  if(Array.isArray(carry.pick)&&period.value===carry.period)compPick=carry.pick.map(String);
  drawRivals();setTimeout(()=>{panel.open=true;panel.scrollIntoView({block:'start'});},0);
 }
 refresh();
 if(standalone){panel.open=true;return panel;}
 const shortcut=document.createElement('button');shortcut.type='button';shortcut.textContent='Ver card do jogador';shortcut.onclick=()=>{panel.open=true;panel.scrollIntoView({behavior:'smooth',block:'start'});preview.focus({preventScroll:true})};(parent.querySelector('[data-perfil-acoes]')||parent.querySelector('.profile-identity'))?.append(shortcut);
}
function profileNavigation(parent){
 const hero=parent.querySelector('.profile-hero');if(!hero)return;
 const candidates=[
 ['Carreira','[data-pi-career]','player-career'],
 ['Desempenho','.player-performance-section','player-performance'],
 ['Títulos','#profile-trophies-section','profile-trophies-section'],
 ['Equipes','#profile-team-history','player-teams'],
 ['Por ano','[data-player-year-history]','player-annual'],
 ['Card','[data-card-preview]','player-card']
 ];
 const nav=document.createElement('nav');nav.className='pi-profile-nav perfil-abas';nav.setAttribute('aria-label','Seções do jogador');
 for(const [label,selector,id] of candidates){
  const node=parent.querySelector(selector),section=node?.closest('.profile-section');if(!section)continue;
  if(!section.id)section.id=id;if(section.hidden&&label!=='Títulos')continue;
  const a=document.createElement('a');a.href=location.pathname+location.search+'#'+section.id;a.textContent=label;if(section.hidden&&label==='Títulos')a.dataset.piTitlesLink='1';a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(section.hidden)return;if(section.tagName==='DETAILS')section.open=true;section.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});history.replaceState(history.state,'',location.pathname+location.search+'#'+section.id);nav.querySelectorAll('a').forEach(link=>link.removeAttribute('aria-current'));a.setAttribute('aria-current','location')});nav.append(a);
 }
 nav.querySelector('a')?.setAttribute('aria-current','location');hero.after(nav);
 const target=Array.from(parent.querySelectorAll('.profile-section[id]')).find(s=>'#'+s.id===location.hash);
 if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start'});}
}
function mount(parent,p,teamHref){
 cover(parent,p);career=null;latestTitles=[];active={parent,p,teamHref};amateurs=[];amateurScope='';
 const actions=parent.querySelector('[data-perfil-acoes]');
 if(actions&&p.id){const a=document.createElement('a');a.href='/raio-x-jogador/?jogador='+encodeURIComponent(p.id);a.textContent='Raio-X do jogador';actions.append(a);}
 parent.querySelector('.profile-hero')?.insertAdjacentHTML('afterend','<section class="profile-section" id="player-career"><div class="profile-section-head"><h2>Carreira</h2><p>Do campeonato mais recente ao mais antigo</p></div><div data-pi-career></div></section>');
 const teams=parent.querySelector('[data-pi-teams] .pi-body');
 if(teams)teams.insertAdjacentHTML('beforeend','<ol class="pi-time" data-pi-time></ol>');
 else parent.insertAdjacentHTML('beforeend',section('Passagens por equipes','<ol class="pi-time" data-pi-time></ol>'));
 updateTimeline();loadTimeline();
 analysisPanel(parent,p);comparison(parent,p);share(parent,p);profileNavigation(parent);
}
function mountCard(parent,p,teamHref){cover(parent,p);career=null;latestTitles=[];active={parent,p,teamHref};return share(parent,p,{standalone:true});}
window.CFF_PROFILE_INSIGHTS={mount,mountCard,analyze,registerTimelineResults,timelinePlacement,timelineTable,confirmedCardTeam,cardValues,cardDetails,cardTeamNames,recordedCareerTeams,cardLayout,cardDimensions,cardScopeOptions,cardScopedPeriod,cardMetricDetails,cardStageDetails,cardFinalPeriod,competitionRows,compactDamage,compareLayout,compareWinners,evenColumns,comparisonColors,summaryLayout,dataLayout,cardZip,askSwitch:(holder,r)=>askSwitch(holder,r),buildCardRanks,shortCardLegend,formatCardLegend,cardLegendLines,fitCardLegend,cardPreviewQueue,placementFor:(edition,team)=>({position:placements.get(edition)?.get(placementKey(edition,team)),label:placementLabels.get(edition)?.get(placementKey(edition,team)),logo:timelineLogos.get(clubKey(team))}),setTitles(rows){latestTitles=rows;updateTimeline();active?.refreshCard?.()},setAmateurs(rows){amateurs=rows;updateTimeline()},setCareer(person){
 if(!active||career===person)return;
 career=person;updateTimeline();active.refreshCard?.();
}};
})();
