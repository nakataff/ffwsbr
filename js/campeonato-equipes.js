/* Quadro de equipes usado em todos os campeonatos: escudo, elenco, foto e função. */
(() => {
  'use strict';
  if (window.CFFElencos) return;
  const WORLD_PHOTOS='/player-data/fotos-mundial.json?v=20261225-elencos-v1';
  const SILHOUETTE='/silhueta.webp',CREST='/escudo.webp';
  // Nicks do mapa global que pertencem a outra pessoa ou a um escudo.
  const NOT_THIS_PERSON=new Set(['biel7','erick1ng','rush']);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  const real=v=>{const s=String(v||'').trim();return s&&!/(^|\/)silhueta\.webp(?:[?#]|$)/i.test(s)?s:'';};
  const local=v=>/^(?:https?:|data:|\/)/i.test(v)?v:'/'+v;
  const handlers={};
  let world=null,request=null;

  function ready(){
    if(world)return Promise.resolve();
    return request||(request=Promise.all([
      Promise.resolve(window.cffLoadPlayerPhotoMap?.()).catch(()=>null),
      fetch(WORLD_PHOTOS,{cache:'default'}).then(r=>r.ok?r.json():{}).then(d=>d.photos||{}).catch(()=>({}))
    ]).then(([,photos])=>{world=photos;}));
  }
  /* A foto acompanha o jogador, não a equipe atual. Estrangeiros só recebem a do
     Mundial quando país ou equipe confirmam que é a mesma pessoa. */
  function photo(player,team=''){
    const own=real(player.photo);if(own)return local(own);
    const key=norm(player.name),country=String(player.country||'').toLowerCase();
    if(!key||player.homonym||NOT_THIS_PERSON.has(key))return SILHOUETTE;
    const brazilian=!country||country==='br';
    const shared=brazilian&&real(window.cffResolvePlayerPhoto?.(player.name));
    if(shared)return local(shared);
    const found=world?.[key];
    return found&&((country&&found.country===country)||norm(found.team)===norm(team))?local(found.photo):SILHOUETTE;
  }
  function role(value){
    const v=norm(value);
    if(!v)return '';
    if(v.includes('gran'))return 'Granadeiro';
    if(v.includes('sup'))return 'Suporte';
    if(v.includes('snip'))return 'Sniper';
    if(v.includes('rush')||v==='rsuher')return 'Rush';
    if(v.startsWith('3')||v.includes('homem'))return '3º homem';
    return '';
  }
  /* Mesma regra da WB 2026 S1: os quatro com mais quedas são titulares e quem mais
     abateu é o destaque. Com menos de quatro jogadores medidos, nada é presumido. */
  function rank(players){
    const known=players.filter(p=>Number(p.matches)>0);
    if(known.length<4)return players;
    const byUse=[...known].sort((a,b)=>b.matches-a.matches||b.kills-a.kills||a.name.localeCompare(b.name,'pt-BR'));
    const best=[...known].sort((a,b)=>b.kills-a.kills||b.matches-a.matches)[0];
    return [...byUse,...players.filter(p=>!known.includes(p))].map(p=>{const i=byUse.indexOf(p);return {...p,starter:i<0?null:i<4,highlight:p===best&&p.kills>0};});
  }
  function playerRow(p,team){
    const status=p.starter===true?'Titular':p.starter===false?'Reserva':'';
    const line=[role(p.role),status,Number(p.matches)>0?`${p.kills} ${p.kills===1?'abate':'abates'}`:''].filter(Boolean).join(' • ')||'Jogador';
    const flag=p.flag?`<img class="elenco-bandeira" src="${esc(p.flag)}" alt="" loading="lazy" decoding="async">`:'';
    const inner=`<img class="elenco-foto" data-elenco-foto="${esc(JSON.stringify([p.name,p.country||'',team,p.photo||'',p.homonym?1:0]))}" src="${esc(photo(p,team))}" alt="" loading="lazy" decoding="async"><span class="elenco-nome"><strong>${esc(p.name)}</strong><small>${flag}${esc(line)}</small></span>${p.highlight?'<span class="elenco-destaque">Destaque</span>':''}`;
    const cls=`elenco-jogador${p.starter===false?' reserva':''}`;
    return p.href?`<a class="${cls}" href="${esc(p.href)}">${inner}</a>`:p.still?`<div class="${cls}">${inner}</div>`:`<button type="button" class="${cls}" data-elenco-jogador="${esc(p.link||p.name)}">${inner}</button>`;
  }
  /* team:{name,logo,date,sub,href,players,staff}; ctx escolhe quem abre os perfis. */
  function card(team,{ctx='',cls='',headCls=''}={}){
    const players=rank(team.players),starters=players.filter(p=>p.starter===true).length,reserves=players.filter(p=>p.starter===false).length;
    const count=starters&&starters+reserves===players.length?`${starters} ${starters===1?'titular':'titulares'} • ${reserves} ${reserves===1?'reserva':'reservas'}`:`${players.length} ${players.length===1?'jogador':'jogadores'}`;
    const head=`<img src="${esc(local(team.logo||CREST))}" data-team-logo="${esc(team.logoName||team.name)}"${team.date?` data-team-date="${esc(team.date)}"`:''} alt="" loading="lazy" decoding="async"><span><strong>${esc(team.name)}</strong>${team.sub?`<small>${esc(team.sub)}</small>`:''}<small>${count}</small></span>`;
    const headClass=`elenco-time ${headCls}`.trim();
    return `<article class="elenco-card ${esc(cls)}" data-elenco="${esc(ctx)}" data-elenco-equipe="${esc(team.name)}">${team.href?`<a class="${headClass}" href="${esc(team.href)}">${head}</a>`:team.still?`<div class="${headClass}">${head}</div>`:`<button type="button" class="${headClass}" data-elenco-time data-team="${esc(team.name)}">${head}</button>`}<div class="elenco-lista">${players.length?players.map(p=>playerRow(p,team.name)).join(''):'<p class="elenco-vazio">Elenco não informado.</p>'}</div>${team.staff?.length?`<details class="elenco-comissao"><summary>Comissão técnica • ${team.staff.length}</summary>${team.staff.map(p=>`<p>${p.href?`<a href="${esc(p.href)}">${esc(p.name)}</a>`:`<strong>${esc(p.name)}</strong>`}<span>${esc(p.role||'Comissão')}</span></p>`).join('')}</details>`:''}</article>`;
  }
  function grid(teams,options={}){
    // O mesmo nick em duas equipes da edição são duas pessoas: nenhuma recebe a foto da outra.
    const owners=new Map();teams.forEach(t=>new Set(t.players.map(p=>norm(p.name))).forEach(k=>owners.set(k,(owners.get(k)||0)+1)));
    refresh();
    return `<div class="elenco-grade">${teams.map(t=>card({...t,players:t.players.map(p=>owners.get(norm(p.name))>1?{...p,homonym:true}:p)},options)).join('')}</div>`;
  }
  function refresh(){
    if(world)return;
    ready().then(()=>document.querySelectorAll('[data-elenco-foto]').forEach(img=>{
      const [name,country,team,own,homonym]=JSON.parse(img.dataset.elencoFoto),src=photo({name,country,photo:own,homonym},team);
      if(img.getAttribute('src')!==src)img.src=src;
    }));
  }
  document.addEventListener('click',e=>{
    const row=e.target.closest?.('[data-elenco-jogador],[data-elenco-time]');if(!row)return;
    const box=row.closest('[data-elenco]'),open=handlers[box?.dataset.elenco];if(!open)return;
    if(row.hasAttribute('data-elenco-time'))open.team?.(box.dataset.elencoEquipe);
    else open.player?.(row.dataset.elencoJogador,box.dataset.elencoEquipe);
  });
  document.addEventListener('error',e=>{
    const img=e.target;if(!img?.closest?.('.elenco-card'))return;
    if(img.classList.contains('elenco-bandeira')){img.remove();return;}
    const fallback=img.classList.contains('elenco-foto')?SILHOUETTE:CREST;
    if(img.getAttribute('src')!==fallback)img.src=fallback;
  },true);
  window.CFFElencos={ready,photo,rank,role,card,grid,refresh,on:(ctx,actions)=>{handlers[ctx]=actions;}};
})();
