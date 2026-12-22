(()=>{'use strict';
// Destaques da final da LAFF 2026 S2 na home. O painel do torneio deu lugar aos campeões do ano.
const home=document.getElementById('home'),host=document.getElementById('home-laff-selection');if(!home||!host)return;
const base='/laff-2026-s2/',VERSION='20261222-final-completa';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>Number(v||0).toLocaleString('pt-BR');
const img=src=>'<img class="home-rank-avatar" src="'+esc(src||'/escudo.webp')+'" alt="" width="42" height="42" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=\'/escudo.webp\'">';
function render(d){
 const teams=new Map(d.teams.map(t=>[t.id,t])),final=d.stages.final;
 const players=final.players.filter(p=>p.matches>0).sort((a,b)=>b.kills-a.kills||b.kills/b.matches-a.kills/a.matches||a.name.localeCompare(b.name,'pt-BR')).slice(0,5);
 host.innerHTML='<h3>Destaques da final · LAFF S2</h3><p class="home-laff-selection-meta">'+(final.complete?'':'Parcial · ')+'5 destaques por abates</p><div class="home-laff-selection-list">'+players.map(p=>{const t=teams.get(p.teamId);return '<a class="home-weekly-player home-laff-selection-player" href="'+base+'#laff-mvp">'+img(t?.logo)+'<span class="home-weekly-player-name"><b>'+esc(p.name)+'</b><small>'+esc(t?.name)+'</small></span><span class="home-weekly-stat"><small>K</small><b>'+fmt(p.kills)+'</b></span><span class="home-weekly-stat"><small>K/Q</small><b>'+(p.kills/p.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'</b></span></a>'}).join('')+'</div><a class="home-widget-link-btn" href="'+base+'#final">Ver tabela da final →</a>';
}
let pending=null,loaded=false;
function load(){
 if(loaded||pending||!home.classList.contains('active'))return pending;
 pending=fetch(base+'data.json?v='+VERSION,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Resultados indisponíveis');return r.json()}).then(d=>{render(d);loaded=true}).catch(()=>{host.innerHTML='<h3>Destaques da final · LAFF S2</h3><p class="home-weekly-empty">Resultados indisponíveis.</p>'}).finally(()=>{pending=null});
 return pending;
}
window.cffHomeRenderFinalStats=()=>{load();return true};
new MutationObserver(load).observe(home,{attributes:true,attributeFilter:['class']});load();
})();
