/* Compatibility for pages moved out of the old index shell. */
(() => {
  'use strict';
  const season=['tabela','final','mvp','equipes','datas','selecao-da-semana','stats','notas-cff','comparar-1v1'];
  const world={'ffws-global-2026-stats':'/ffws-global-2026/stats/','ffws-global-2026-mvp':'/ffws-global-2026/mvp/'};
  // WB 2025 S2 e EWC 2026 saíram da home e têm página própria.
  const wb25=['classificatoria','contra-squad','final','mvp','equipes','datas','selecoes','stats','notas','comparar'].map(tab=>['ffws-br-2025-s2-'+tab,'/wb-2025-s2/#'+({classificatoria:'classificacao',selecoes:'premiacao'}[tab]||tab)]);
  const ewc=['grupos','repescagem','final','mvp','equipes','stats'].map(tab=>['ewc-'+tab,'/ewc-2026/#'+tab]);
  const pages={mercado:'/mercado.html',...world,...Object.fromEntries([...wb25,...ewc,['ewc-2026','/ewc-2026/']]),...Object.fromEntries(season.map(page=>[page,'/ffws-br-s1.html#'+page]))};
  window.CFF_ROOT_PAGES=pages;
  window.cffRootPageUrl=(page,search='')=>Object.hasOwn(pages,page) ? (Object.hasOwn(world,page)?pages[page]+search:pages[page].replace('#',search+'#')) : '';
  // Links antigos: /index.html?torneio=lbff-9&aba=players#outros-torneios
  const tabs={format:'formato',standings:'classificacao',clash:'contra-squad',pointRush:'point-rush',headstart:'final',final:'final',worldDrops:'classificacao',players:'mvp',teams:'equipes',prize:'premiacao',awards:'premiacao'};
  window.cffTournamentUrl=(id,tab='')=>{
    if(!/^(?:wb-20\d\d|lbff-(?:\d|serie-b-\d|acesso-\d)|ffws-20(?:19|2[1-5])|copa-ff-20\d\d|showmatch-[a-z]+-20\d\d)[a-z0-9-]*$/.test(id||''))return '';
    return '/'+id+'/'+(tabs[tab]?'#'+tabs[tab]:'');
  };
  function redirect(){
    if(!/^\/(?:index\.html)?$/.test(location.pathname))return;
    const query=new URLSearchParams(location.search),own=window.cffTournamentUrl(query.get('torneio'),query.get('aba')||'');
    if(own){location.replace(own);return;}
    const page=location.hash.slice(1),url=window.cffRootPageUrl(page,location.search);
    if(url)location.replace(url);
  }
  redirect();
  // Aba aberta direto pelo endereço: o CSS já guarda o lugar do botão Voltar e da trilha.
  if(/^\/(?:index\.html)?$/.test(location.pathname)&&/^#(?:ffws-br-s2|ffws-global-2026)-/.test(location.hash)){
    const root=document.documentElement;root.dataset.cffSecao='';
    setTimeout(()=>root.removeAttribute('data-cff-secao'),8000); // se a aba não abrir, a home volta a aparecer
  }
  window.addEventListener('hashchange',redirect);
})();
