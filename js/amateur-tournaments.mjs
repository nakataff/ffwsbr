// Amateur tournaments registered in admin-carreiras. One shared list, read once per page.
import {canonicalTeamHref} from './team-routes.mjs?v=20261018-career-organized-v1';
const API='https://cff-camp-notifications.nakataffb4.workers.dev/careers/amateurs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const dateLabel=v=>String(v||'').split('-').reverse().join('/');
export const placeLabel=place=>place===1?'Campeão':place===2?'Vice':place?place+'º':'Participou';
export const tournamentHref=id=>'/index.html?amador='+encodeURIComponent(id)+'#outros-torneios';
const playerHref=id=>'/carreira.html?id='+encodeURIComponent(id);
let pending;
export function load(){return pending??=fetch(API,{signal:AbortSignal.timeout(8000)}).then(r=>{if(!r.ok)throw Error('Torneios amadores indisponíveis no momento.');return r.json();}).catch(error=>{pending=null;throw error;});}
export const forPerson=(data,id)=>data.entries.flatMap(e=>e.teams.filter(t=>t.players.some(p=>p.id===id)).map(team=>({entry:e,team})));
export function forTeam(data,name){
 const wanted=key(name),ids=new Set(Object.entries(data.teams).filter(([id,t])=>id===wanted||t.keys.includes(wanted)).map(([id])=>id));
 return data.entries.flatMap(e=>e.teams.filter(t=>t.teamId?ids.has(t.teamId):key(t.name)===wanted).map(team=>({entry:e,team})));
}
function style(){if(document.querySelector('link[href*="amateur-tournaments.css"]'))return;const link=document.createElement('link');link.rel='stylesheet';link.href='/css/amateur-tournaments.css?v=20261224-v1';document.head.append(link);}
const place=t=>`<b class="amador-lugar${t.place&&t.place<4?' is-p'+t.place:''}">${esc(placeLabel(t.place))}</b>`;
const logo=(team,size)=>`<img src="${esc(window.cffResolveTeamLogo?.(team.name,'')||'/escudo.webp')}" data-team-logo="${esc(team.name)}" width="${size}" height="${size}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/escudo.webp'">`;
const roster=team=>team.players.map(p=>p.id?`<a href="${playerHref(p.id)}">${esc(p.name)}</a>`:`<span>${esc(p.name)}</span>`).join('');
function profileRow({entry,team},self){
 const mates=team.players.filter(p=>p.id!==self);
 return `<article class="amador-item">${place(team)}<div><a class="amador-nome" href="${esc(tournamentHref(entry.id))}">${esc(entry.name)}</a><small>${esc(dateLabel(entry.date))}${self?' · '+esc(team.name):''}</small>${mates.length?`<div class="amador-elenco">${self?'<span class="amador-com">Com</span>':''}${roster({players:mates})}</div>`:''}</div></article>`;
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
 let data;try{data=await load();}catch{return;}
 if(!root.isConnected)return;
 const rows=forPerson(data,person.id);
 // Standalone career pages keep it inside the summary tab; statistics profiles, after the titles.
 const anchor=standalone?root.querySelector('.career-pro-history'):root.querySelector('#profile-trophies-section')||root.querySelector('#player-career');
 section(root,rows,{self:person.id,className:standalone?'career-pro-history':'profile-section',headClass:standalone?'career-pro-section-title':'profile-section-head',id:'player-amateur',place:node=>anchor?anchor.after(node):root.append(node)});
 const nav=root.querySelector('.pi-profile-nav');
 if(rows.length&&nav&&!nav.querySelector('[data-amadores-link]')){
  const link=document.createElement('a');link.dataset.amadoresLink='1';link.href=location.pathname+location.search+'#player-amateur';link.textContent='Amadores';
  link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();root.querySelector('#player-amateur')?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});nav.querySelectorAll('a').forEach(a=>a.removeAttribute('aria-current'));link.setAttribute('aria-current','location');});
  const titles=[...nav.children].find(a=>a.textContent==='Títulos');if(titles)titles.after(link);else nav.append(link);
 }
}
export async function mountTeam(root,name){
 let data;try{data=await load();}catch{return;}
 if(!root.isConnected)return;
 const rows=forTeam(data,name),historical=root.id==='historical-team-profile',titles=root.querySelector('#cff-profile-titles')||root.querySelector('#historical-individual-list')?.closest('.historical-section');
 section(root,rows,{className:historical?'historical-section':'cff-profile-section cff-team-section',headClass:historical?'historical-section-head':'cff-team-section-head',id:'cff-profile-amateur',place:node=>titles?titles.after(node):root.append(node)});
 const tab=root.querySelector('.cff-profile-nav [data-profile-section="titles"]');
 if(rows.length&&tab&&!root.querySelector('[data-amadores-link]')){const link=tab.cloneNode();link.removeAttribute('aria-current');link.dataset.profileSection='amateur';link.dataset.amadoresLink='1';link.href=tab.getAttribute('href').replace(/titles$/,'amateur');link.textContent='Amadores';tab.after(link);}
}
// "Amadores" tab in Outros torneios, with a shareable address for each tournament.
export async function mountDirectory(host,{selected=''}={}){
 style();host.innerHTML='<p class="ot-empty" role="status">Carregando torneios amadores…</p>';
 let data;
 try{data=await load();}
 catch(error){host.innerHTML=`<p class="ot-empty">${esc(error.message)}</p><button type="button" class="ot-tab">Tentar novamente</button>`;host.querySelector('button').onclick=()=>mountDirectory(host,{selected});return;}
 if(!data.entries.length){host.innerHTML='<p class="ot-empty">Nenhum torneio amador registrado ainda.</p>';return;}
 const card=e=>`<article class="amador-card${e.id===selected?' is-selected':''}" data-amador="${esc(e.id)}"><header><h3><a href="${esc(tournamentHref(e.id))}">${esc(e.name)}</a></h3><small>${esc(dateLabel(e.date))}${e.organizer?' · '+esc(e.organizer):''}${e.link?` · <a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer nofollow">Ver publicação ↗</a>`:''}</small></header>${e.teams.map(t=>`<div class="amador-equipe">${logo(t,40)}<div><div class="amador-equipe-topo">${t.teamId?`<a href="${esc(canonicalTeamHref(data.teams[t.teamId]?.pageName||t.name))}">${esc(t.name)}</a>`:`<strong>${esc(t.name)}</strong>`}${place(t)}</div>${t.players.length?`<div class="amador-elenco">${roster(t)}</div>`:''}</div></div>`).join('')}</article>`;
 host.innerHTML=`<input type="search" class="amador-busca" placeholder="Buscar torneio, equipe ou jogador" aria-label="Buscar torneio amador" autocomplete="off"><div class="amador-cards"></div>`;
 const list=host.querySelector('.amador-cards'),search=host.querySelector('input');
 const paint=()=>{const q=key(search.value),found=data.entries.filter(e=>!q||key([e.name,e.organizer,...e.teams.flatMap(t=>[t.name,...t.players.map(p=>p.name)])].join(' ')).includes(q));list.innerHTML=found.map(card).join('')||'<p class="ot-empty">Nada encontrado com esse nome.</p>';};
 search.addEventListener('input',paint);paint();
 if(selected)[...list.children].find(n=>n.dataset.amador===selected)?.scrollIntoView({block:'center'});
}
