// Amateur tournaments registered in admin-amadores. One shared list, read once per page and
// checked again when the visitor returns to the tab, so open profiles follow new results.
import {canonicalTeamHref} from './team-routes.mjs?v=20261018-career-organized-v1';
const API='https://cff-camp-notifications.nakataffb4.workers.dev/careers/amateurs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const dateLabel=v=>String(v||'').split('-').reverse().join('/');
export const placeLabel=place=>place===1?'Campeão':place===2?'Vice':place?place+'º':'Participou';
export const tournamentHref=id=>'/index.html?amador='+encodeURIComponent(id)+'#outros-torneios';
// Profiles created by hand (person-…) have no statistics page yet, only the career one.
export const playerHref=id=>(/^person-/.test(id)?'/carreira.html?id=':'/jogador.html?id=')+encodeURIComponent(id);
let pending,readAt=0;
const read=cache=>{readAt=Date.now();return fetch(API,{cache,signal:AbortSignal.timeout(8000)}).then(r=>{if(!r.ok)throw Error('Torneios amadores indisponíveis no momento.');return r.json();});};
export function load(){return pending??=read('default').catch(error=>{pending=null;throw error;});}
const mounts=new Map();let watching=false;
export async function refresh(force=false){
 for(const root of mounts.keys())if(!root.isConnected)mounts.delete(root);
 if(!mounts.size||!force&&Date.now()-readAt<30000)return;
 try{
  const before=await pending?.catch(()=>null),data=await read(force?'reload':'default');
  if(before?.version===data.version)return;
  pending=Promise.resolve(data);for(const paint of mounts.values())paint();
 }catch{/* The content already on screen stays. */}
}
function follow(root,paint){
 mounts.set(root,paint);if(watching)return;watching=true;
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
 if(typeof BroadcastChannel==='function'){const channel=new BroadcastChannel('cff-amadores');channel.onmessage=()=>refresh(true);channel.unref?.();}
}
const NO_TEAM={teamId:'',name:'',place:null,players:[]};
// Someone can be only in the top MVP, when just the champions' roster was registered.
export const forPerson=(data,id)=>data.entries.flatMap(e=>{
 const teams=e.teams.filter(t=>t.players.some(p=>p.id===id)),mvp=(e.ranking||[]).find(p=>p.id===id);
 return (teams.length||!mvp?teams:[{...(e.teams.find(t=>mvp.teamId?t.teamId===mvp.teamId:key(t.name)===key(mvp.team))||NO_TEAM),teamId:mvp.teamId,name:mvp.team}]).map(team=>({entry:e,team}));
});
export function forTeam(data,name){
 const wanted=key(name),ids=new Set(Object.entries(data.teams).filter(([id,t])=>id===wanted||t.keys.includes(wanted)).map(([id])=>id));
 return data.entries.flatMap(e=>e.teams.filter(t=>t.teamId?ids.has(t.teamId):key(t.name)===wanted).map(team=>({entry:e,team})));
}
function style(){if(document.querySelector('link[href*="amateur-tournaments.css"]'))return;const link=document.createElement('link');link.rel='stylesheet';link.href='/css/amateur-tournaments.css?v=20261227-liquipedia-v1';document.head.append(link);}
const image=v=>!v||v==='escudo.webp'?'':/^(https:|data:image\/|\/)/.test(v)?v:'/'+v;
const isMvp=(entry,p)=>!!entry.mvp&&(entry.mvp.id?entry.mvp.id===p.id:!p.id&&entry.mvp.name===p.name);
const known=v=>Number.isInteger(v)?v.toLocaleString('pt-BR'):'—';
export const average=p=>Number.isInteger(p?.kills)&&p.matches>0?(p.kills/p.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const teamLink=(team,teams)=>canonicalTeamHref(teams?.[team.teamId]?.pageName||team.name);
const medal=place=>`<b class="perfil-lugar${place&&place<4?' is-p'+place:''}">${place?place+'º':'—'}</b>`;
const eventCell=(e,note,short='')=>`<td><span class="perfil-camp"><img src="${esc(image(e.logo)||'/trofeu.webp')}" width="28" height="28" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/trofeu.webp'"><span><a href="${esc(tournamentHref(e.id))}">${esc(e.name)}</a>${short?`<small class="perfil-equipe-curta">${esc(short)}</small>`:''}<small>${esc(note)}</small></span></span></td>`;
// Rows for the tables that already list the official tournaments; the profile sorts them by "when".
export function personRow({entry:e,team},id,teams){
 const stats=(e.ranking||[]).find(p=>p.id===id),rank=stats?e.ranking.indexOf(stats)+1:0,best=e.mvp?.id===id;
 return {when:e.date,html:`<tr data-amador="${esc(e.id)}"><td class="perfil-data">${esc(e.date.slice(0,4))}</td>${eventCell(e,'Amador'+(best?' · MVP':rank?' · '+rank+'º no MVP':''),team.name)}<td>${!team.name?'—':`<${team.teamId?`a href="${esc(teamLink(team,teams))}"`:'span'} class="perfil-equipe">${logo(team,24,teams)}${esc(team.name)}</${team.teamId?'a':'span'}>`}</td><td class="num">${medal(team.place)}</td><td class="num">${known(stats?.kills)}</td><td class="num">${known(stats?.matches)}</td><td class="num">${average(stats)}</td><td class="num">—</td></tr>`};
}
export function teamRow({entry:e,team}){
 const mvp=team.players.find(p=>isMvp(e,p));
 return {when:e.date,html:`<tr data-amador="${esc(e.id)}"><td class="perfil-data">${esc(dateLabel(e.date))}</td>${eventCell(e,'Amador'+(mvp?' · MVP: '+mvp.name:''))}<td class="num">${medal(team.place)}</td><td class="num">—</td></tr>`};
}
const place=t=>`<b class="amador-lugar${t.place&&t.place<4?' is-p'+t.place:''}">${esc(placeLabel(t.place))}</b>`;
const logo=(team,size,teams)=>`<img src="${esc(window.cffResolveTeamLogo?.(team.name,'')||image(teams?.[team.teamId]?.logo)||'/escudo.webp')}" data-team-logo="${esc(team.name)}" width="${size}" height="${size}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/escudo.webp'">`;
const roster=team=>team.players.map(p=>p.id?`<a href="${playerHref(p.id)}">${esc(p.name)}</a>`:`<span>${esc(p.name)}</span>`).join('');
export function profileRow({entry,team},self){
 const mates=team.players.filter(p=>p.id!==self),mvp=team.players.find(p=>isMvp(entry,p)),award=!mvp?'':self&&mvp.id===self?'MVP do torneio':'MVP: '+mvp.name;
 return `<article class="amador-item">${place(team)}<div><a class="amador-nome" href="${esc(tournamentHref(entry.id))}">${esc(entry.name)}</a><small>${esc(dateLabel(entry.date))}${self?' · '+esc(team.name):''}</small>${award?`<span class="amador-mvp">${esc(award)}</span>`:''}${mates.length?`<div class="amador-elenco">${self?'<span class="amador-com">Com</span>':''}${roster({players:mates})}</div>`:''}</div></article>`;
}
function section(host,rows,{self,className,headClass,id,place:insert}){
 const signature=JSON.stringify(rows),old=host.querySelector('[data-amadores]');
 if(!rows.length){old?.remove();host.querySelector('[data-amadores-link]')?.remove();return;}
 if(old&&old.dataset.signature===signature)return;
 style();const node=old||document.createElement('section');node.className=className+' amador-secao';node.dataset.amadores='1';node.dataset.signature=signature;node.id=id;node.tabIndex=-1;
 const titles=rows.filter(r=>r.team.place===1).length;
 node.innerHTML=`<div class="${headClass}"><div><h2>Torneios amadores</h2><p>${titles?titles+(titles===1?' título. ':' títulos. '):''}Não contam nos títulos oficiais.</p></div></div><div class="amador-lista">${rows.map(r=>profileRow(r,self)).join('')}</div>`;
 if(!old)insert(node);
}
export async function mountPerson(root,person,{standalone=false}={}){
 follow(root,()=>mountPerson(root,person,{standalone}));
 let data;try{data=await load();}catch{return;}
 if(!root.isConnected)return;
 const rows=forPerson(data,person.id);
 if(root.dataset.cardOnly==='1')return;
 if(root.querySelector('[data-pi-career]')&&window.CFF_PROFILE_INSIGHTS?.setAmateurs){window.CFF_PROFILE_INSIGHTS.setAmateurs(rows.map(row=>personRow(row,person.id,data.teams)));return;}
 // Pages without the career table (hand-made records and staff) keep a section of their own.
 const anchor=standalone?root.querySelector('.career-pro-history'):root.querySelector('#profile-trophies-section')||root.querySelector('#player-career');
 section(root,rows,{self:person.id,className:standalone?'career-pro-history':'profile-section',headClass:standalone?'career-pro-section-title':'profile-section-head',id:'player-amateur',place:node=>anchor?anchor.after(node):root.append(node)});
}
export async function mountTeam(root,name){
 follow(root,()=>mountTeam(root,name));
 let data;try{data=await load();}catch{return;}
 if(!root.isConnected)return;
 const rows=forTeam(data,name);
 if(root.querySelector('#cff-team-results-mount')&&window.CFF_TEAM_RESULTS){window.CFF_TEAM_RESULTS.setAmateurs(rows.map(teamRow));return;}
 const list=root.querySelector('.historical-participation-list');if(list){mergeHistorical(list,rows);return;}
 const historical=root.id==='historical-team-profile',titles=root.querySelector('#historical-individual-list')?.closest('.historical-section');
 section(root,rows,{className:historical?'historical-section':'cff-profile-section cff-team-section',headClass:historical?'historical-section-head':'cff-team-section-head',id:'cff-profile-amateur',place:node=>titles?titles.after(node):root.append(node)});
}
export const SCOPES=[['official','Torneios oficiais'],['amateur','Torneios amadores'],['all','Todos os torneios']];
// Historical organizations list participations by importance, so the amateur ones come last.
function mergeHistorical(list,rows){
 const head=list.closest('.historical-section').querySelector('.historical-section-head'),old=head.querySelector('.perfil-filtro'),scope=old?.value||'official';
 list.querySelectorAll('[data-amador]').forEach(n=>n.remove());old?.remove();const official=[...list.children];official.forEach(n=>{n.hidden=false;});
 if(!rows.length)return;style();
 list.insertAdjacentHTML('beforeend',rows.map(({entry:e,team:t})=>`<div class="historical-participation-row" data-amador="${esc(e.id)}"><div><strong><a class="amador-nome" href="${esc(tournamentHref(e.id))}">${esc(e.name)}</a></strong><small>${esc(e.date.slice(0,4))} • Amador</small></div><div class="historical-position">${t.place?t.place+'º':'Participou'}</div></div>`).join(''));
 const select=document.createElement('select');select.className='perfil-filtro';select.setAttribute('aria-label','Quais torneios mostrar');select.innerHTML=SCOPES.map(([id,label])=>`<option value="${id}">${label}</option>`).join('');select.value=scope;
 const apply=()=>{for(const n of list.children)n.hidden=select.value==='official'?!!n.dataset.amador:select.value==='amateur'?!n.dataset.amador:false;};
 select.onchange=apply;head.append(select);apply();
}
function rankingTable(e){
 const rows=e.ranking||[];if(!rows.length)return '';const drops=rows.some(p=>p.matches);
 return `<div class="amador-top"><h4>Top ${rows.length>1?rows.length+' ':''}MVP</h4><table><thead><tr><th scope="col"><span class="amador-sr">Posição</span></th><th scope="col">Jogador</th><th scope="col">Abates</th>${drops?'<th scope="col">Quedas</th><th scope="col">Média</th>':''}</tr></thead><tbody>${rows.map((p,i)=>`<tr><td>${i+1}º</td><td>${p.id?`<a href="${playerHref(p.id)}">${esc(p.name)}</a>`:`<span>${esc(p.name)}</span>`}${p.team?`<small>${esc(p.team)}</small>`:''}</td><td>${known(p.kills)}</td>${drops?`<td>${known(p.matches)}</td><td>${average(p)}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
}
// Long tournaments show the podium first; a search or a direct link opens the rest.
export function tournamentCard(e,teams={},selected='',open=e.id===selected){
 const cover=image(e.logo),item=t=>`<div class="amador-equipe">${logo(t,40,teams)}<div><div class="amador-equipe-topo">${t.teamId?`<a href="${esc(canonicalTeamHref(teams[t.teamId]?.pageName||t.name))}">${esc(t.name)}</a>`:`<strong>${esc(t.name)}</strong>`}${place(t)}</div>${t.players.length?`<div class="amador-elenco">${roster(t)}</div>`:''}</div></div>`,cut=e.teams.length>6?3:e.teams.length,facts=[e.prize&&['Premiação',e.prize],e.mvp&&!e.ranking?.some(p=>isMvp(e,p))&&['MVP',e.mvp.name]].filter(Boolean);
 return `<article class="amador-card${e.id===selected?' is-selected':''}" data-amador="${esc(e.id)}"><header>${cover?`<img class="amador-capa" src="${esc(cover)}" width="56" height="56" alt="" loading="lazy" decoding="async" onerror="this.remove()">`:''}<div><h3><a href="${esc(tournamentHref(e.id))}">${esc(e.name)}</a></h3><small>${esc(dateLabel(e.date))}${e.organizer?' · '+esc(e.organizer):''}${e.link?` · <a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer nofollow">Ver publicação ↗</a>`:''}</small></div></header>${facts.length?`<dl class="amador-dados">${facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`:''}${e.teams.slice(0,cut).map(item).join('')}${cut<e.teams.length?`<details class="amador-mais"${open?' open':''}><summary>Mais ${e.teams.length-cut} equipes</summary>${e.teams.slice(cut).map(item).join('')}</details>`:''}${rankingTable(e)}</article>`;
}
// "Amadores" tab in Outros torneios, with a shareable address for each tournament.
export async function mountDirectory(host,{selected=''}={}){
 style();host.innerHTML='<p class="ot-empty" role="status">Carregando torneios amadores…</p>';
 let data;
 try{data=await load();}
 catch(error){host.innerHTML=`<p class="ot-empty">${esc(error.message)}</p><button type="button" class="ot-tab">Tentar novamente</button>`;host.querySelector('button').onclick=()=>mountDirectory(host,{selected});return;}
 follow(host,()=>mountDirectory(host,{selected}));
 if(!data.entries.length){host.innerHTML='<p class="ot-empty">Nenhum torneio amador registrado ainda.</p>';return;}
 host.innerHTML=`<input type="search" class="amador-busca" placeholder="Buscar torneio, equipe ou jogador" aria-label="Buscar torneio amador" autocomplete="off"><div class="amador-cards"></div>`;
 const list=host.querySelector('.amador-cards'),search=host.querySelector('input');
 const paint=()=>{const q=key(search.value),found=data.entries.filter(e=>!q||key([e.name,e.organizer,...e.teams.flatMap(t=>[t.name,...t.players.map(p=>p.name)]),...(e.ranking||[]).map(p=>p.name)].join(' ')).includes(q));list.innerHTML=found.map(e=>tournamentCard(e,data.teams,selected,!!q||e.id===selected)).join('')||'<p class="ot-empty">Nada encontrado com esse nome.</p>';};
 search.addEventListener('input',paint);paint();
 // A later update repaints the cards without touching the search in progress.
 follow(host,async()=>{data=await load();paint();});
 if(selected)[...list.children].find(n=>n.dataset.amador===selected)?.scrollIntoView({block:'start'});
}
