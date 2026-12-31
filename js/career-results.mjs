import './team-identity-history.js?v=20261021-team-eras-v1';
import {esc,ROLES,teamHref,periodLabel} from './career-client.mjs?v=20261231-will7';

const BASE='/career-data/results/',requests=new Map(),mounted=new WeakMap();
const key=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const staffRole=role=>role&&role!=='player';
async function json(path){
 if(requests.has(path))return requests.get(path);
 const pending=(async()=>{const response=await fetch(BASE+path,{cache:path==='manifest.json'?'no-cache':'force-cache',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Resultados indisponíveis');return response.json();})();
 requests.set(path,pending);
 try{return await pending;}catch(error){requests.delete(path);throw error;}
}
function dateBounds(value){
 const s=String(value||'');if(!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(s))return null;
 if(s.length===4)return [s+'-01-01',s+'-12-31'];
 if(s.length===7){const [y,m]=s.split('-').map(Number);return [s+'-01',s+'-'+String(new Date(Date.UTC(y,m,0)).getUTCDate()).padStart(2,'0')];}
 return [s,s];
}
export function participationPeriod(tenure,event){
 const start=dateBounds(tenure.start?.date),end=dateBounds(tenure.end?.date),first=event.startDate,last=event.endDate;
 const partial=!!((start&&first&&start[0]>first)||(end&&last&&end[1]<last));
 const outside=!!((start&&last&&start[0]>last)||(end&&first&&end[1]<first));
 const final=event.finalDate;
 const leftBeforeFinal=!!(end&&final&&end[1]<final),joinedAfterFinal=!!(start&&final&&start[0]>final);
 return {partial,outside,awardEligible:!outside&&!leftBeforeFinal&&!joinedAfterFinal&&(!partial||!!final),
  label:outside?'Datas do vínculo fora do período da edição':partial?'Participação parcial':start||end?'Período do vínculo registrado':'Participação registrada nesta edição'};
}
export function linkCoachResults(person,manifest,snapshots){
 const records=new Map();
 for(const tenure of person.tenures||[]){
  if(tenure.deleted||!staffRole(tenure.role))continue;
  const teamId=manifest.aliases[key(tenure.teamId)]||manifest.aliases[key(tenure.teamName)];
  for(const competition of tenure.competitions||[]){
   const id=(teamId||key(tenure.teamId||tenure.teamName))+':'+competition.id;
   const event=snapshots.get(teamId)?.editions?.find(e=>e.id===competition.id)||competition.event;
   if(/^ffwsbr2024s[12]$/.test(competition.id)&&(tenure.competitions||[]).some(c=>c.id==='ffwsbr2024'))continue;
   let record=records.get(id);
   if(!record){const identity=globalThis.CFFTeamIdentityHistory.select({name:tenure.teamName,identityHistory:tenure.identityHistory},event?.startDate||competition.period?.startDate||String(event?.year||''));record={id,teamId,team:identity.name,teamPageName:tenure.teamPageName||tenure.teamName,
    competition,event,year:event?.year||Number(competition.name?.match(/\b20\d{2}\b/)?.[0])||null,tenures:[],periods:[]};records.set(id,record);}
   record.tenures.push(tenure);record.periods.push(participationPeriod(tenure,event||{}));
  }
 }
 return [...records.values()].sort((a,b)=>(b.year||0)-(a.year||0)||String(b.event?.startDate||'').localeCompare(a.event?.startDate||'')||b.competition.id.localeCompare(a.competition.id,undefined,{numeric:true})||a.team.localeCompare(b.team));
}
const finalStage=record=>record.event?.stages?.find(s=>s.isFinal);
export function coachSummary(records){
 const eligible=r=>r.periods.some(p=>p.awardEligible);
 return {editions:new Set(records.map(r=>r.competition.id)).size,
  finals:new Set(records.filter(r=>eligible(r)&&finalStage(r)?.finished).map(r=>r.competition.id)).size,
  titles:new Set(records.filter(r=>eligible(r)&&r.event?.stages?.some(s=>s.finished&&s.champion)).map(r=>r.competition.id)).size,
  international:new Set(records.filter(r=>['MUNDIAL','EWC'].includes(r.competition.family)).map(r=>r.competition.id)).size};
}
function resultLabel(record){
 const stages=record.event?.stages||[],stage=finalStage(record)||stages.at(-1);
 if(!stage)return record.competition.result||'Resultado ainda não cadastrado';
 if(stage.champion&&stage.finished)return 'Campeão · '+stage.label;
 return (stage.position?stage.position+'º · ':'')+stage.label+(stage.finished?'':' · Parcial');
}
function stageTable(stages){
 const n=value=>Number.isFinite(value)?value.toLocaleString('pt-BR'):'—';
 return `<div class="career-results-table-wrap"><table><caption>Resultados da equipe por fase</caption><thead><tr><th scope="col">Fase</th><th scope="col">Posição</th><th scope="col">Pontos</th><th scope="col">Abates</th><th scope="col">Booyahs</th><th scope="col">Quedas</th></tr></thead><tbody>${stages.map(s=>`<tr><th scope="row">${esc(s.label)}${s.finished?'':' <small>(parcial)</small>'}</th><td>${s.champion&&s.finished?'🏆 ':''}${n(s.position)}${s.position?'º':''}</td><td>${n(s.points)}</td><td>${n(s.kills)}</td><td>${n(s.booyahs)}</td><td>${n(s.matches)}</td></tr>`).join('')}</tbody></table></div>`;
}
function rosterHtml(event){
 const label=r=>ROLES[r]||({'head coach':'Treinador principal',coach:'Treinador',Coach:'Treinador',Analyst:'Analista',analyst:'Analista',Analst:'Analista',analst:'Analista',Manager:'Manager',manager:'Manager','assistant coach':'Auxiliar técnico'})[r]||r||'Comissão';
 const group=(title,people)=>people?.length?`<div><h4>${title}</h4><ul>${people.map(p=>`<li><strong>${esc(p.name)}</strong><small>${esc(label(p.role))}</small></li>`).join('')}</ul></div>`:'';
 return event?.players?.length||event?.staff?.length?`<details class="career-results-roster"><summary>Elenco registrado nesta edição</summary><div>${group('Jogadores',event.players)}${group('Comissão',event.staff)}</div><p class="career-pro-muted">Lista histórica da edição. Pode incluir mudanças durante o torneio.</p></details>`:'<p class="career-pro-muted">Elenco desta edição ainda não cadastrado.</p>';
}
function recordHtml(record){
 const event=record.event,partial=record.periods.some(p=>p.partial||p.outside),roles=[...new Set(record.tenures.map(t=>ROLES[t.role]||t.role))];
 const periods=record.tenures.map((t,i)=>{
  const dates=[t.start?.date&&periodLabel({date:t.start.date}),t.end?.date&&periodLabel({date:t.end.date})].filter(Boolean).join(' → ');
  return `<p class="career-results-period${partial?' is-partial':''}">${esc(record.periods[i].label)}${dates?' · '+esc(dates):''}</p>`;
 }).join('');
 return `<details class="career-results-edition"><summary><span><strong>${esc(record.competition.name)}</strong><small>${esc(record.team)} · ${esc(roles.join(' / '))}</small></span><span class="career-results-placement">${esc(resultLabel(record))}${partial?'<small>Período parcial · ver detalhes</small>':''}</span></summary><div class="career-results-edition-body">${periods}${partial?'<p class="career-pro-muted">As posições abaixo são da equipe no torneio completo. O resumo considera finais e títulos apenas quando o vínculo permite atribuí-los.</p>':''}${event?.stages?.length?stageTable(event.stages):`<p class="career-pro-muted">${record.competition.result?'Resultado da equipe: '+esc(record.competition.result)+'.':'Participação vinculada no cadastro. O resultado da equipe ainda não está disponível.'}</p>`}${event?.stages?.some(s=>s.dataNotes?.length)?`<details class="career-results-roster"><summary>Observações da fonte</summary>${[...new Set(event.stages.flatMap(s=>s.dataNotes||[]))].map(n=>`<p class="career-pro-muted">${esc(n)}</p>`).join('')}</details>`:''}${rosterHtml(event)}${/^\/index\.html\?torneio=[a-z0-9-]+#outros-torneios$/.test(event?.detailHref||'')?`<a class="career-results-team-link" href="${esc(event.detailHref)}">Ver torneio completo ↗</a>`:''}<a class="career-results-team-link" href="${teamHref(record.teamPageName)}">Ver histórico de ${esc(record.team)} ↗</a>${event?.updatedAt?`<small class="career-pro-muted">Base atualizada em ${esc(event.updatedAt.split('-').reverse().join('/'))}</small>`:''}</div></details>`;
}
function evolutionHtml(records){
 const teams=new Map();
 for(const r of [...records].reverse()){const id=r.teamId||r.teamPageName||r.team;if(!teams.has(id))teams.set(id,[]);teams.get(id).push(r);}
 return `<details class="career-results-evolution"><summary>Evolução por equipe <small>${teams.size} equipe(s)</small></summary>${[...teams].map(([,rows])=>`<div><h4>${esc(rows.at(-1).teamPageName||rows.at(-1).team)}</h4><ol>${rows.map(r=>`<li><span>${esc(r.competition.name)}</span><strong>${esc(resultLabel(r))}</strong></li>`).join('')}</ol></div>`).join('')}</details>`;
}
async function loadRecords(person){
 const manifest=await json('manifest.json'),ids=new Set();
 for(const t of person.tenures||[])if(!t.deleted&&staffRole(t.role)&&t.competitions?.length){const id=manifest.aliases[key(t.teamId)]||manifest.aliases[key(t.teamName)];if(id&&manifest.teams[id])ids.add(id);}
 const snapshots=new Map(),queue=[...ids];let failed=0;
 // Keep parallel downloads bounded even for long careers.
 await Promise.all(Array.from({length:Math.min(3,queue.length)},async()=>{while(queue.length){const id=queue.shift(),file=manifest.teams[id];try{if(!/^[a-z0-9]+-[a-f0-9]{12}\.json$/.test(file))throw Error('Arquivo inválido');snapshots.set(id,await json(file));}catch{failed++;}}}));
 return {records:linkCoachResults(person,manifest,snapshots),failed,manifest,snapshots};
}
/* Números do time na edição. Só soma quando todas as fases têm o dado; senão usa o total por jogadores ou fica sem número. */
export function teamTotals(event){
 // Knockout week 1 is part of the general knockout table.
 const stages=(event?.stages||[]).filter(s=>s.id!=='knockout-week1'),all=field=>stages.length>0&&stages.every(s=>Number.isFinite(s[field]));
 const sum=field=>all(field)?stages.reduce((n,s)=>n+s[field],0):null;
 return all('kills')?{kills:sum('kills'),matches:sum('matches'),booyahs:sum('booyahs')}:{kills:event?.totals?.kills??null,matches:event?.totals?.matches??sum('matches'),booyahs:sum('booyahs')};
}
const eventKey=name=>(globalThis.CFF_PERFIL?.eventId(name)||key(name)).replace(/^(wb-2024)-s[12]$/,'$1');
/* Uma linha por campeonato; títulos da lista que não estão no cadastro de passagens também entram. */
export function coachRows(records,titles=[],{manifest={aliases:{}},snapshots=new Map()}={}){
 const rows=records.map(r=>({name:r.competition.name,team:r.team,teamPage:r.teamPageName,logo:r.tenures[0]?.logo,roles:[...new Set(r.tenures.map(t=>t.role))],year:r.year,event:r.event,result:r.competition.result,partial:r.periods.every(p=>p.partial||p.outside)}));
 for(const title of titles){
  if(rows.some(r=>eventKey(r.name)===eventKey(title.event)))continue;
  const event=snapshots.get(manifest.aliases[key(title.team)])?.editions?.find(e=>eventKey(e.name)===eventKey(title.event))||null;
  rows.push({name:title.event,team:title.team,teamPage:title.team,roles:[],year:event?.year||Number(String(title.event).match(/\b20\d{2}\b/)?.[0])||null,event,date:title.date||'',champion:true,partial:false});
 }
 for(const row of rows){
  row.totals=teamTotals(row.event);
  const last=finalStage(row)||row.event?.stages?.at(-1);
  row.place=row.champion?1:last?.position||Number(String(row.result||'').match(/^(\d+)º/)?.[1])||null;
  row.note=row.champion||!last||(last.isFinal||/^(?:Classificação final|Colocação da equipe)$/.test(last.label))&&last.finished?'':last.finished?last.label.toLowerCase():'parcial';
  row.when=globalThis.CFF_PERFIL?.sortDate(row.name,row.event?.finalDate||row.event?.endDate||row.date||'')||row.event?.endDate||row.date||String(row.year||'');
  row.year=Number(/^\d{4}/.exec(row.when)?.[0])||row.year;
 }
 return rows.sort((a,b)=>String(b.when).localeCompare(String(a.when)));
}
export function coachTotals(rows){
 const sum=field=>{const used=rows.filter(r=>!r.partial&&r.totals[field]!=null);return {editions:used.length,value:used.reduce((n,r)=>n+r.totals[field],0),matches:used.reduce((n,r)=>n+(r.totals.matches||0),0)};};
 return {kills:sum('kills'),booyahs:sum('booyahs')};
}
const num=value=>Number.isFinite(value)?value.toLocaleString('pt-BR'):'—';
const perMatch=t=>Number.isFinite(t.kills)&&t.matches>0?(t.kills/t.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const niceName=name=>globalThis.CFF_PERFIL?.eventName(name)||name;
function coachTable(rows,only){
 const P=globalThis.CFF_PERFIL,manyRoles=new Set(rows.flatMap(r=>r.roles)).size>1;let shown=null;
 return '<div class="perfil-tabela-caixa"><table class="perfil-tabela perfil-carreira perfil-carreira-time"><thead><tr><th>Ano</th><th>Campeonato</th><th>Equipe</th><th class="num">Colocação</th><th class="num">Abates</th><th class="num">Quedas</th><th class="num">Média</th><th class="num">Booyahs</th></tr></thead><tbody>'+rows.filter(r=>!only||String(r.year)===only).map(r=>{
  const divider=r.year===shown?'':`<tr class="perfil-ano"><th colspan="8" scope="rowgroup">${r.year||'Sem data'}</th></tr>`;shown=r.year;
  const href=P?.eventHref(r.name),name=esc(niceName(r.name)),logo=globalThis.cffResolveTournamentLogo?.(r.name,'trofeu.webp')||'/trofeu.webp',club=globalThis.cffResolveTeamLogo?.(r.team,r.logo)||r.logo||'/escudo.webp';
  const extra=[manyRoles&&r.roles.map(x=>ROLES[x]||x).join(' / '),r.partial&&'parte da edição'].filter(Boolean).join(' · ');
  return divider+`<tr><td class="perfil-data">${r.year||'—'}</td><td><span class="perfil-camp"><img data-tournament-name="${esc(r.name)}" src="${esc(logo)}" width="28" height="28" alt="" loading="lazy"><span>${href?`<a href="${esc(href)}">${name}</a>`:`<strong>${name}</strong>`}<small class="perfil-equipe-curta">${esc(r.team)}</small></span></span></td><td><a class="perfil-equipe" href="${teamHref(r.teamPage||r.team)}"><img data-team-logo="${esc(r.team)}" src="${esc(club)}" width="24" height="24" alt="" loading="lazy">${esc(r.team)}</a>${extra?`<small class="perfil-fase">${esc(extra)}</small>`:''}</td><td class="num"><b class="perfil-lugar${r.place&&!r.note?P?.medal(r.place+'º')||'':''}">${r.place?r.place+'º':'—'}</b>${r.note?`<small class="perfil-fase">${esc(r.note)}</small>`:''}</td><td class="num">${num(r.totals.kills)}</td><td class="num">${num(r.totals.matches)}</td><td class="num">${perMatch(r.totals)}</td><td class="num">${num(r.totals.booyahs)}</td></tr>`;
 }).join('')+'</tbody></table></div>';
}
const statCard=(label,value,sub='',attr='')=>`<div class="stat-card"${attr}><small>${label}</small><strong>${value}</strong>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
function coachSeason(row,stageIndex){
 const stages=row.event.stages,stage=stages.length===1?stages[0]:stages[stageIndex],data=stage||row.totals,average=perMatch(data);
 const place=stage?stage.position:row.place,cards=[statCard('Colocação',place?place+'º':'—',stage?'':row.note)];
 if(stage)cards.push(statCard('Pontos',num(stage.points)));
 cards.push(statCard('Abates do time',num(data.kills),average==='—'?'':'Média: '+average+' /queda'),statCard('Booyahs do time',num(data.booyahs),stage&&stage.matches?num(stage.matches)+' quedas':''));
 if(!stage)cards.push(statCard('Quedas jogadas',num(data.matches)));
 const people=(title,list)=>list?.length?`<p class="player-season-source-note"><strong>${title}:</strong> ${list.map(p=>esc(p.name)).join(', ')}</p>`:'',href=globalThis.CFF_PERFIL?.eventHref(row.name);
 const notes=[...new Set((stage?[stage]:stages).flatMap(s=>s.dataNotes||[]))];
 return (stages.length>1?`<nav class="player-stage-tabs" aria-label="Fase da competição"><button type="button" data-coach-stage="" aria-pressed="${!stage}">Geral</button>${stages.map((s,i)=>`<button type="button" data-coach-stage="${i}" aria-pressed="${s===stage}">${esc(s.label)}</button>`).join('')}</nav>`:'')+
  `<div class="player-season-head"><div><h3>${esc(niceName(row.name))}</h3><p>${esc(stage&&stages.length>1?stage.label+' · '+row.team:row.team)}</p></div>${href?`<a class="player-season-detail-link" href="${esc(href)}">Ver campeonato →</a>`:''}</div><div class="stats-grid current-grid">${cards.join('')}</div>${people('Jogadores',row.event.players)}${people('Comissão',row.event.staff)}${notes.map(n=>`<p class="player-season-source-note">${esc(n)}</p>`).join('')}`;
}
const coachPanels=new WeakMap();
/* Aba de comissão em /jogador.html: mesma estrutura da aba de jogador, com os números do time. */
export async function mountCoachProfile(panel,person,{titles=[]}={}){
 const state=coachPanels.get(panel)||{year:'',season:0,stage:''};coachPanels.set(panel,state);state.titles=titles;
 try{state.data=await (state.job||=loadRecords(person));}
 catch{
  state.job=null;if(!panel.isConnected)return;
  panel.querySelector('[data-coach-career]').innerHTML='<p role="status">Não foi possível carregar os resultados agora.</p><button type="button" class="perfil-filtro" data-coach-retry>Tentar novamente</button>';
  panel.querySelector('[data-coach-retry]').onclick=()=>mountCoachProfile(panel,person,{titles:state.titles});return;
 }
 if(!panel.isConnected)return;
 const signature=JSON.stringify(state.titles),rows=coachRows(state.data.records,state.titles,state.data);
 // Championships won in a registered passage count even when the titles list does not have them yet.
 const unlisted=rows.filter(r=>!r.partial&&r.event?.stages?.some(s=>s.champion&&s.finished)&&!state.titles.some(t=>eventKey(t.event)===eventKey(r.name))).length;
 const titleCount=panel.parentElement.querySelector('[data-title-collective] strong');if(titleCount&&unlisted)titleCount.textContent=String(state.titles.length+unlisted);
 if(state.drawn===signature)return;state.drawn=signature;
 const seasons=rows.filter(r=>r.event?.stages?.length),years=[...new Set(rows.map(r=>r.year).filter(Boolean))];
 const root=panel.parentElement,resume=root.querySelector('.perfil-resumo'),totals=coachTotals(rows);
 root.querySelectorAll('[data-coach-stat]').forEach(node=>node.remove());
 const cards=[totals.kills.editions?statCard('Abates do time',num(totals.kills.value),totals.kills.matches?num(totals.kills.matches)+' quedas':'',' data-coach-stat'):statCard('Campeonatos',num(rows.length),'',' data-coach-stat'),
  totals.booyahs.editions?statCard('Booyahs do time',num(totals.booyahs.value),'em '+totals.booyahs.editions+(totals.booyahs.editions===1?' campeonato com registro':' campeonatos com registro'),' data-coach-stat'):statCard('Finais',num(rows.filter(r=>r.place&&!r.note).length),'',' data-coach-stat')];
 resume?.insertAdjacentHTML('beforeend',cards.join(''));
 panel.innerHTML=`<nav class="pi-profile-nav perfil-abas" aria-label="Seções da comissão técnica"></nav>
 <section class="profile-section" id="coach-career"><div class="profile-section-head"><h2>Carreira</h2><p>Do campeonato mais recente ao mais antigo</p>${years.length>1?`<div class="perfil-filtros"><select class="perfil-filtro" data-coach-year aria-label="Ano dos campeonatos"><option value="">Todos os anos</option>${years.map(y=>`<option value="${y}">${y}</option>`).join('')}</select></div>`:''}</div><div data-coach-career></div>${rows.length?`<p class="player-season-source-note">Abates, quedas e booyahs são do time inteiro no campeonato. O traço indica que não há registro.</p>`:''}${state.data.failed?'<p class="player-season-source-note" role="status">Parte dos resultados não carregou agora.</p><button type="button" class="perfil-filtro" data-coach-retry>Tentar novamente</button>':''}</section>
 ${seasons.length?`<section class="profile-section player-performance-section" id="coach-performance"><div class="profile-section-head"><h2>Desempenho por campeonato</h2><p>Escolha uma edição</p></div><nav class="player-season-tabs" aria-label="Campeonatos do time">${seasons.map((r,i)=>`<button type="button" data-coach-season="${i}">${esc(niceName(r.name))}</button>`).join('')}</nav><div class="player-season-panel"></div></section>`:''}`;
 const table=()=>{panel.querySelector('[data-coach-career]').innerHTML=rows.length?coachTable(rows,state.year):'<p class="player-season-source-note">Nenhum campeonato vinculado às passagens na comissão.</p>';};
 const season=()=>{
  if(!seasons.length)return;const row=seasons[state.season]||seasons[0];
  panel.querySelectorAll('[data-coach-season]').forEach((b,i)=>{const on=seasons[i]===row;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',String(on));});
  panel.querySelector('.player-season-panel').innerHTML=`<div class="player-unified-season">${coachSeason(row,state.stage)}</div>`;
 };
 const year=panel.querySelector('[data-coach-year]');if(year){if(years.map(String).includes(state.year))year.value=state.year;else state.year='';year.onchange=()=>{state.year=year.value;table();};}
 panel.onclick=event=>{
  const pick=event.target.closest('[data-coach-season]'),stage=event.target.closest('[data-coach-stage]');
  if(pick){state.season=Number(pick.dataset.coachSeason);state.stage='';season();}
  else if(stage){state.stage=stage.dataset.coachStage;season();panel.querySelector(`[data-coach-stage="${state.stage}"]`)?.focus({preventScroll:true});}
 };
 const again=panel.querySelector('[data-coach-retry]');if(again)again.onclick=()=>{state.job=null;state.drawn=null;mountCoachProfile(panel,person,{titles:state.titles});};
 const nav=panel.querySelector('.perfil-abas');
 for(const [label,selector] of [['Carreira','#coach-career'],['Desempenho','#coach-performance'],['Títulos','#profile-trophies-section'],['Equipes','[data-pi-teams],[data-career-history-panel]']]){
  const target=root.querySelector(selector);if(!target||label==='Títulos'&&!state.titles.length)continue;
  const link=document.createElement('a');link.href='#'+(target.id||'');link.textContent=label;if(label==='Carreira')link.setAttribute('aria-current','location');
  link.onclick=event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});nav.querySelectorAll('a').forEach(a=>a.removeAttribute('aria-current'));link.setAttribute('aria-current','location');};
  nav.append(link);
 }
 table();season();
}
export async function mountCoachResults(panel,person,{awards=false}={}){
 if(mounted.has(panel))return mounted.get(panel);
 const body=panel.querySelector('[data-career-results-body]');
 const job=(async()=>{
  body.innerHTML='<p role="status">Carregando resultados das equipes deste perfil…</p>';
  try{
   const {records:allRecords,failed}=await loadRecords(person);
   const records=awards?allRecords.filter(r=>r.periods.some(p=>p.awardEligible)&&r.event?.stages?.some(s=>s.finished&&(s.champion||s.isFinal))):allRecords;if(!panel.isConnected)return;
   const metrics=coachSummary(records);
   const select=(name,title,values)=>`<label>${title}<select data-results-filter="${name}"><option value="">Todos</option>${values.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
   body.innerHTML=`<div class="career-results-metrics"><div><strong>${metrics.editions}</strong><span>Edições vinculadas</span></div><div><strong>${metrics.finals}</strong><span>Finais registradas</span></div><div><strong>${metrics.titles}</strong><span>Títulos da equipe</span></div><div><strong>${metrics.international}</strong><span>Internacionais</span></div></div><p class="career-pro-muted">Resultados das equipes nas edições vinculadas à atuação na comissão. Campos sem dados aparecem como “—”.${failed?' Parte dos resultados não pôde ser carregada. Os totais de finais e títulos estão incompletos.':''}</p>${records.length?`<div class="career-results-filters">${select('year','Ano',[...new Set(records.map(r=>r.year).filter(Boolean))].sort((a,b)=>b-a).map(y=>[y,y]))}${select('team','Equipe',[...new Set(records.map(r=>r.team))].sort().map(t=>[t,t]))}${select('family','Competição',[...new Set(records.map(r=>r.competition.family))].sort().map(f=>[f,({FFWS_BR:'FFWS BR',MUNDIAL:'Mundial'})[f]||f]))}</div><p class="career-results-count" aria-live="polite"></p><div data-results-list></div><div data-results-evolution></div>`:`<p class="career-pro-muted">${awards?'Nenhuma final ou título confirmado nas participações registradas.':'Nenhuma competição vinculada às passagens na comissão. O administrador pode selecioná-las ao editar cada passagem.'}</p>`}`;
   if(!records.length)return;
   const render=()=>{
    const filters=Object.fromEntries([...body.querySelectorAll('[data-results-filter]')].map(s=>[s.dataset.resultsFilter,s.value]));
    const shown=records.filter(r=>(!filters.year||String(r.year)===filters.year)&&(!filters.team||r.team===filters.team)&&(!filters.family||r.competition.family===filters.family));
    body.querySelector('.career-results-count').textContent=shown.length+' registro(s) neste filtro';
    body.querySelector('[data-results-list]').innerHTML=shown.map(recordHtml).join('')||'<p class="career-pro-muted">Nenhum resultado neste filtro.</p>';
    body.querySelector('[data-results-evolution]').innerHTML=shown.length?evolutionHtml(shown):'';
   };
   body.onchange=event=>{if(event.target.matches('[data-results-filter]'))render();};render();
   if(failed){const retry=document.createElement('button');retry.type='button';retry.textContent='Recarregar resultados indisponíveis';retry.addEventListener('click',()=>{mounted.delete(panel);mountCoachResults(panel,person);},{once:true});body.append(retry);}
  }catch{
   if(!panel.isConnected)return;
   body.innerHTML='<p role="status">Não foi possível carregar os resultados agora.</p><button type="button">Tentar novamente</button>';
   body.querySelector('button').addEventListener('click',()=>{mounted.delete(panel);mountCoachResults(panel,person);},{once:true});
  }
 })();mounted.set(panel,job);return job;
}
