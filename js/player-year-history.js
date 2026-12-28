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
 function recordFor(edition){
  const name=String(edition.edition||edition.name||'').trim();
  if(!name||/n[aã]o iniciad|sem participa[cç][aã]o|a iniciar|n[aã]o disputad/i.test(String(edition.status||'')))return null;
  const kills=numeric(edition.kills),matches=numeric(edition.matches);
  // A genuine 0-kill event has at least one match. A placeholder 0/0 is unknown.
  const known=kills!==null&&(kills>0||(matches!==null&&matches>0));
  return {name,year:yearFor(edition),kills:known||edition.confirmedZero?kills:null,matches:matches>0||edition.confirmedZero?matches:null,damage:known||matches>0||numeric(edition.damage)>0||edition.confirmedZero?numeric(edition.damage):null,assists:known||matches>0||numeric(edition.assists)>0||edition.confirmedZero?numeric(edition.assists):null,team:edition.team||'',result:edition.result||'',status:edition.status||'',key:compact(name)};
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
    if(!previous.team&&row.team)previous.team=row.team;else if(previous.team&&row.team&&compact(previous.team)!==compact(row.team))previous.teamConflict=true;
    if(!previous.result&&row.result)previous.result=row.result;
    return;
   }
   seen.set(key,results.length);results.push(row);
  }
  (Array.isArray(p?.editions)?p.editions:[]).forEach(add);(p?.competitions||[]).forEach(add);
  if(p?.global2026){
   const world=p.global2026;
   const s=window.CFF_GLOBAL_2026_BRIDGE?.recordedStats(world,'geral')||world.stats?.geral;
   add({edition:'FFWS Global Finals 2026',year:2026,team:p.global2026.team?.name,
     result:world.result?.label,confirmedZero:s?.matches===0,kills:s?.kills,matches:s?.matches,damage:s?.damage,assists:s?.assists,status:'Participação no Mundial 2026'});
  }
  if(window.CFF_COPA_2026_BRIDGE?.eligible(p)){
   const c=p.copa2026?.stats?.geral||null;
   add({edition:'Copa FF 2026',year:2026,team:p.copa2026?.team||'',
     kills:c?.kills,matches:c?.matches,damage:c?.damage,assists:c?.assists,status:'Participação na Copa FF 2026'});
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
 function yearMarkup(year,entries){
  // Uma coluna sem nenhum número no ano inteiro não aparece.
  const metrics=METRICS.filter(([key])=>entries.some(row=>row[key]!==null));
  return '<details class="player-year-group"><summary class="player-year-head"><div class="player-year-title"><h3>'+escapeHTML(year)+'</h3><span>'+entries.length+' ediç'+(entries.length===1?'ão':'ões')+'</span></div>'+
   '<div class="player-year-nums">'+(metrics.length?metrics.map(metric=>totalCell(entries,metric)).join(''):'<span class="player-year-vazio">Números sem registro</span>')+'</div></summary>'+
   '<div class="player-year-rows">'+entries.map(row=>rowMarkup(row,metrics)).join('')+'</div></details>';
 }
 function content(p){
  const rows=collect(p),years=new Map();
  rows.forEach(r=>{const key=r.year==null?'Ano não informado':String(r.year);if(!years.has(key))years.set(key,[]);years.get(key).push(r)});
  return years.size?[...years].map(([year,entries])=>yearMarkup(year,entries)).join(''):'<p class="season-empty">Ainda não há competições registradas para este jogador.</p>';
 }
 function markup(p){
  const count=collect(p).length;
  if(!count)return '';
  return '<details class="profile-section player-year-history-details" data-player-year-history>'+
    '<summary class="profile-history-summary"><div><h2>Histórico por ano</h2><p>'+count+' competiç'+(count===1?'ão':'ões')+' · abates, quedas, dano e assistências por edição</p></div><span class="profile-history-action"><span class="when-closed">Expandir</span><span class="when-open">Recolher</span><b aria-hidden="true">⌄</b></span></summary>'+
    '<p class="player-year-help">O símbolo <strong>?</strong> indica um dado indisponível. Total <strong>parcial</strong> soma só as edições do ano que têm esse número.</p>'+
    '<div class="player-year-history-content" data-player-year-content>'+content(p)+'</div></details>';
 }
 function attach(p){
  const details=document.querySelector('[data-player-year-history]');
  if(!details)return;
  let requested=false;
  details.addEventListener('toggle',async()=>{
   if(!details.open||requested||!window.CFF_COPA_2026_BRIDGE?.eligible(p))return;
   requested=true;
   const output=details.querySelector('[data-player-year-content]');
   try{
    const response=await window.CFF_COPA_2026_BRIDGE.load(p);
    if(response?.generalId===p.id&&response?.eventId==='copa-ff-2026')p.copa2026=response;
    if(output?.isConnected){
     const opened=new Set([...output.querySelectorAll('details[open] h3')].map(h=>h.textContent));
     output.innerHTML=content(p);
     output.querySelectorAll('.player-year-group').forEach(group=>{group.open=opened.has(group.querySelector('h3').textContent)});
    }
   }catch{requested=false;}
  });
 }
 window.CFF_PLAYER_YEAR_HISTORY=Object.freeze({collect,content,markup,attach,yearFor});
})();