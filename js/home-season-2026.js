(()=>{'use strict';
// Rankings anuais da home (top 6). Os campeões ficam direto no HTML; aqui só entram os dois JSONs estáticos.
const home=document.getElementById('home'),kills=document.getElementById('home-annual-kills'),teams=document.getElementById('home-annual-teams');if(!home||!kills||!teams)return;
const LIMIT=6,VERSION='20261222-v1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>Number(v||0).toLocaleString('pt-BR');
const src=v=>!v?'/escudo.webp':/^(?:https:\/\/|\/)/.test(v)?v:'/'+encodeURI(v);
const img=(value,cls)=>`<img class="${cls}" src="${esc(src(value))}" alt="" width="30" height="30" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/escudo.webp'">`;
// Mostra exatamente LIMIT linhas; a posição preserva empates.
const top=d=>{if(!Array.isArray(d?.rows))throw Error('Ranking inválido');return d.rows.slice(0,LIMIT)};
const row=(rank,media,name,detail,numbers,href)=>`<tr><td class="home-rank-pos">${rank}</td><td class="home-rank-media">${media}</td><td class="home-rank-main"><a class="home-rank-identity" href="${esc(href)}"><span><b>${esc(name)}</b><small>${esc(detail)}</small></span></a></td>${numbers}</tr>`;
const number=(v,cls='')=>`<td class="home-rank-number${cls}">${fmt(v)}</td>`;
const renderKills=d=>{kills.innerHTML=top(d).map(p=>row(p.rank,img(p.photo||p.logo,p.photo?'home-rank-avatar':'home-rank-team-logo'),p.name,p.team,number(p.kills,' home-rank-points')+number(p.matches),'/ranking-anual-abates.html?busca='+encodeURIComponent(p.name))).join('')};
const renderTeams=d=>{teams.innerHTML=top(d).map(t=>row(t.rank,img(t.logo,'home-rank-team-logo'),t.team,t.results.length+(t.results.length===1?' torneio':' torneios'),number(t.total,' home-rank-points'),'/ranking-anual.html?busca='+encodeURIComponent(t.team))).join('')};

// Tela larga: transmissão e interações ocupam a direita do painel. Abaixo disso, ficam na lateral, depois dos rankings.
const side=document.getElementById('home-season-side'),rail=document.querySelector('.home-left-rail'),live=document.querySelector('.home-rail-live'),wide=window.matchMedia('(min-width: 1181px)');
// js/home-community-ranking.js põe o cartão de interações logo antes da transmissão, onde ela estiver.
function place(){const interactions=document.getElementById('home-community-ranking');(wide.matches?side:rail).append(...[interactions,live].filter(Boolean))}
place();wide.addEventListener?.('change',place);

const done=new Set();let pending=null;
async function fill(key,url,body,columns,render){
 if(done.has(key))return;
 try{const r=await fetch(url+'?v='+VERSION,{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);render(await r.json());done.add(key)}
 catch(_){body.innerHTML=`<tr><td colspan="${columns}" class="home-weekly-empty">Ranking indisponível.</td></tr>`}
}
function load(){
 if(pending||done.size===2||!home.classList.contains('active'))return;
 pending=Promise.all([fill('kills','/ranking-data/abates-brasil-2026.json',kills,5,renderKills),fill('teams','/ranking-data/brasil-2026.json',teams,4,renderTeams)]).finally(()=>{pending=null});
}
new MutationObserver(load).observe(home,{attributes:true,attributeFilter:['class']});load();
})();
