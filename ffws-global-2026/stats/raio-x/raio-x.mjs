import {overallBadge,renderOverall,renderAssistant,ask} from '/js/raio-x-intelligence.mjs?v=20261202-int-v3';
import {normalizeMaps,tournamentModel,tourViews,renderTournament,exportTournament} from '/js/raio-x-tournament.mjs?v=20261202-tour-int-v3';
import {mountRoster} from '/js/raio-x-roster.mjs?v=20261201-roster-v3';
import {extraCampaign,extraRecords,renderBetween} from './extra.mjs?v=20261201-1';
import {addGeneral,advancedCampaign,heatDetail,renderCompare,renderRanking,exportRanking,recordHistory,recovery} from './advanced.mjs?v=20261201-1';
const BASE='/ffws-global-2026/';
const views={media:'Campanha',evolucao:'Evolução',rodada:'Recordes',projecao:'Projeções',fases:'Entre fases',panorama:'Panorama',comparador:'Comparador',ranking:'Ranking'};
const compareLimit=4;
Object.assign(views,{'tour-overview':'Visão geral','tour-maps':'Mapas','tour-records':'Recordes','tour-games':'Quedas','tour-trend':'Evolução','tour-analysis':'Análises',elenco:'Elenco'});
Object.assign(views,{'tour-assistant':'Pergunte ao Raio-X',overall:'Overall'});
const tournamentViews=new Set([...tourViews,'panorama','projecao','tour-assistant']);
const phaseLabels={classificatoria:'Fase 1',segundaFase:'Fase 2',lastChance:'Repescagem',final:'Grande Final'};
const metrics={
 players:{kills:{column:1,label:'Abates',unit:'abates'},damage:{column:2,label:'Dano',unit:'de dano'},assists:{column:3,label:'Assistências',unit:'assistências'}},
 teams:{points:{column:1,label:'Pontos nas quedas',shortLabel:'Pontos',unit:'pontos'},kills:{column:2,label:'Abates',unit:'abates'},booyahs:{column:3,label:'Booyahs',unit:'Booyahs'}}
};
const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const decimal=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeZone:'UTC'});
const sum=values=>values.reduce((total,value)=>total+value,0);
const dropsFor=(round,type,id,column)=>(round[type][id]||[])
 .filter(row=>Number.isFinite(row[column]))
 .map(row=>({number:row[0],label:round.drops[row[0]],value:row[column]}));
const isFullRound=(round,series)=>round.expected>0&&series.length===round.expected&&series.every((drop,i)=>drop.number===i+1);
const normalizeSearch=value=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();


