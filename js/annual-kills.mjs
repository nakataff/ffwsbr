// Ranking anual de abates. Um único JSON estático; busca, visualização e campanha ficam em memória.
const root=document.getElementById('annual-kills'),VERSION='20261222-v1',PAGE=30;
const params=new URLSearchParams(location.search);
const state={view:params.get('visao')==='competicoes'?'competicoes':'total',search:(params.get('busca')||'').slice(0,80),limit:PAGE};
let data=null,opener=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const query=s=>root.querySelector(s),fmt=v=>Number(v||0).toLocaleString('pt-BR');
const average=r=>(r.kills/r.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const src=v=>!v?'/escudo.webp':/^(?:https:\/\/|\/)/.test(v)?v:'/'+v;
const image=r=>`<img src="${esc(src(r.photo||r.logo))}" alt="" width="36" height="36" loading="lazy" decoding="async" data-annual-logo>`;
const result=(row,id)=>row.results.find(r=>r.event===id);
const filtered=()=>{const q=norm(state.search);return data.rows.filter(r=>norm(r.name).includes(q)||r.results.some(e=>norm(e.team).includes(q)))};
function url(){const u=new URL('/ranking-anual-abates.html',location.origin);u.searchParams.set('visao',state.view);if(state.search)u.searchParams.set('busca',state.search);return u.href}
function layout(){
  root.innerHTML=`<header class="annual-hero"><div><nav class="annual-switch" aria-label="Rankings anuais"><a href="/ranking-anual.html">Times</a><a href="/ranking-anual-abates.html" aria-current="page">Abates</a></nav><span class="annual-kicker">HISTÓRICO · BRASIL</span><h1>Abates no ano <span>${data.year}</span></h1><p>Soma dos abates em ${data.events.length} competições: ${data.events.map(e=>esc(e.name)).join(', ')}.</p><div class="annual-meta"><span>${data.rows.length} jogadores</span></div></div><div class="annual-hero-controls"><div class="annual-actions"><button type="button" class="annual-primary" data-annual-share>↗ Criar card</button><button type="button" data-annual-link>Copiar link</button></div></div></header><p class="annual-feedback" role="status" aria-live="polite"></p><section class="annual-podium" aria-label="Líderes em abates">${data.rows.slice(0,3).map(r=>`<article class="annual-podium-item annual-podium-${r.rank}"><span class="annual-medal">${r.rank}º</span>${image(r)}<div><strong>${esc(r.name)}</strong><small>${esc(r.team)}</small></div><b>${fmt(r.kills)}<small>abates</small></b></article>`).join('')}</section><section class="annual-panel" aria-labelledby="annual-table-title"><div class="annual-toolbar"><div><h2 id="annual-table-title">Classificação ${data.year}</h2><p id="annual-count" role="status" aria-live="polite"></p></div><div class="annual-view" role="group" aria-label="Visualização do ranking"><button type="button" data-annual-view="total">Só total</button><button type="button" data-annual-view="competicoes">Por competição</button></div></div><div class="annual-tools"><label class="annual-search">Buscar jogador ou equipe<input type="search" maxlength="80" value="${esc(state.search)}" placeholder="Ex.: Yago, MT7, LOUD…" data-annual-search></label><p>Toque no nome do jogador para ver os abates por competição.</p></div><div class="annual-table-wrap" id="annual-table"></div><div class="annual-more" hidden><button type="button" data-annual-more>Ver mais jogadores</button></div><p class="annual-footnote">Jogadores que atuaram por equipes brasileiras. A equipe exibida é a da última competição disputada. Desempate por quedas disputadas. A LAFF e a FFCM não entram na soma. Atualizado em ${data.updatedAt.split('-').reverse().join('/')}.</p></section><dialog class="annual-dialog" aria-labelledby="annual-campaign-title"><div id="annual-campaign"></div><button type="button" class="annual-close" data-annual-close aria-label="Fechar detalhes">×</button></dialog>`;
  render(false);
}
function render(sync=true){
  const rows=filtered(),shown=rows.slice(0,state.limit),detail=state.view==='competicoes';
  query('#annual-table').classList.toggle('annual-odd-events',data.events.length%2===1);
  root.querySelectorAll('[data-annual-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.annualView===state.view)));
  query('#annual-count').textContent=`${rows.length} de ${data.rows.length} jogadores${state.search?' · resultados da busca':''}`;
  query('[data-annual-share]').disabled=!rows.length;
  query('.annual-more').hidden=rows.length<=shown.length;
  query('#annual-table').innerHTML=rows.length?`<table class="annual-table ${detail?'annual-detailed':'annual-total annual-kills-total'}"><caption class="annual-sr">Abates por jogador em ${data.year}</caption><thead><tr><th scope="col">#</th><th scope="col">Jogador</th>${detail?data.events.map(e=>`<th scope="col">${esc(e.label)}</th>`).join(''):'<th scope="col">Quedas</th><th scope="col">Média</th>'}<th scope="col">Abates</th></tr></thead><tbody>${shown.map(row=>`<tr><td class="annual-rank">${row.rank}º</td><th scope="row"><button type="button" class="annual-team" data-annual-player="${data.rows.indexOf(row)}" aria-label="Ver abates de ${esc(row.name)} por competição">${image(row)}<span><span>${esc(row.name)}</span><small>${esc(row.team)}</small></span><span class="annual-open" aria-hidden="true">↗</span></button></th>${detail?data.events.map(e=>{const r=result(row,e.id);return `<td class="annual-event"><span class="annual-mobile-label">${esc(e.label)}</span><strong>${r?fmt(r.kills):'—'}</strong><small>${r?fmt(r.matches)+(r.matches===1?' queda':' quedas'):'Não disputou'}</small></td>`}).join(''):`<td>${fmt(row.matches)}</td><td>${average(row)}</td>`}<td class="annual-total-value"><strong>${fmt(row.kills)}</strong><small class="annual-mobile-label">abates</small></td></tr>`).join('')}</tbody></table>`:'<p class="annual-empty">Nenhum jogador encontrado. <button type="button" data-annual-clear>Limpar busca</button></p>';
  if(sync)history.replaceState(history.state,'',url());
}
function details(row,button){
  if(!row)return;opener=button;
  query('#annual-campaign').innerHTML=`<div class="annual-campaign-head">${image(row)}<div><span class="annual-kicker">${row.rank}º EM ABATES · ${data.year}</span><h2 id="annual-campaign-title">${esc(row.name)}</h2><p>${fmt(row.kills)} abates em ${fmt(row.matches)} quedas</p></div></div><div class="annual-campaign-events">${data.events.map(e=>{const r=result(row,e.id);return `<article><div><strong>${esc(e.name)}</strong><small>${r?`${esc(r.team)} · ${fmt(r.matches)} ${r.matches===1?'queda':'quedas'} · média ${average(r)}`:'Não disputou'}</small></div><b>${r?fmt(r.kills):'—'}</b></article>`}).join('')}</div>`;
  query('dialog').showModal();
}
function closeDetails(){query('dialog').close();opener?.focus()}
async function share(button){
  button.disabled=true;
  try{const rows=filtered().slice(0,100).map(r=>({rank:r.rank,name:r.name,team:r.team,logo:r.logo,photo:r.photo,kills:r.kills,matches:r.matches}));const {openRankingCard}=await import('/js/ranking-share-cards.mjs?v=20261020-cards-v6');await openRankingCard({id:'abates-brasil-'+data.year,kind:'players',title:'Ranking anual de abates',event:'Brasil '+data.year,stage:'Ano completo',updatedAt:data.updatedAt,metric:'kills',url:url(),rows})}
  catch(error){query('.annual-feedback').textContent=error.message||'Não foi possível abrir o editor. Tente novamente.'}
  finally{button.disabled=!filtered().length}
}
async function boot(){
  try{const r=await fetch('/ranking-data/abates-brasil-2026.json?v='+VERSION,{cache:'no-cache'});if(!r.ok)throw Error();const value=await r.json();if(!Array.isArray(value.rows)||!Array.isArray(value.events))throw Error();data=value;layout()}
  catch{root.innerHTML='<p class="annual-empty" role="status">Não foi possível carregar o ranking. <button type="button" data-annual-retry>Tentar novamente</button></p>'}
}
if(root){
  root.addEventListener('click',async event=>{
    const b=event.target.closest('button');
    if(b?.hasAttribute('data-annual-retry')){boot();return}
    if(!data)return;
    if(b?.dataset.annualView){state.view=b.dataset.annualView;render()}
    else if(b?.dataset.annualPlayer)details(data.rows[Number(b.dataset.annualPlayer)],b);
    else if(b?.hasAttribute('data-annual-more')){state.limit+=PAGE;render(false)}
    else if(b?.hasAttribute('data-annual-close'))closeDetails();
    else if(b?.hasAttribute('data-annual-share'))share(b);
    else if(b?.hasAttribute('data-annual-link')){try{await navigator.clipboard.writeText(url());query('.annual-feedback').textContent='Link copiado!'}catch{query('.annual-feedback').textContent='Copie o endereço da página na barra do navegador.'}}
    else if(b?.hasAttribute('data-annual-clear')){state.search='';query('[data-annual-search]').value='';render()}
    if(event.target===query('dialog'))closeDetails();
  });
  root.addEventListener('input',event=>{if(event.target.matches('[data-annual-search]')){state.search=event.target.value;state.limit=PAGE;render()}});
  root.addEventListener('error',event=>{const img=event.target;if(img.matches?.('[data-annual-logo]')){delete img.dataset.annualLogo;img.src='/escudo.webp'}},true);
  boot();
}
