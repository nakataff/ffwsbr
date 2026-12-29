/* Annual player history uses only already-associated editions.
 * Copa's small existing player snapshot is loaded only when the section is opened.
 * Unknown is NOT zero; no guessing from team lineups or event standings.
 */
(()=>{'use strict';
 const LBFF_YEAR=Object.freeze({1:2020,2:2020,3:2020,4:2021,5:2021,6:2021,7:2022,8:2022,9:2023});
 const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
 const compact=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
 const numeric=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null;
 const formatted=value=>Number(value).toLocaleString('pt-BR');
 function yearFor(edition){
  const explicit=numeric(edition.year);
  if(explicit>=2010&&explicit<=2100)return explicit;
  const name=String(edition.edition||edition.name||'').replace(/^WB(\d{2})([FS]\d)$/i,'WB 20$1 $2'),date=String(edition.date||edition.startDate||'');
  const match=(name+' '+date).match(/20\d{2}/);
  if(match)return Number(match[0]);
  const lbff=name.match(/\bLBFF\s*([1-9])\b/i);
  if(lbff)return LBFF_YEAR[Number(lbff[1])]||null;
  return null;
 }
 // Números só da final. Quem não jogou nenhuma queda da final fica sem registro.
 function finalStats(stats){
  const kills=numeric(stats?.kills),matches=numeric(stats?.matches);
  if(kills===null||!matches)return null;
  // Dano zero numa final jogada é dado não informado; sem dano, assistência zero também não é.
  const damage=numeric(stats.damage)||null,assists=numeric(stats.assists);
  return {kills,matches,damage,assists:assists||(damage!==null?assists:null)};
 }
 function recordFor(edition){
  const name=String(edition.edition||edition.name||'').trim();
  if(!name||/n[aã]o iniciad|sem participa[cç][aã]o|a iniciar|n[aã]o disputad/i.test(String(edition.status||'')))return null;
  const kills=numeric(edition.kills),matches=numeric(edition.matches);
  // A genuine 0-kill event has at least one match. A placeholder 0/0 is unknown.
  const known=kills!==null&&(kills>0||(matches!==null&&matches>0));
  return {name,year:yearFor(edition),kills:known||edition.confirmedZero?kills:null,matches:matches>0||edition.confirmedZero?matches:null,damage:known||matches>0||numeric(edition.damage)>0||edition.confirmedZero?numeric(edition.damage):null,assists:known||matches>0||numeric(edition.assists)>0||edition.confirmedZero?numeric(edition.assists):null,team:edition.team||'',result:edition.result||'',status:edition.status||'',final:finalStats(edition.stages?.final),key:compact(name)};
 }
 function collect(p){
  const results=[],seen=new Map();
  function add(item){
   const row=recordFor(item);if(!row)return;
   const canonical=row.key.replace(/^ffwsbr(?:asil)?/,'wb').replace(/^wb(\d{2})([fs]\d)$/,'wb20$1$2').replace(/^copafreefire/,'copaff').replace(/^globalseries2026$/,'ffwsglobalfinals2026');const key=(row.year||'?')+':'+canonical;
   if(seen.has(key)){
    const previous=results[seen.get(key)];
    for(const metric of ['kills','matches','damage','assists']){
     if(previous[metric]===null&&row[metric]!==null)previous[metric]=row[metric];
    }
    previous.final||=row.final;
    if(!previous.team&&row.team)previous.team=row.team;else if(previous.team&&row.team&&compact(previous.team)!==compact(row.team))previous.teamConflict=true;
    if(!previous.result&&row.result)previous.result=row.result;
    return;
   }
   seen.set(key,results.length);results.push(row);
  }
  (Array.isArray(p?.editions)?p.editions:[]).forEach(add);(p?.competitions||[]).forEach(add);
  // A WB 2026 guarda as fases fora da lista de edições do perfil.
  for(const [name,stages] of [['WB 2026 S2',p?.s2?.stages],['WB 2026 S1',p?.wb2026s1Stages]]){
   const row=results.find(item=>item.year===2026&&compact(item.name).replace(/^ffwsbr(?:asil)?/,'wb')===compact(name));
   if(row&&row.matches)row.final||=finalStats(stages?.final);
  }
  if(p?.global2026){
   const world=p.global2026;
   const s=window.CFF_GLOBAL_2026_BRIDGE?.recordedStats(world,'geral')||world.stats?.geral;
   add({edition:'FFWS Global Finals 2026',year:2026,team:p.global2026.team?.name,
     result:world.result?.label,confirmedZero:s?.matches===0,kills:s?.kills,matches:s?.matches,damage:s?.damage,assists:s?.assists,stages:world.stats,status:'Participação no Mundial 2026'});
  }
  if(window.CFF_COPA_2026_BRIDGE?.eligible(p)){
   const c=p.copa2026?.stats?.geral||null;
   add({edition:'Copa FF 2026',year:2026,team:p.copa2026?.team||'',
     kills:c?.kills,matches:c?.matches,damage:c?.damage,assists:c?.assists,stages:p.copa2026?.stats,status:'Participação na Copa FF 2026'});
  }
  return results.sort((a,b)=>(b.year||0)-(a.year||0)||a.name.localeCompare(b.name,'pt-BR'));
 }
 const METRICS=[['kills','abates','abate'],['matches','quedas','queda'],['damage','dano','dano'],['assists','assistências','assistência']];
 // O nome curto só aparece em telas estreitas, onde "assistências" não cabe na coluna.
 const metricLabel=(key,label)=>key==='assists'?'<span class="player-year-longo">'+label+'</span><span class="player-year-curto" aria-hidden="true">assist.</span>':label;
 function metricCell(row,[key,plural,singular]){
  const value=row[key];
  return '<div class="player-year-num is-'+key+(value===null?' is-unknown':'')+'"><b>'+(value===null?'?':formatted(value))+'</b> <small>'+metricLabel(key,value===1?singular:plural)+'</small></div>';
 }
 function totalCell(entries,[key,plural,singular]){
  const known=entries.filter(row=>row[key]!==null),total=known.reduce((sum,row)=>sum+row[key],0);
  return '<span class="player-year-num is-'+key+'"><b>'+formatted(total)+'</b> <small>'+metricLabel(key,total===1?singular:plural)+'</small>'+(known.length<entries.length?' <em>parcial</em>':'')+'</span>';
 }
 function rowMarkup(row,metrics){
  const details=[row.team,row.result,row.status==='Elenco registrado'?row.status:''].filter(Boolean).map(text=>'<small>'+escapeHTML(text)+'</small>').join('');
  const known=metrics.some(([key])=>row[key]!==null);
  return '<div class="player-year-row"><div class="player-year-edition"><img class="pi-event-logo" alt="" loading="lazy" data-tournament-name="'+escapeHTML(row.name)+'" src="'+escapeHTML(window.cffResolveTournamentLogo?.(row.name)||'/trofeu.webp')+'"><div><strong>'+escapeHTML(row.name)+'</strong>'+details+'</div></div>'+
   '<div class="player-year-nums">'+(known?metrics.map(metric=>metricCell(row,metric)).join(''):'<p class="player-year-vazio">Números sem registro</p>')+'</div></div>';
 }
 const yearKey=row=>row.year==null?'Ano não informado':String(row.year);
 function yearMarkup(year,all,onlyFinal=false,open=true){
  const finals=all.filter(row=>row.final);
  onlyFinal=onlyFinal&&finals.length>0;
  const entries=onlyFinal?finals.map(row=>({...row,...row.final})):all;
  const outside=onlyFinal?all.filter(row=>!row.final).map(row=>row.name):[];
  // Uma coluna sem nenhum número no ano inteiro não aparece.
  const metrics=METRICS.filter(([key])=>entries.some(row=>row[key]!==null));
  const option=(value,label)=>'<button type="button" data-year-stage="'+value+'" aria-pressed="'+((value==='final')===onlyFinal)+'">'+label+'</button>';
  const count=entries.length+(onlyFinal?(entries.length===1?' final':' finais'):' ediç'+(entries.length===1?'ão':'ões'));
  // O filtro fica fora do summary para o toque nele não abrir nem fechar o ano.
  return '<div class="player-year-block" data-year-block="'+escapeHTML(year)+'"><details class="player-year-group"'+(open?' open':'')+'><summary class="player-year-head"><div class="player-year-title"><h3>'+escapeHTML(year)+'</h3><span>'+count+'</span></div>'+
   '<div class="player-year-nums">'+(metrics.length?metrics.map(metric=>totalCell(entries,metric)).join(''):'<span class="player-year-vazio">Números sem registro</span>')+'</div></summary>'+
   '<div class="player-year-rows">'+entries.map(row=>rowMarkup(row,metrics)).join('')+(outside.length?'<p class="player-year-fora">Sem registro do jogador na final: '+escapeHTML(outside.join(', '))+'.</p>':'')+'</div></details>'+
   (finals.length?'<div class="player-year-filtro" role="group" aria-label="Fases de '+escapeHTML(year)+'">'+option('all','Todos')+option('final','Final')+'</div>':'')+'</div>';
 }
 function content(p,view=new Map()){
  const years=new Map();
  collect(p).forEach(r=>{const key=yearKey(r);if(!years.has(key))years.set(key,[]);years.get(key).push(r)});
  return years.size?[...years].map(([year,entries])=>yearMarkup(year,entries,view.get(year)?.final,view.get(year)?.open)).join(''):'<p class="season-empty">Ainda não há competições registradas para este jogador.</p>';
 }
 function markup(p){
  const count=collect(p).length;
  if(!count)return '';
  return '<details class="profile-section player-year-history-details" data-player-year-history>'+
    '<summary class="profile-history-summary"><div><h2>Histórico por ano</h2><p>'+count+' competiç'+(count===1?'ão':'ões')+' · abates, quedas, dano e assistências por edição</p></div><span class="profile-history-action"><span class="when-closed">Expandir</span><span class="when-open">Recolher</span><b aria-hidden="true">⌄</b></span></summary>'+
    '<p class="player-year-help">O símbolo <strong>?</strong> indica um dado indisponível. Total <strong>parcial</strong> soma só as edições do ano que têm esse número.</p>'+
    '<div class="player-year-history-content" data-player-year-content>'+content(p)+'</div></details>';
 }
 // As fases da WB 2026 S1 ficam num resumo só; os totais precisam bater com o perfil.
 async function loadFirstSplit(p){
  const row=collect(p).find(item=>item.year===2026&&/^(?:wb|ffwsbr(?:asil)?)2026s1$/.test(item.key));
  if(!row||!row.matches||row.final||p.wb2026s1Stages)return;
  const response=await fetch('/ffws-br-2026-s1/player-stats.json?v=20260817',{cache:'default'});
  if(!response.ok)throw Error('Fases indisponíveis');
  const same=Object.entries((await response.json()).players||{}).filter(([,item])=>item.kills===row.kills&&item.matches===row.matches);
  const names=new Set([p.id,p.name,...(p.aliases||[])].map(compact));
  const match=same.find(([id,item])=>names.has(compact(id))||names.has(compact(item.name)))||(same.length===1?same[0]:null);
  if(match)p.wb2026s1Stages=match[1].stages;
 }
 async function loadCopa(p){
  if(p.copa2026||!window.CFF_COPA_2026_BRIDGE?.eligible(p))return;
  const response=await window.CFF_COPA_2026_BRIDGE.load(p);
  if(response?.generalId===p.id&&response?.eventId==='copa-ff-2026')p.copa2026=response;
 }
 function attach(p){
  const details=document.querySelector('[data-player-year-history]');
  if(!details)return;
  const output=details.querySelector('[data-player-year-content]');
  let requested=false;
  const isFinal=block=>block.querySelector('[data-year-stage="final"]')?.getAttribute('aria-pressed')==='true';
  details.addEventListener('toggle',async()=>{
   if(!details.open||requested)return;
   requested=true;
   const jobs=await Promise.allSettled([loadCopa(p),loadFirstSplit(p)]);
   if(jobs.some(job=>job.status==='rejected'))requested=false;
   if(!output?.isConnected)return;
   const view=new Map([...output.querySelectorAll('[data-year-block]')].map(block=>[block.dataset.yearBlock,{open:block.querySelector('details').open,final:isFinal(block)}]));
   output.innerHTML=content(p,view);
  });
  output?.addEventListener('click',event=>{
   const button=event.target.closest('[data-year-stage]'),block=button?.closest('[data-year-block]');
   if(!block)return;
   const year=block.dataset.yearBlock,stage=button.dataset.yearStage;
   const holder=document.createElement('div');
   holder.innerHTML=yearMarkup(year,collect(p).filter(row=>yearKey(row)===year),stage==='final',block.querySelector('details').open);
   const next=holder.firstElementChild;
   block.replaceWith(next);
   next.querySelector('[data-year-stage="'+stage+'"]')?.focus({preventScroll:true});
  });
 }
 window.CFF_PLAYER_YEAR_HISTORY=Object.freeze({collect,loadFirstSplit,content,markup,attach,yearFor});
})();