export function comparison(phase,type,metric,mode,size,aggregateMode='media'){
 const column=metrics[type][metric].column;
 const records=[],campaign=new Map();
 for(const round of phase.rounds){
  for(const id of Object.keys(round[type])){
   const series=dropsFor(round,type,id,column);
   if(!series.length)continue;
   const total=sum(series.map(drop=>drop.value));
   const item={id,round,value:total,series};
   if(isFullRound(round,series))records.push(item);
   if(!campaign.has(id))campaign.set(id,{id,total:0,count:0,series:[]});
   const player=campaign.get(id);
   player.total+=total;
   player.count+=series.length;
   player.series.push({number:round.number,label:(round.phaseName?round.phaseName+' · ':'')+'Dia '+round.day+' · R'+(round.sourceNumber||round.number),value:total/series.length,count:series.length});
  }
 }
 const sizes=[...new Set(records.map(item=>item.round.expected))].sort((a,b)=>b-a);
 const falls=sizes.includes(size)?size:sizes[0];
 let rows,observations,mean;
 if(mode==='rodada'){
  rows=records.filter(row=>row.round.expected===falls);
  observations=rows.length;
  mean=observations?sum(rows.map(row=>row.value))/observations:null;
 }else{
  rows=[...campaign.values()].map(row=>({...row,value:aggregateMode==='total'?row.total:row.total/row.count}));
  observations=sum(rows.map(row=>row.count));
  mean=observations?sum(rows.map(row=>row.total))/(aggregateMode==='total'?rows.length:observations):null;
 }
 rows.sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id)||(a.round?.number||0)-(b.round?.number||0));
 rows.forEach((row,i)=>{row.rank=i&&row.value===rows[i-1].value?rows[i-1].rank:i+1;});
 return {rows,observations,mean,sizes,falls,entities:new Set(rows.map(row=>row.id)).size};
}

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const path=value=>value&&!/[:\\]|\.\./.test(value)?'/'+value.replace(/^\//,''):'';
const options=items=>items.map(([value,label])=>`<option value="${esc(value)}">${esc(label)}</option>`).join('');
const bar=(value,max)=>max>0?Math.max(0,Math.min(100,value/max*100)):0;

function boot(data){
 normalizeMaps(data);const tournament=tournamentModel(data);
 const originalData={...data,phases:data.phases};addGeneral(data);
 const explorer=document.getElementById('rx-controls');
 const story=document.getElementById('rx-story');
 const announce=document.getElementById('rx-announcement');
 const filterToggle=document.getElementById('rx-filters-toggle');
 const filterFields=document.getElementById('rx-filter-fields');
 const controls=Object.fromEntries([...filterFields.querySelectorAll('select')].map(control=>[control.name,control]));
 const tabs=[...explorer.querySelectorAll('[data-view]')];
 const panel=document.getElementById('rx-panel');
 const state={};
 const scopeBar=document.getElementById('rx-scope-bar'),quickPhase=document.getElementById('rx-quick-phase'),scopeLabel=document.getElementById('rx-quick-phase-label'),scopeContext=document.getElementById('rx-scope-context');
 const catalog=searchCatalog(data);
 const primarySearch=document.getElementById('rx-search');
 let projection,projectionLoad,betweenModule,betweenLoad,panoramaModule,panoramaLoad,panoramaOverview;
 const meta=id=>data[state.tipo][id];
 const team=id=>data.teams[state.tipo==='teams'?id:meta(id).teamId];
 const emblem=(id,className='rx-shield')=>team(id)?.logo?`<span class="${className}"><img src="${esc(path(team(id).logo))}" alt="" loading="lazy"></span>`:'';
 const profile=id=>state.tipo==='teams'?BASE+'equipe?time='+encodeURIComponent(id):BASE+'jogador?id='+encodeURIComponent(id);
 const format=(v,isAverage)=>isAverage?decimal.format(v):number.format(v);
 const read=()=>{
  const params=new URLSearchParams(location.search);
  const phase=params.get('fase'),type=params.get('tipo'),view=params.get('visao'),metric=params.get('metrica');
  state.fase=Object.hasOwn(data.phases,phase)?phase:'geral';
  state.tipo=type==='teams'?'teams':'players';
  state.visao=Object.hasOwn(views,view)?view:(type||params.get('id')?'media':'tour-overview');
  const tourDefaults={"tourMetric":"kills","tourMode":"mean","tourType":"match","tourLevel":"drop","tourWindow":"6","tourOrder":"high","tourMap":"","tourMin":"6","tourDay":"","tourGameOrder":"recent","tourPage":"0","tourGame":"","tourPlayerMetric":"kills","trendDay":"","trendGran":"auto","trendValue":"mean","specialistMin":"auto"};for(const k of Object.keys(tourDefaults))state[k]=params.get(k)??tourDefaults[k];
  state.metrica=Object.hasOwn(metrics[state.tipo],metric)?metric:Object.keys(metrics[state.tipo])[0];
  state.id=params.get('id')||'';state.overallMin=params.get('overallMin')||'1';state.overallRole=params.get('overallRole')||'';
  for(const key of ['agregar','duel','equal','duelWindow','rankMetric','rankMap','rankRole','rankMin','betweenMode'])state[key]=params.get(key)||'';
  state.agregar=state.agregar==='total'?'total':'media';if(!state.betweenMode&&state.tipo==='players')state.betweenMode='all';
  state.comparar=params.getAll('comparar');
  state.rodada=Number(params.get('rodada'))||null;
  state.quedas=Number(params.get('quedas'))||null;
  state.projectionDay=state.visao==='projecao'?Number(params.get('dia'))||null:null;
  state.projectionStage=state.visao==='projecao'&&['lastChance','segundaFase'].includes(params.get('etapa'))?params.get('etapa'):null;
  state.betweenDay=state.visao==='fases'?Number(params.get('dia'))||null:null;
 };

 function updateUrl(){
  const next=new URL(location.href);
  for(const key of ['fase','tipo','visao','metrica','id','rodada','quedas','agregar','duel','equal','duelWindow','rankMetric','rankMap','rankRole','rankMin','betweenMode']){
   if(state[key]&&(!['projecao','panorama'].includes(state.visao)||key==='visao')&&!(state.visao!=='rodada'&&['rodada','quedas'].includes(key)))next.searchParams.set(key,state[key]);
   else next.searchParams.delete(key);
  }
  for(const k of ["tourMetric","tourMode","tourType","tourLevel","tourWindow","tourOrder","tourMap","tourMin","tourDay","tourGameOrder","tourPage","tourGame","tourPlayerMetric","trendDay","trendGran","trendValue","specialistMin"]){if(tourViews.includes(state.visao)&&state[k]!==undefined&&state[k]!=='')next.searchParams.set(k,state[k]);else next.searchParams.delete(k);}
  for(const k of ['overallMin','overallRole']){if(state.visao==='overall'&&state[k])next.searchParams.set(k,state[k]);else next.searchParams.delete(k);}
  next.searchParams.delete('comparar');
  if(state.visao==='evolucao'){
   for(const id of state.comparar)next.searchParams.append('comparar',id);
  }
  if(state.visao==='projecao'&&state.projectionStage)next.searchParams.set('etapa',state.projectionStage);
  else next.searchParams.delete('etapa');
  if(state.visao==='projecao'&&state.projectionDay)next.searchParams.set('dia',state.projectionDay);
  else if(state.visao==='fases'&&state.betweenDay)next.searchParams.set('dia',state.betweenDay);
  else next.searchParams.delete('dia');
  if(next.href!==location.href)history.pushState({...history.state,cffPrevious:true},'',next);
 }

 function showProjection(focusDay=false){
  if(projection){
   const {renderProjection,results}=projection;
   const day=renderProjection(story,results,data.teams,state.projectionDay,(selected,stage)=>{
    state.projectionDay=selected;
    state.projectionStage=stage;
    updateUrl();
    showProjection(true);
   },state.projectionStage);
   state.projectionStage=day==='lastChance'?'lastChance':'segundaFase';
   state.projectionDay=day==='lastChance'?null:day;
   syncScope();updateUrl();
   if(focusDay){
    const control=story.querySelector('.rx-projection-days [aria-pressed="true"]')||story.querySelector('.rx-projection-stages [aria-pressed="true"]');
    control?.focus({preventScroll:true});
   }
   announce.textContent=day==='lastChance'?'Projeção da repescagem · Top 4':day?`Projeção da Fase 2 · Dia ${day}`:'Projeções';
   return;
  }
  story.innerHTML='<div class="rx-empty" data-rx-projection-loading><h1 id="rx-headline">Projeções</h1><p role="status">Carregando as chances de classificação…</p></div>';
  projectionLoad??=Promise.all([
   import('./projecao.mjs?v=5'),
   fetch(new URL('./projecao.json',import.meta.url),{cache:'no-cache'}).then(response=>{
    if(!response.ok)throw Error('Projeções indisponíveis');
    return response.json();
   })
  ]);
  projectionLoad.then(([module,results])=>{
   projection={renderProjection:module.renderProjection,results};
   if(state.visao==='projecao'&&story.querySelector('[data-rx-projection-loading]'))showProjection();
  }).catch(()=>{
   projectionLoad=null;
   if(state.visao!=='projecao'||!story.querySelector('[data-rx-projection-loading]'))return;
   story.innerHTML='<div class="rx-empty"><h1 id="rx-headline">Projeções</h1><p>Não foi possível carregar as projeções.</p><button type="button" class="rx-empty-record">Tentar de novo</button></div>';
   story.querySelector('button').addEventListener('click',()=>showProjection());
  });
 }

 function showBetween(focusControl=''){
  const switcher='<div class="rx-adv-actions"><button type="button" data-between-mode="all">Comparar todas as fases</button><button type="button" data-between-mode="original">Análise tática Fase 1 × Fase 2</button></div>';
  if(state.betweenMode==='all'){renderBetween(story,data,state,metrics);story.insertAdjacentHTML('afterbegin',switcher);return;}
  if(betweenModule){
   state.tipo='teams';if(!Object.hasOwn(metrics.teams,state.metrica))state.metrica='points';
   const selected=betweenModule.renderBetweenPhases(story,originalData,state.id,(id,day,control)=>{state.id=id;state.betweenDay=day;updateUrl();showBetween(control);},state.betweenDay);
   if(selected){state.id=selected.id;state.betweenDay=selected.day;}
   story.insertAdjacentHTML('afterbegin',switcher);
   updateUrl();announce.textContent='Entre fases · '+(data.teams[state.id]?.name||'Equipes')+' · '+(state.betweenDay?'Dia '+state.betweenDay:'Fase 2 inteira');
   if(focusControl)story.querySelector('#'+focusControl)?.focus({preventScroll:true});
   return;
  }
  story.innerHTML='<div class="rx-empty"><h1 id="rx-headline">Entre fases</h1><p role="status">Carregando a comparação…</p></div>';
  betweenLoad??=import('./entre-fases.mjs?v=3');
  betweenLoad.then(module=>{betweenModule=module;if(state.visao==='fases')showBetween();}).catch(()=>{
   betweenLoad=null;if(state.visao!=='fases')return;
   story.innerHTML='<div class="rx-empty"><h1>Entre fases</h1><p>Não foi possível carregar a comparação.</p><button type="button">Tentar de novo</button></div>';
   story.querySelector('button').addEventListener('click',()=>showBetween());
  });
 }

 function showPanorama(){
  if(panoramaModule){
   panoramaModule.renderPanorama(story,originalData,panoramaOverview,(view,options={})=>{
    if(!Object.hasOwn(views,view))return;
    state.visao=view;
    Object.assign(state,options);
    if(!options.id && view==='rodada')state.id='';
    if(!options.fase)state.fase='classificatoria';
    if(!options.tipo)state.tipo='players';
    if(!options.metrica)state.metrica='kills';
    if(!options.rodada)state.rodada=null;
    if(!options.quedas)state.quedas=null;
    state.comparar=[];
    render(true);
    document.getElementById('rx-tab-'+view)?.focus({preventScroll:true});
   });
   announce.textContent='Panorama da FFWS Global Finals 2026 · competição encerrada';
   return;
  }
  story.innerHTML='<div class="rx-empty"><h1 id="rx-headline">Panorama do Mundial</h1><p role="status">Preparando os números do campeonato…</p></div>';
  panoramaLoad??=Promise.all([
   import('./panorama.mjs?v=20261129-rxpanorama-v1'),
   fetch(BASE+'inicio-resumo.json?v=20261129-rxpanorama-v1',{cache:'no-cache'}).then(response=>{
    if(!response.ok)throw Error('Dados da final indisponíveis');
    return response.json();
   })
  ]);
  panoramaLoad.then(([module,official])=>{
   if(!official.conclusion?.champion||!official.tables?.final?.rows?.length)throw Error('Final sem fechamento oficial');
   panoramaModule=module;panoramaOverview=official;
   if(state.visao==='panorama')showPanorama();
  }).catch(error=>{
   console.error('[Raio-X panorama]',error);
   panoramaLoad=null;
   if(state.visao!=='panorama')return;
   story.innerHTML='<div class="rx-empty"><h1 id="rx-headline">Panorama do Mundial</h1><p>Não foi possível carregar o panorama agora.</p><button type="button" class="rx-empty-record">Tentar novamente</button></div>';
   story.querySelector('button')?.addEventListener('click',()=>showPanorama());
  });
 }

 function syncScope(){
  if(!quickPhase)return;
  const cross=state.visao==='fases'||state.visao==='panorama';
  const projection=state.visao==='projecao';
  const phaseOpts=Object.entries(data.phases).map(([id,p])=>[id,id==='geral'?'Geral · Todas as fases':phaseLabels[id]||p.name]);
  quickPhase.innerHTML=options(cross?[['__cross',state.visao==='fases'?'Comparação entre fases':state.visao==='panorama'?'Classificação completa':'Disputa pelas vagas'],...phaseOpts]:projection?[['segundaFase','Fase 2'],['lastChance','Repescagem']]:phaseOpts);
  quickPhase.value=cross?'__cross':projection?(state.projectionStage==='lastChance'?'lastChance':'segundaFase'):state.fase;
  scopeLabel.textContent=state.visao==='tour-assistant'?'Fase padrão':'Fase selecionada';
  const entity=!tournamentViews.has(state.visao)&&state.id?data[state.tipo]?.[state.id]?.name:'';
  scopeContext.textContent=cross?'Para filtrar uma fase, selecione acima e abra '+(state.visao==='fases'?'a campanha':'o panorama')+'.':projection?'Projeções históricas · escolha a etapa.':[entity,views[state.visao],state.visao==='media'?(state.agregar==='total'?'Totais':'Médias por queda'):'',state.visao==='tour-assistant'?'A fase escrita na pergunta tem prioridade.':''].filter(Boolean).join(' · ');
  scopeBar.hidden=false;
 }
 function changeQuickPhase(value){
  if(!Object.hasOwn(data.phases,value))return;
  const question=state.visao==='tour-assistant'?story.querySelector('#rx-int-query')?.value:'';
  const hadAnswer=state.visao==='tour-assistant'&&!!story.querySelector('#rx-int-result')?.innerHTML;
  const open=[...story.querySelectorAll('.rx-tour-section[open],.rx-roster-section[open]')].map(x=>({id:x.id,label:x.querySelector('summary')?.textContent}));
  if(state.visao==='projecao'){state.projectionStage=value;state.projectionDay=null;state.fase=value;render(true);return;}
  if(state.visao==='panorama')state.visao='tour-overview';else if(state.visao==='fases')state.visao='media';
  Object.assign(state,{fase:value,rodada:null,quedas:null,rankMap:'',tourMap:'',tourDay:'',trendDay:'',trendGran:'auto',tourPage:'0',tourGame:''});
  render(true);
  for(const el of story.querySelectorAll('.rx-tour-section,.rx-roster-section'))if(open.some(x=>x.id&&x.id===el.id||x.label===el.querySelector('summary')?.textContent))el.open=true;
  if(question&&state.visao==='tour-assistant'){story.querySelector('#rx-int-query').value=question;if(hadAnswer)story.querySelector('#rx-int-result').innerHTML=ask(tournament,question,value);}
 }
 quickPhase?.addEventListener('change',()=>changeQuickPhase(quickPhase.value));

 function render(writeUrl=false){
  if(state.visao==='elenco'){state.tipo='teams';if(!Object.hasOwn(metrics.teams,state.metrica))state.metrica='points';}
  if(!Object.hasOwn(metrics[state.tipo],state.metrica))state.metrica=Object.keys(metrics[state.tipo])[0];
  if(tourViews.includes(state.visao)&&!['tour-records'].includes(state.visao)&&!['kills','damage','assists'].includes(state.tourMetric))state.tourMetric='kills';
  const tourArea=tournamentViews.has(state.visao),isTournament=tourViews.includes(state.visao)||state.visao==='tour-assistant';
  const area=tourArea?'torneio':state.tipo==='teams'?'equipes':'jogadores';
  for(const b of explorer.querySelectorAll('[data-area]')){b.setAttribute('aria-pressed',String(b.dataset.area===area));}
  for(const tab of tabs){tab.hidden=tourArea?!tournamentViews.has(tab.dataset.view):tournamentViews.has(tab.dataset.view)||(tab.dataset.view==='elenco'&&state.tipo!=='teams');}
  const isProjection=state.visao==='projecao';
  const isBetween=state.visao==='fases';
  const isPanorama=state.visao==='panorama';
  document.querySelector('.rx-page')?.setAttribute('data-rx-panorama-active',String(isPanorama));
  primarySearch.closest('.rx-search').hidden=isProjection||(isBetween&&state.betweenMode!=='all')||isPanorama;
  filterToggle.hidden=isProjection||(isBetween&&state.betweenMode!=='all')||isPanorama;
  filterFields.hidden=isProjection||(isBetween&&state.betweenMode!=='all')||isPanorama||filterToggle.getAttribute('aria-expanded')!=='true';
  if(isTournament){primarySearch.closest('.rx-search').hidden=true;filterToggle.hidden=true;filterFields.hidden=true;}
  controls.tipo.closest('label').hidden=true;
  primarySearch.placeholder=state.tipo==='teams'?'Buscar equipe':'Buscar jogador';primarySearch.dataset.searchType=state.tipo;
  for(const tab of tabs){
   const active=tab.dataset.view===state.visao;
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
   if(active)panel.setAttribute('aria-labelledby',tab.id);
  }
  syncScope();
  controls.fase.closest('label').hidden=true;
  controls.fase.innerHTML=options(Object.entries(data.phases).map(([id,p])=>[id,p.name]));
  controls.fase.value=state.fase;controls.tipo.value=state.tipo;
  controls.agregar.value=state.agregar;
  controls.agregar.closest('label').hidden=state.visao!=='media';
  document.getElementById('rx-size-control').hidden=true;
  if(state.visao==='tour-assistant'){renderAssistant(story,tournament,state);if(writeUrl)updateUrl();return;}
  if(state.visao==='overall'){renderOverall(story,tournament,state);if(writeUrl)updateUrl();return;}
  if(isTournament){renderTournament(story,tournament,state);if(writeUrl)updateUrl();announce.textContent=views[state.visao];return;}
  if(state.visao==='elenco'){state.tipo='teams';const ids=Object.keys(data.teams).filter(id=>data.phases[state.fase].rounds.some(r=>r.teams[id]?.length));if(!ids.includes(state.id))state.id=ids[0]||'';syncScope();if(writeUrl)updateUrl();story.innerHTML='<p class="rx-kicker">Elenco · '+esc(data.phases[state.fase].name)+'</p><h1 id="rx-headline">'+esc(data.teams[state.id]?.name||'Elenco')+'</h1><div class="rx-adv-controls"><label>Equipe<select data-advanced="id">'+options(ids.map(id=>[id,data.teams[id].name]))+'</select></label></div><section id="rx-roster" class="rx-roster"></section>';if(state.id){story.querySelector('[data-advanced="id"]').value=state.id;mountRoster(story.querySelector('#rx-roster'),data,state.id,state.fase,state.agregar);}return;}
  if(state.visao==='comparador'||state.visao==='ranking'){if(writeUrl)updateUrl();if(state.visao==='comparador')renderCompare(story,data,state);else renderRanking(story,data,state);return;}
  if(isProjection){
   if(writeUrl)updateUrl();
   showProjection();
   return;
  }
  if(isBetween){if(writeUrl)updateUrl();showBetween();return;}
  if(isPanorama){if(writeUrl)updateUrl();showPanorama();return;}
  const phase=data.phases[state.fase],metric=metrics[state.tipo][state.metrica];
  const byRound=state.visao==='rodada',evolution=state.visao==='evolucao';
  const totals=state.visao==='media'&&state.agregar==='total';
  const pool=comparison(phase,state.tipo,state.metrica,state.visao,state.quedas,totals?'total':'media');
  const {rows,observations,mean,falls,entities,sizes}=pool;
  const selected=rows.find(row=>row.id===state.id&&row.round?.number===state.rodada)
   ||rows.find(row=>row.id===state.id)||(!Object.hasOwn(data[state.tipo],state.id)?rows[0]:null);
  state.id=selected?.id||state.id;syncScope();
  if(byRound){
   state.rodada=selected?.round?.number||null;
   state.quedas=falls||null;
  }

  controls.fase.innerHTML=options(Object.entries(data.phases).map(([id,value])=>[id,phaseLabels[id]||value.name]));
  controls.quedas.innerHTML=options(sizes.map(size=>[size,String(size)]));
  for(const [key,control] of Object.entries(controls))control.value=state[key]??'';
  document.getElementById('rx-size-control').hidden=!byRound||sizes.length<2;
  const candidates=evolution?catalog.filter(entry=>entry.type===state.tipo&&entry.phases.has(state.fase)&&entry.id!==state.id):[];
  const byId=new Map(candidates.map(entry=>[entry.id,entry]));
  if(evolution)state.comparar=[...new Set(state.comparar)].filter(id=>byId.has(id)).slice(0,compareLimit-1);
  const compared=evolution?state.comparar.map((id,index)=>{
   const entry=byId.get(id);
   const name=state.tipo==='players'?`${entry.name} · ${entry.label}`:entry.name;
   return {id,name,row:rows.find(row=>row.id===id),color:`var(--rx-series-${index+1})`};
  }):[];
  const atLimit=compared.length>=compareLimit-1;
  const compareControl=selected&&candidates.length?`<div class="rx-chart-field rx-compare-field"><label for="rx-compare">Comparar com</label><div class="rx-search">
   <input id="rx-compare" type="search" role="combobox" autocomplete="off" aria-autocomplete="list" aria-expanded="false" aria-controls="rx-compare-results" aria-describedby="rx-compare-count" placeholder="${atLimit?'Limite de 4 atingido':state.tipo==='players'?'Buscar jogador':'Buscar equipe'}" ${atLimit?'disabled':''}>
   <div class="rx-suggestions" hidden><ul id="rx-compare-results" role="listbox" aria-label="Opções para comparar"></ul><p hidden>Nenhum participante encontrado nesta fase.</p></div>
  </div><small id="rx-compare-count">${compared.length+1}/${compareLimit}</small></div>`:'';
  const chips=compared.length?`<ul class="rx-compare-chips" aria-label="Participantes adicionados">${compared.map(entry=>`<li><button type="button" data-remove-compare="${esc(entry.id)}" aria-label="Remover ${esc(entry.name)} da comparação" style="--series-color:${entry.color}"><span>${esc(entry.name)}</span><b aria-hidden="true">×</b></button></li>`).join('')}</ul>`:'';
  const metricControl=`<div class="rx-chart-tools"><div class="rx-chart-field"><label for="rx-metric">Métrica</label><select id="rx-metric">${options(Object.entries(metrics[state.tipo]).map(([key,entry])=>[key,entry.label]))}</select></div>${compareControl}</div>`;
  if(writeUrl)updateUrl();
  if(!selected){
   const subject=Object.hasOwn(data[state.tipo],state.id)?meta(state.id).name:'';
   const message=subject
    ? `${subject} ainda não tem dados de ${metric.label.toLowerCase()} neste recorte.`
    : `Ainda não há resultados de ${metric.label.toLowerCase()} para ${views[state.visao]} nesta fase.`;
   const best=byRound?rows[0]:null;
   const recordLink=best?`<button type="button" class="rx-empty-record" data-row="${esc(best.id)}" data-round="${best.round.number}">Ver a melhor marca da fase</button>`:'';
   announce.textContent=message;
   story.innerHTML=`<div class="rx-empty"><h1 id="rx-headline">${esc(subject||phase.name)}</h1><p>${esc(message)}</p>${recordLink}</div>${metricControl}${byRound?extraRecords(data,state,metrics)+recordHistory(data,state)+(state.tipo==="teams"?recovery(data,state):""):""}`;
   story.querySelector('#rx-metric').value=state.metrica;
   return;
  }

  const person=meta(selected.id),teamInfo=team(selected.id);
  const pickedScore=format(selected.value,!byRound&&!totals);
  const ratio=mean>0?selected.value/mean:null;
  const roundDetails=byRound?`${selected.round.phaseName||''} · Dia ${selected.round.day} · R${selected.round.sourceNumber||selected.round.number} · ${dateFormat.format(new Date(selected.round.date+'T12:00:00Z'))}`:`${phase.rounds.reduce((total,round)=>total+(round[state.tipo][selected.id]?.length||0),0)} quedas disputadas`;
  const portrait=state.tipo==='players'&&path(person.photo)?`<img class="rx-photo" src="${esc(path(person.photo))}" width="480" height="480" alt="${esc(person.name)}">`:emblem(selected.id,'rx-team-portrait');
  const visible=rows.slice(0,5);
  if(!visible.includes(selected))visible.push(selected);
  const maximum=Math.max(rows[0].value,mean);
  const bestDrop=byRound?selected.series.reduce((top,row)=>row.value>top.value?row:top):null;
  const sampling=byRound
   ? `${observations} desempenhos em rodadas de ${falls} quedas · ${entities} ${state.tipo==='players'?'jogadores':'equipes'}`
   : `${observations} participações em quedas · ${entities} ${state.tipo==='players'?'jogadores':'equipes'}`;
  const comparisonCopy=ratio===null?'':ratio>1
   ? `<p class="rx-insight"><strong>${number.format(ratio)}×</strong> a média da fase.</p>`
   : ratio===1?'<p class="rx-insight">Igual à média da fase.</p>':`<p class="rx-insight"><strong>${number.format((1-ratio)*100)}%</strong> abaixo da média da fase.</p>`;
  const peak=Math.max(...selected.series.map(row=>row.value));
  const summaries=Object.values(metrics[state.tipo]).map(entry=>{
   const series=byRound
    ? dropsFor(selected.round,state.tipo,selected.id,entry.column)
    : phase.rounds.flatMap(round=>dropsFor(round,state.tipo,selected.id,entry.column));
   const available=byRound?isFullRound(selected.round,series):series.length>0;
   const total=available?sum(series.map(drop=>drop.value)):null;
   const meanByDrop=available&&!byRound?`<small>${decimal.format(total/series.length)} por queda</small>`:'';
   return `<div><dt>${entry.shortLabel||entry.label}</dt><dd><strong>${total===null?'—':number.format(total)}</strong>${meanByDrop}</dd></div>`;
  }).join('');
  const headline=`<a href="${profile(selected.id)}">${esc(person.name)}</a>${byRound?` fez <strong>${pickedScore} ${metric.unit}</strong> <span class="rx-measure">em ${falls} quedas</span>`:''}`;
  const rankLabel=byRound?'no recorte':`em ${metric.shortLabel?.toLowerCase()||metric.label.toLowerCase()} ${totals?'totais':'por queda'}`;

  story.innerHTML=`
   <header class="rx-hero">
    <div>
     <p class="rx-kicker">${esc(phase.name)} · ${views[state.visao]}</p>
     <h1 id="rx-headline">${headline}</h1>
     <p class="rx-subtitle">${esc(roundDetails)}${evolution?'':` · <strong>${selected.rank}º ${rankLabel}</strong>`}</p>
     ${overallBadge(tournament,state.tipo,selected.id,state.fase)}
     <dl class="rx-metrics" aria-label="${byRound?'Totais da rodada':'Totais e médias da fase'}">${summaries}</dl>
    </div>
    <div class="rx-identity">
     <div class="rx-profile-copy">
      ${state.tipo==='players'?emblem(selected.id):''}
      <a href="${BASE}equipe?time=${encodeURIComponent(state.tipo==='players'?person.teamId:selected.id)}">${esc(teamInfo.name)}</a>
      ${person.role?`<span>${esc(person.role)}</span>`:''}
     </div>
     ${portrait}
    </div>
   </header>
   ${metricControl}${chips}
   ${evolution?evolutionChart(selected,metric,person.name,mean,compared):`
   <div class="rx-panels${byRound?'':' rx-panels-campaign'}">
    <section class="rx-panel" aria-labelledby="rx-ranking-title">
     <h2 id="rx-ranking-title">${byRound?'As melhores marcas':(totals?'Maiores totais do recorte':'Melhores médias da fase')}</h2>
     <p>${metric.label} · ${byRound?`Rodadas de ${falls} quedas`:totals?'Total acumulado':'Média por queda'}</p>
     <ol class="rx-ranking">
      ${visible.map(row=>`<li><button type="button" data-row="${esc(row.id)}" data-round="${row.round?.number||''}" aria-pressed="${row===selected}">
        <span class="rx-bar-label">${emblem(row.id)}<span><strong>${row.rank}º ${esc(meta(row.id).name)}</strong><small>${esc(team(row.id).abbreviation)} · ${row.round?`${row.round.phaseName||''} · Dia ${row.round.day} · R${row.round.sourceNumber||row.round.number}`:`${row.count} quedas`}</small></span><b>${format(row.value,!byRound&&!totals)}</b></span>
        <span class="rx-bar" aria-hidden="true"><i style="--fill:${bar(row.value,maximum)}%"></i><i class="rx-mean-tick" style="--mark:${bar(mean,maximum)}%"></i></span>
       </button></li>`).join('')}
     </ol>
     <p class="rx-legend"><i aria-hidden="true"></i> Média da fase</p>
    </section>
    <section class="rx-panel" aria-labelledby="rx-context-title">
     <h2 id="rx-context-title">Em relação à média</h2><p>${metric.label} · ${byRound?'Por rodada':totals?'Total por participante':'Por queda'}</p>
     <div class="rx-duel">
      <div class="rx-duel-featured"><span>${esc(person.name)}</span><strong>${pickedScore}</strong><span class="rx-bar" aria-hidden="true"><i style="--fill:${bar(selected.value,Math.max(selected.value,mean))}%"></i></span></div>
      <div><span>Média da fase</span><strong>${decimal.format(mean)}</strong><span class="rx-bar" aria-hidden="true"><i style="--fill:${bar(mean,Math.max(selected.value,mean))}%"></i></span></div>
     </div>
     ${comparisonCopy}
     <p class="rx-sample">${sampling}</p>
    </section>
    ${byRound?`<section class="rx-panel" aria-labelledby="rx-detail-title">
     <h2 id="rx-detail-title">Queda a queda</h2>
     <p>${metric.label} · ${esc(person.name)}</p>
     <ol class="rx-series" style="--columns:${Math.min(selected.series.length,6)}">
      ${selected.series.map(row=>`<li class="${row.value===peak?'rx-peak':''}" title="${esc(row.label)}"><strong>${number.format(row.value)}</strong><span class="rx-column" aria-hidden="true"><i style="--fill:${bar(row.value,peak)}%"></i></span><span aria-label="Queda ${row.number}">Q${row.number}</span></li>`).join('')}
     </ol>
     <p class="rx-detail-note"><strong>${number.format(bestDrop.value)} ${metric.unit}</strong> na queda ${bestDrop.number}${bestDrop.label?` · ${esc(bestDrop.label)}`:''}.</p>
    </section>`:''}
   </div>`}
   ${state.visao==="media"&&state.tipo==="teams"?'<section id="rx-roster" class="rx-roster" aria-label="Desempenho do elenco"></section>':""}
   ${state.visao==="media"?extraCampaign(data,state,metrics)+advancedCampaign(data,state):""}${byRound?extraRecords(data,state,metrics)+recordHistory(data,state)+(state.tipo==="teams"?recovery(data,state):""):""}
   <footer class="rx-method">
    <p>${byRound?'A média inclui todos os desempenhos completos com o mesmo número de quedas.':'As médias consideram apenas as quedas com dados da métrica selecionada. No modo totais, a referência é o total médio por participante.'}
    ${evolution?'A média da fase inclui todos os participantes da categoria selecionada.':''}
    ${state.tipo==='teams'&&state.metrica==='points'?'Os pontos mostram o placar obtido nas quedas. Penalidades administrativas constam na classificação oficial.':''}</p>
    ${data.updatedAt?`<small>Resultados cadastrados até ${dateFormat.format(new Date(data.updatedAt+'T12:00:00Z'))}.</small>`:''}
  </footer>`;
  story.querySelector('#rx-metric').value=state.metrica;
  if(state.visao==='media'&&state.tipo==='teams')mountRoster(story.querySelector('#rx-roster'),data,state.id,state.fase,state.agregar);
  const compareInput=story.querySelector('#rx-compare');
  if(compareInput&&!atLimit){
   attachSearch(compareInput,candidates.filter(entry=>!state.comparar.includes(entry.id)),entry=>{
    state.comparar.push(entry.id);
    render(true);
    story.querySelector('#rx-compare:not(:disabled), .rx-compare-chips li:last-child button')?.focus({preventScroll:true});
   });
  }
  if(writeUrl)announce.textContent=`${views[state.visao]} · ${person.name} · ${metric.label}${compared.length?` · Comparação com ${compared.map(entry=>entry.name).join(', ')}`:''}`;
 }

 filterToggle.addEventListener('click',()=>{
  filterFields.hidden=!filterFields.hidden;
  filterToggle.setAttribute('aria-expanded',String(!filterFields.hidden));
 });
 filterFields.addEventListener('change',event=>{
  const key=event.target.name;
  if(!Object.hasOwn(controls,key))return;
  state[key]=key==='quedas'?Number(event.target.value):event.target.value;
  state.rodada=null;
  if(key==='fase'||key==='tipo')state.quedas=null;
  if(key==='tipo'){
   state.duel='';state.rankMetric='';state.rankRole='';
   state.id='';
   state.comparar=[];
   state.metrica=Object.keys(metrics[state.tipo])[0];
  }
  render(true);
 });
 story.addEventListener('submit',event=>{if(!event.target.matches('[data-int-form]'))return;event.preventDefault();const q=story.querySelector('#rx-int-query').value,phase=story.querySelector('[data-int-filter="askPhase"]').value;story.querySelector('#rx-int-result').innerHTML=ask(tournament,q,phase);});
 story.addEventListener('change',event=>{
  const ik=event.target.dataset.intFilter;if(ik){if(ik==='askPhase'){changeQuickPhase(event.target.value);return;}state[ik]=event.target.value;render(true);story.querySelector('[data-int-filter="'+ik+'"]')?.focus({preventScroll:true});return;}
  const tf=event.target.dataset.tourFilter;if(tf){state[tf]=event.target.value;if(tf==='tourMin')state[tf]=String(Math.min(249,Math.max(1,Math.trunc(Number(state[tf])||1))));if(tf==='fase'){state.tourMap='';state.tourDay='';state.trendDay='';state.trendGran='auto';}if(tf==='trendDay'&&state.trendDay)state.trendGran='drop';if(tf==='tourType'){state.tourMetric='kills';}if(['fase','tourMap','tourDay','tourGameOrder'].includes(tf)){state.tourPage='0';state.tourGame='';}const open=[...story.querySelectorAll('.rx-tour-section[open]')].map(x=>x.querySelector('summary')?.textContent);render(true);for(const x of story.querySelectorAll('.rx-tour-section'))if(open.includes(x.querySelector('summary')?.textContent))x.open=true;story.querySelector('[data-tour-filter="'+tf+'"]')?.focus({preventScroll:true});return;}
  const k=event.target.dataset.advanced;
  if(k){state[k]=event.target.value;if(k==='rankMin')state[k]=String(Math.min(116,Math.max(1,Math.trunc(Number(state[k])||1))));if(k==='fase'){state.rodada=null;state.quedas=null;state.rankMap='';}if(k==='tipo'){state.id='';state.duel='';state.rankMetric='';state.rankRole='';state.metrica=Object.keys(metrics[state.tipo])[0];state.comparar=[];}render(true);return;}
  if(event.target.id!=='rx-metric')return;
  state.metrica=event.target.value;
  render(true);
  story.querySelector('#rx-metric')?.focus({preventScroll:true});
 });
 story.addEventListener('click',event=>{
  const example=event.target.closest('[data-int-example]');if(example){const q=example.dataset.intExample;story.querySelector('#rx-int-query').value=q;story.querySelector('#rx-int-result').innerHTML=ask(tournament,q,story.querySelector('[data-int-filter="askPhase"]').value);return;}
  const tb=event.target.closest('[data-tour-view],[data-tour-map],[data-tour-map-games],[data-tour-match],[data-tour-close],[data-tour-page],[data-tour-export]');if(tb){const b=tb.dataset;if(b.tourExport){exportTournament(tournament,state,b.tourExport);return;}if(b.tourView){state.visao=b.tourView;}if(b.tourMap){state.tourMap=b.tourMap;state.visao='tour-maps';}if(b.tourMapGames){state.tourMap=b.tourMapGames;state.tourDay='';state.tourPage='0';state.tourGame='';state.visao='tour-games';}if(b.tourMatch){const g=tournament.games.find(g=>g.key===b.tourMatch);if(g&&state.fase!=='geral'&&state.fase!==g.phase)state.fase=g.phase;state.tourGame=b.tourMatch;state.visao='tour-games';}if(b.tourClose)state.tourGame='';if(b.tourPage!==undefined){state.tourPage=b.tourPage;state.tourGame='';}render(true);if(b.tourMatch)story.querySelector('.rx-tour-game-detail')?.scrollIntoView({block:'start'});return;}
  const between=event.target.closest('[data-between-mode]');if(between){state.betweenMode=between.dataset.betweenMode;render(true);return;}
  const heat=event.target.closest('[data-heat]');if(heat){story.querySelector('#rx-heat-detail').innerHTML=heatDetail(data,state,Number(heat.dataset.heat));return;}
  const exportButton=event.target.closest('[data-rank-export]');if(exportButton){exportRanking(data,state,exportButton.dataset.rankExport);return;}
  const action=event.target.closest('[data-rx-pick],[data-rx-view],[data-rx-slot]');
  if(action){
   if(action.hasAttribute('data-rx-slot')){state.id=action.dataset.rxSlot;state.tipo='teams';state.metrica='points';render(true);return;}
   if(action.dataset.rxPick){state.id=action.dataset.rxPick;state.tipo=action.dataset.rxType||state.tipo;state.fase=action.dataset.rxPhase||state.fase;state.metrica=action.dataset.rxMetric||Object.keys(metrics[state.tipo])[0];state.rodada=null;state.quedas=null;state.comparar=[];}
   state.visao=action.dataset.rxView||'media';if(state.visao==='fases')state.betweenMode='all';render(true);return;
  }
  const remove=event.target.closest('[data-remove-compare]');
  if(remove){
   state.comparar=state.comparar.filter(id=>id!==remove.dataset.removeCompare);
   render(true);
   story.querySelector('#rx-compare')?.focus({preventScroll:true});
   return;
  }
  const button=event.target.closest('[data-row]');
  if(!button)return;
  state.id=button.dataset.row;
  state.rodada=Number(button.dataset.round)||null;
  render(true);
  story.querySelector('[data-row][aria-pressed="true"]')?.focus({preventScroll:true});
 });
 const remembered={teams:'',players:''};
 for(const b of explorer.querySelectorAll('[data-area]'))b.addEventListener('click',()=>{const area=b.dataset.area;if(!tournamentViews.has(state.visao))remembered[state.tipo]=state.id;if(area==='torneio'){state.visao='tour-overview';}else{state.tipo=area==='equipes'?'teams':'players';state.id=remembered[state.tipo]||'';state.visao='media';state.metrica=Object.keys(metrics[state.tipo])[0];state.comparar=[];state.duel='';state.rankMetric='';state.rankRole='';state.rodada=null;state.quedas=null;state.betweenMode='all';}render(true);});
 for(const [index,tab] of tabs.entries()){
  tab.addEventListener('click',()=>{
   state.visao=tab.dataset.view;
   render(true);
  });
  tab.addEventListener('keydown',event=>{
   const visible=tabs.filter(t=>!t.hidden),idx=visible.indexOf(tab),next={ArrowLeft:(idx+visible.length-1)%visible.length,ArrowRight:(idx+1)%visible.length,Home:0,End:visible.length-1}[event.key];
   if(next===undefined)return;
   event.preventDefault();
   visible[next].click();
   visible[next].focus();
  });
 }
 window.addEventListener('popstate',()=>{read();render();});
 document.getElementById('rx-open-panorama')?.addEventListener('click',()=>{
  state.visao='tour-overview';
  render(true);
  document.getElementById('rx-tab-tour-overview')?.focus({preventScroll:true});
 });
 read();
 render();
 attachSearch(primarySearch,catalog,({type,id,phases})=>{
  const candidates=[...new Set([state.fase,...phases])].filter(phase=>phases.has(phase));
  if(state.visao==='comparador'||state.visao==='ranking'||(state.visao==='fases'&&state.betweenMode==='all')){if(type!==state.tipo){state.duel='';state.rankMetric='';state.rankRole='';}state.tipo=type;state.id=id;state.fase=candidates[0]||'geral';state.metrica=Object.keys(metrics[type])[0];if(state.visao==='ranking')state.visao='media';render(true);return;}
  const keys=Object.keys(metrics[type]);
  const metric=type===state.tipo?state.metrica:keys[0];
  for(const fase of candidates){
   const phase=data.phases[fase];
   for(const visao of new Set([state.visao,'media'])){
    for(const metrica of new Set([metric,...keys])){
     const pool=comparison(phase,type,metrica,visao,state.quedas);
     let result=pool.rows.find(row=>row.id===id);
     if(!result&&visao==='rodada'){
      for(const size of pool.sizes.filter(size=>size!==pool.falls)){
       result=comparison(phase,type,metrica,visao,size).rows.find(row=>row.id===id);
       if(result)break;
      }
     }
     if(!result)continue;
     if(type!==state.tipo)state.comparar=[];
     Object.assign(state,{fase,tipo:type,visao,metrica,id,rodada:result.round?.number||null,quedas:result.round?.expected||null});
     render(true);
     return;
    }
   }
  }
 });
 explorer.hidden=false;
}

function evolutionChart(selected,metric,name,mean,compared){
 const entries=[{name,row:selected,color:'var(--rx-highlight)'},...compared]
  .filter(entry=>entry.row).map(entry=>({...entry,rounds:new Map(entry.row.series.map(round=>[round.number,round]))}));
 const roundNumbers=[...new Set(entries.flatMap(entry=>[...entry.rounds.keys()]))].sort((a,b)=>a-b);
 const hasMissingRounds=entries.some(entry=>entry.rounds.size<roundNumbers.length);
 const noData=compared.filter(entry=>!entry.row);
 const max=Math.max(selected.value,mean,...entries.flatMap(entry=>entry.row.series.map(round=>round.value)));
 const countLabel=count=>`${count} ${count===1?'queda':'quedas'}`;
 const lane=(entry,number)=>{
  const round=entry.rounds.get(number);
  const detail=round?countLabel(round.count):'Sem registro nesta rodada';
  return `<div class="rx-trend-lane" style="--series-color:${entry.color}"><span class="rx-bar" aria-hidden="true"><i style="--fill:${bar(round?.value??0,max)}%"></i></span><strong class="rx-trend-value" title="${detail}">${round?decimal.format(round.value):'—'}<span class="rx-sr-only"> · ${esc(entry.name)} · ${detail}</span></strong></div>`;
 };
 return `<section class="rx-evolution" aria-labelledby="rx-evolution-title">
  <h2 id="rx-evolution-title">Rodada a rodada</h2>
  <p>${metric.label} por queda</p>
  <div class="rx-trend-legend">
   <p class="rx-legend rx-legend-primary"><i aria-hidden="true"></i> Média de ${esc(name)} · ${decimal.format(selected.value)} por queda</p>
   <p class="rx-legend rx-legend-phase"><i aria-hidden="true"></i> Média da fase · ${decimal.format(mean)} por queda</p>
   ${entries.slice(1).map(entry=>`<p class="rx-legend rx-legend-other" style="--series-color:${entry.color}"><i aria-hidden="true"></i> ${esc(entry.name)} · média de ${decimal.format(entry.row.value)} por queda</p>`).join('')}
  </div>
  ${noData.length?`<p class="rx-compare-note">Sem dados de ${metric.label.toLowerCase()} nesta fase para ${noData.map(entry=>esc(entry.name)).join(', ')}.</p>`:''}
  <div class="rx-trend${entries.length>1?' rx-trend-compare':''}">
   <span class="rx-trend-guide" aria-hidden="true"><i class="rx-mean-tick rx-mean-phase" style="--mark:${bar(mean,max)}%"></i><i class="rx-mean-tick rx-mean-primary" style="--mark:${bar(selected.value,max)}%"></i></span>
   <ol>
    ${roundNumbers.map(number=>{
     const round=entries.find(entry=>entry.rounds.has(number)).rounds.get(number);
     return `<li><span class="rx-trend-label"><strong>Rodada ${number}</strong><small>${esc(round.label)}${entries.length===1?` · ${countLabel(round.count)}`:''}</small></span><div class="rx-trend-lanes">${entries.map(entry=>lane(entry,number)).join('')}</div></li>`;
    }).join('')}
   </ol>
  </div>
  ${hasMissingRounds?'<p class="rx-compare-note">— Sem registro na rodada.</p>':''}
 </section>`;
}

function searchCatalog(data){
 const phasesByEntity=new Map();
 for(const [phase,{rounds}] of Object.entries(data.phases)){
  for(const round of rounds){
   for(const type of ['players','teams']){
    for(const [id,drops] of Object.entries(round[type])){
     if(!drops.some(row=>row.slice(1).some(Number.isFinite)))continue;
     const key=type+':'+id;
     if(!phasesByEntity.has(key))phasesByEntity.set(key,new Set());
     phasesByEntity.get(key).add(phase);
    }
   }
  }
 }
 const catalog=[];
 for(const type of ['players','teams']){
  for(const [id,entity] of Object.entries(data[type])){
   const phases=phasesByEntity.get(type+':'+id);
   if(!phases)continue;
   const team=type==='teams'?entity:data.teams[entity.teamId];
   const terms=type==='teams'?[entity.name,entity.abbreviation,id]:[entity.name];
   catalog.push({type,id,phases,name:entity.name,label:type==='teams'?'Equipe':team?.abbreviation||'Jogador',terms:terms.filter(Boolean).map(normalizeSearch)});
  }
 }
 return catalog;
}

function attachSearch(input,catalog,select){
 const container=input.closest('.rx-search');
 const list=document.getElementById(input.getAttribute('aria-controls'));
 const popup=list.closest('.rx-suggestions');
 const empty=popup.querySelector('p');
 let matches=[],active=-1;

 function close(){
  popup.hidden=true;
  input.setAttribute('aria-expanded','false');
  input.removeAttribute('aria-activedescendant');
  active=-1;
 }
 function complete(index){
  const selected=matches[index];
  if(!selected)return;
  close();
  input.value='';
  select(selected);
 }
 function show(){
  const query=normalizeSearch(input.value);
  if(!query){close();return;}
  matches=catalog.filter(entry=>!input.dataset.searchType||entry.type===input.dataset.searchType).map(entry=>({entry,score:Math.min(...entry.terms.map(term=>term===query?0:term.startsWith(query)?1:term.includes(query)?2:3))}))
   .filter(row=>row.score<3).sort((a,b)=>a.score-b.score||a.entry.name.localeCompare(b.entry.name,'pt-BR'))
   .slice(0,7).map(row=>row.entry);
  list.innerHTML=matches.map((entry,index)=>`<li id="${list.id}-${index}" role="option" aria-selected="false" data-result="${index}"><strong>${esc(entry.name)}</strong><span>${esc(entry.label)}</span></li>`).join('');
  empty.hidden=matches.length>0;
  active=-1;
  input.removeAttribute('aria-activedescendant');
  input.setAttribute('aria-expanded','true');
  popup.hidden=false;
 }

 input.addEventListener('input',show);
 input.addEventListener('focus',show);
 input.addEventListener('keydown',event=>{
  if(event.key==='Escape'||event.key==='Tab'){close();return;}
  if(event.key==='Enter'&&!popup.hidden&&matches.length){
   event.preventDefault();
   complete(Math.max(active,0));
  }
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  if(popup.hidden)show();
  if(!matches.length||popup.hidden)return;
  event.preventDefault();
  const next=event.key==='ArrowDown'?active+1:active<0?matches.length-1:active-1;
  active=(next+matches.length)%matches.length;
  [...list.children].forEach((option,index)=>option.setAttribute('aria-selected',String(index===active)));
  input.setAttribute('aria-activedescendant',list.children[active].id);
  list.children[active].scrollIntoView?.({block:'nearest'});
 });
 list.addEventListener('click',event=>{
  const target=event.target.closest('[data-result]');
  if(target)complete(Number(target.dataset.result));
 });
 list.addEventListener('mousedown',event=>event.preventDefault());
 container.addEventListener('focusout',event=>{
  if(!container.contains(event.relatedTarget))close();
 });
}

if(typeof document!=='undefined'){
 const url=new URL('./resumo.json?v=20261129-raiox-damage-complete-v1',import.meta.url);
 fetch(url,{cache:'no-cache'}).then(response=>{
  if(!response.ok)throw Error('Dados indisponíveis');
  return response.json();
 }).then(boot).catch(()=>{
  document.getElementById('rx-story').innerHTML='<div class="rx-empty"><h1 id="rx-headline">Raio-X do Mundial</h1><p>Não foi possível carregar os resultados agora. Recarregue a página para tentar novamente.</p></div>';
 });
}
