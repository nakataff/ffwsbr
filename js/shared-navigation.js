/* One navigation catalogue for the home and standalone public pages. */
(() => {
  'use strict';
  const routes = (prefix, entries) => entries.map(([label, suffix]) => [label, prefix + suffix]);
  const season = [['Classificatória','classificatoria'],['Segunda fase','segunda-fase'],['Final','final'],['Ranking MVP','mvp'],['Equipes','equipes'],['Datas','datas'],['Seleções da season','selecoes'],['Estatísticas gerais','stats'],['Notas CFF','notas'],['Comparar jogadores','comparar']];
  const laffSeason = [['Classificatória','classificacao'],['Repescagem','repescagem'],['Final','final'],['Ranking MVP','laff-mvp'],['Equipes','laff-equipes'],['Datas','laff-datas'],['Seleções','laff-selecoes'],['Estatísticas gerais','laff-stats']];
  const worldPages = routes('ffws-global-2026-',[['Início','inicio'],['Formato','formato'],['Knockout • Fase 1','classificatoria'],['Knockout • Fase 2','segunda-fase'],['Repescagem','last-chance'],['Grande Final','final'],['Jogadores','jogadores'],...season.slice(3)]);
  const groups = [
    ['brasil','Torneios Brasil',[
      ['s2','WB 2026 S2',[['Início','ffws-br-s2-inicio'],...routes('ffws-br-s2-',season),['Raio-X da S2','/ffws-br-s2/stats/raio-x/']]],
      ['s1','WB 2026 S1',routes('/ffws-br-s1.html#',[['Classificatória','tabela'],['Final','final'],['Ranking MVP','mvp'],['Equipes','equipes'],['Datas','datas'],['Seleções da season','selecao-da-semana'],['Estatísticas gerais','stats'],['Notas CFF','notas-cff'],['Comparar jogadores','comparar-1v1']])],
      ['laff-s2','LAFF 2026 S2',routes('/laff-2026-s2/#',laffSeason)],
      ['laff','LAFF 2026 S1',routes('/laff-2026-s1/#',laffSeason)],
      ['s25','WB 2025 S2',routes('/wb-2025-s2/#',[['Classificatória','classificacao'],['Contra Squad','contra-squad'],['Final','final'],...season.slice(3).filter(([,key])=>key!=='selecoes')])]
    ]],
    ['internacional','Torneios internacionais',[
      ['global26','FFWS Global Finals 2026',worldPages],
      ['ewc','EWC 2026',routes('/ewc-2026/#',[['Fase de grupos','grupos'],['Repescagem','repescagem'],['Final','final'],['Ranking MVP','mvp'],['Equipes','equipes'],['Estatísticas gerais','stats']])],
      ['sea','FFWS SEA 2026 S1',[['Visão geral','ffws-sea-2026-s1']]],
      ['latam','FFWS LATAM S1',[['Visão geral','ffws-latam-s1']]]
    ]]
  ];
  const mainLinks = [['Minha conta / Entrar','/conta.html'],['Início','home'],['Mercado da bala','mercado'],['Tier Constructor','/tier-constructor.html'],['Planejador de elencos','/planejador-de-elencos.html'],['Camp ao vivo','/camp-ao-vivo.html'],['WB Manager Beta','/manager.html']];
  const historyLinks = [['Hall da Fama','hall-da-fama'],['Registro detalhado','registro-detalhado'],['Ranking anual de times','/ranking-anual.html'],['Ranking anual de abates','/ranking-anual-abates.html'],['Outros torneios','outros-torneios'],['Equipes históricas','/equipes-historicas.html'],['Outras equipes','outras-equipes']];
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const href = route => route==='mercado'?'/mercado.html':route.startsWith('/') ? route : (window.CFF_SEASON_ROUTES?.pathForPage(route) || '/index.html#' + route);
  const link = ([label,route]) => `<a class="cff-menu-link" href="${esc(href(route))}" data-cff-route="${esc(route)}" ${route==='/conta.html'?'data-account-entry':''}>${esc(label)}</a>`;
  const details = (key,title,body,extra='') => `<details class="cff-menu-group ${extra}" data-cff-group="${key}"><summary>${esc(title)}<span aria-hidden="true">⌄</span></summary><div class="cff-menu-items">${body}</div></details>`;
  const featured = `<details class="cff-menu-group cff-menu-featured" data-cff-featured>
    <summary><img src="/ffws-global-2026/Free_Fire_World_Series_2021_icon_allmode.png" width="30" height="26" alt="">
      <span class="cff-menu-featured-copy"><small>EM DESTAQUE</small>FFWS GLOBAL FINALS 2026</span>
      <svg class="cff-menu-featured-chevron" width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="m5 7 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </summary><div class="cff-menu-items">${worldPages.map(link).join('')}</div>
  </details>`;
  const raioX = `<div class="cff-menu-raiox" role="group" aria-labelledby="cff-menu-raiox-title"><span id="cff-menu-raiox-title">Raio-X</span><div>${[['Equipes','/raio-x-equipe/'],['Jogadores','/raio-x-jogador/']].map(([label,route]) => link([label,route+'?aba=panorama'])).join('')}</div></div>`;
  const menu = '<div class="cff-menu-label">Principal</div>' + mainLinks.map(item => (item[1]==='/tier-constructor.html'?raioX:'')+link(item)).join('') + featured + groups.map(([key,title,events]) => details(key,title,events.map(([id,name,entries]) => details(id,name,entries.map(link).join(''),'cff-menu-tournament')).join(''))).join('') + details('historico','Histórico',historyLinks.map(link).join(''))  + details('contato','Contato',link(['Sobre','sobre'])) + details('ferramentas','Ferramentas',link(['Gerador de card','/gerador-de-card.html'])) + '<div class="cff-menu-label">Sistema</div>' + link(['Notas de atualização','/notas-de-atualizacao.html']);
  const close = () => { window.closeSidebar?.(); document.getElementById('cff-public-menu-close')?.click(); };
  function go(event, route) {
    if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || route.startsWith('/') || route==='mercado') return;
    if(document.getElementById('main-content') && typeof window.navigate === 'function') {event.preventDefault(); close(); window.navigate(route);}
  }
  function mount(root) {
    if(!root || root.dataset.cffUnifiedMenu) return;
    root.dataset.cffUnifiedMenu='1'; root.classList.add('cff-unified-menu'); root.innerHTML=menu;
    root.addEventListener('click', event => {const a=event.target.closest('a[data-cff-route]'); if(a){go(event,a.dataset.cffRoute);close();}});
    root.querySelectorAll('.cff-menu-tournament').forEach(group => group.addEventListener('toggle', () => {if(group.open) group.parentElement.querySelectorAll(':scope > .cff-menu-tournament').forEach(other => {if(other!==group)other.open=false;});}));
    setActive(current());
  }
  const current = () => window.CFF_SEASON_ROUTES?.pageFromLocation() || document.querySelector('.page.active')?.id || location.hash.slice(1) || 'home';
  // Um único menu de acesso rápido, exclusivo das páginas públicas no celular.
  function bottomCategory(page) {
    const path=location.pathname.toLowerCase();
    if(path.includes('conta.html')||path.startsWith('/perfil/'))return 'profile';
    if(path.includes('interacoes.html')||path.includes('comunidade.html'))return 'community';
    if(String(page).startsWith('ffws-global-2026-')||path.includes('ffws-global-2026'))return 'worlds';
    if(path.includes('ranking-anual')||/(?:stats|mvp|registro|notas|comparar|ranking)/i.test(String(page)))return 'stats';
    return 'home';
  }
  function updateBottomNav(page) {
    if(window.CFFMobileDock){window.CFFMobileDock.refresh(page);return;}
    const root=document.querySelector('.cff-bottom-navigation');if(!root)return;
    const key=bottomCategory(page);
    root.querySelectorAll('a[data-cff-bottom]').forEach(a=>{
      const selected=a.dataset.cffBottom===key;
      a.classList.toggle('is-current',selected);
      if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
  }
  function installBottomNav() {
    if(document.querySelector('.cff-bottom-navigation') || /(^|\/)admin(?:[-/.]|$)/i.test(location.pathname))return;
    const links=[
      ['home','Início','home','<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>'],
      ['worlds','Mundial','ffws-global-2026-inicio','<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c4 5 4 13 0 18M12 3c-4 5-4 13 0 18"/>'],
      ['stats','Estatísticas','registro-detalhado','<path d="M4 20V11m6 9V5m6 15v-8m4 8H2"/>'],
      ['community','Comunidade','/interacoes.html','<path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m12 0v-2a4 4 0 0 0-3-3.87M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 3a4 4 0 0 1 0 8"/>'],
      ['profile','Perfil','/conta.html','<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>']
    ];
    const nav=document.createElement('nav');nav.className='cff-bottom-navigation';nav.setAttribute('aria-label','Navegação rápida');
    nav.innerHTML=links.map(([key,label,route,svg])=>'<a data-cff-bottom="'+key+'" data-cff-bottom-route="'+route+'" href="'+esc(href(route))+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+svg+'</svg><span>'+label+'</span></a>').join('');
    nav.addEventListener('click',event=>{
      const link=event.target.closest('a[data-cff-bottom-route]');
      if(link)go(event,link.dataset.cffBottomRoute);
    });
    nav.id='cff-bottom-navigation';
    document.body.append(nav);
    // O botão fica fora do nav para continuar acessível quando a barra é recolhida.
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='cff-bottom-navigation-toggle';
    toggle.setAttribute('aria-controls',nav.id);
    toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>';
    const preference='cff-bottom-navigation-collapsed-v1';
    let collapsed=false;
    try{collapsed=localStorage.getItem(preference)==='1';}catch(_){}
    function syncCollapse(){
      nav.classList.toggle('is-collapsed',collapsed);
      nav.inert=collapsed;
      nav.setAttribute('aria-hidden',String(collapsed));
      toggle.classList.toggle('is-collapsed',collapsed);
      toggle.setAttribute('aria-expanded',String(!collapsed));
      const label=collapsed?'Mostrar menu inferior':'Ocultar menu inferior';
      toggle.setAttribute('aria-label',label);
      toggle.title=label;
    }
    toggle.addEventListener('click',()=>{
      collapsed=!collapsed;
      try{localStorage.setItem(preference,collapsed?'1':'0');}catch(_){}
      syncCollapse();
    });
    document.body.append(toggle);
    syncCollapse();
    if(!document.querySelector('script[data-cff-mobile-dock]')){
      const script=document.createElement('script');
      script.src='/js/mobile-dock.js?v=20261104-chat-toggle-v1';
      script.dataset.cffMobileDock='1';
      document.head.append(script);
    }
    updateBottomNav(current());
  }
  function showTrail(page) {
    const main=document.getElementById('main-content');
    if(!main){
      const content=document.querySelector('main');
      if(!content || !document.querySelector('.cff-public-topbar') || document.querySelector('nav[aria-label="Localização"],.rx-breadcrumb,[aria-label="Breadcrumb"]'))return;
      const trail=document.createElement('nav');
      trail.className='cff-section-trail';trail.setAttribute('aria-label','Localização');
      const home=document.createElement('a');home.href='/';home.textContent='Início';trail.append(home);
      function divide(){const d=document.createElement('span');d.textContent='/';d.setAttribute('aria-hidden','true');trail.append(d);}
      const origin=new URLSearchParams(location.search).get('voltar') || document.referrer;
      try{
        const u=new URL(origin||'/',location.origin+'/');
        const parent=window.CFF_SEASON_ROUTES?.pageFromPath(u.pathname)||u.hash.slice(1);
        const entries=groups.flatMap(([, ,events])=>events.flatMap(([,title,links])=>links.map(([label,route])=>({title,label,route}))));
        const item=entries.find(x=>x.route===parent);
        if(item&&u.origin===location.origin&&u.pathname+u.search+u.hash!==location.pathname+location.search+location.hash){
          divide();const a=document.createElement('a');a.href=u.pathname+u.search+u.hash;a.textContent=item.title+' · '+item.label;trail.append(a);
        }
      }catch{}
      divide();const current=document.createElement('strong');current.setAttribute('aria-current','page');
      current.textContent=document.title.split(/\s+[|·]\s+/)[0].trim()||'Página atual';trail.append(current);content.before(trail);
      return;
    }
    if(!document.getElementById(page)?.classList.contains('page'))return;
    let trail=document.getElementById('cff-section-trail');
    if(!trail){
      trail=document.createElement('nav');
      trail.id='cff-section-trail';
      trail.className='cff-section-trail';
      trail.setAttribute('aria-label','Localização');
      main.prepend(trail);
    }
    trail.hidden=page==='home';
    if(trail.hidden)return;
    const parts=[['Início','/']];
    let label;
    for(const [, , events] of groups) for(const [, title, entries] of events){
      const i=entries.findIndex(([,route])=>route===page || (document.body.dataset.cffSeason==='s1' && route==='/ffws-br-s1.html#'+page));
      if(i<0)continue;
      if(i!==0) parts.push([title,href(entries[0][1])]);
      label=i===0 ? title : entries[i][0];
    }
    label ||= [...historyLinks,...mainLinks,['Sobre','sobre']].find(([,route])=>route===page)?.[0]
      || document.getElementById(page).querySelector('h1,h2')?.textContent?.trim() || page.replaceAll('-',' ');
    trail.replaceChildren();
    for(const [title,url] of parts){
      const a=document.createElement('a');a.href=url;a.textContent=title;trail.append(a);
      const divider=document.createElement('span');divider.setAttribute('aria-hidden','true');divider.textContent='/';trail.append(divider);
    }
    const current=document.createElement('strong');current.textContent=label;current.setAttribute('aria-current','page');trail.append(current);
  }
  function returnFromSection(){
    if(window.cffGoBack)return window.cffGoBack();
    if(history.state?.cffPrevious || (document.referrer && new URL(document.referrer).origin===location.origin && history.length>1))return history.back();
    location.href=document.querySelector('nav[aria-label="Localização"] a:last-of-type')?.href || '/';
  }
  function setActive(page) {
    showTrail(page);
    window.CFFCampeonato?.update(page);
    document.querySelectorAll('.cff-unified-menu').forEach(root => {
      root.querySelectorAll('[data-cff-route]').forEach(a => {
        const route=a.dataset.cffRoute,isWorld=route.startsWith('ffws-global-2026-');
        const active=route==='mercado'?location.pathname==='/mercado.html':route.startsWith('/') ? (route.includes('#')?location.pathname+location.hash:location.pathname)===route : (isWorld||document.getElementById('main-content')) && route===page;
        a.classList.toggle('active',Boolean(active));
        if(active){
          a.setAttribute('aria-current','page');
          // Only expand the featured copy automatically; the international menu can still be opened manually.
          if(!isWorld||a.closest('[data-cff-featured]'))for(let parent=a.parentElement;parent&&parent!==root;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
        }else a.removeAttribute('aria-current');
      });
      root.querySelector('[data-cff-featured]')?.classList.toggle('active',String(page).startsWith('ffws-global-2026-'));
    });
    const row=document.querySelector('.cff-mobile-return'); if(row)row.hidden=Boolean(document.getElementById('main-content') && page==='home');
    updateBottomNav(page);
    const quick=document.getElementById('cff-mobile-shortcuts'); if(quick){const prefix=page.startsWith('ffws-global-2026-')?'ffws-global-2026-':page.startsWith('ffws-br-2025-s2-')?'ffws-br-2025-s2-':'ffws-br-s2-';quick.querySelectorAll('[data-cff-shortcut]').forEach(a=>{const route=prefix+a.dataset.cffShortcut;a.dataset.cffRoute=route;a.href=href(route);a.classList.toggle('active',route===page);});}
  }
  function setupMobile() {
    const homeBar=document.querySelector('.nav-mobile-bar'),publicBar=document.querySelector('.cff-public-topbar'),bar=homeBar||publicBar;
    if(!bar)return;
    bar.classList.add('cff-mobile-header');
    const logo=bar.querySelector('.nav-mobile-home-btn,.cff-public-brand');
    if(!logo)return;
    // Logo central fixa, sem seta e sem uma segunda navegação expansível.
    if(homeBar){
      homeBar.querySelector('.nav-mobile-tabs')?.remove();
      homeBar.insertBefore(logo,homeBar.querySelector('.nav-mobile-right'));
    }
    let actions=bar.querySelector('.nav-mobile-right,.cff-public-account-host');
    if(!actions){
      actions=document.createElement('div');actions.className='cff-public-account-host';
      const search=bar.querySelector('.cff-public-search');if(search)actions.append(search);
      bar.append(actions);
    }
    let searchButton=actions.querySelector('.nav-mobile-search-btn,.cff-mobile-search-button');
    if(!searchButton){
      searchButton=document.createElement('button');searchButton.type='button';searchButton.className='cff-mobile-search-button';
      searchButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m15.5 15.5 5 5"></path></svg>';
      actions.prepend(searchButton);
      searchButton.addEventListener('click',()=>{
        if(!publicBar)return;
        const opened=!publicBar.classList.contains('cff-mobile-search-open');
        publicBar.classList.toggle('cff-mobile-search-open',opened);
        searchButton.setAttribute('aria-expanded',String(opened));
        if(opened)publicBar.querySelector('#cff-public-search-input')?.focus();
      });
    }
    searchButton.classList.remove('cff-search-in-shortcuts');
    searchButton.setAttribute('aria-label','Buscar no site');
    const brand=document.createElement('div');brand.className='cff-mobile-brand';
    logo.before(brand);brand.append(logo);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&publicBar?.classList.contains('cff-mobile-search-open')){
        publicBar.classList.remove('cff-mobile-search-open');
        searchButton.setAttribute('aria-expanded','false');
        searchButton.focus();
      }
    });
    const main=document.querySelector('#main-content,main');
    if(main){
      const row=document.createElement('div');row.className='cff-mobile-return';
      const back=document.createElement('button');back.type='button';back.textContent='← Voltar';
      back.addEventListener('click',returnFromSection);
      row.append(back);if(homeBar)main.prepend(row);else main.before(row);
    }
  }
  window.CFFNavigation={mount,setActive};
  function boot(){mount(document.querySelector('#sidebar-panel .sidebar-nav'));mount(document.getElementById('cff-public-sidebar-nav'));setupMobile();installBottomNav();setActive(current());}
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot();
  window.addEventListener('hashchange',()=>setActive(current()));
  window.addEventListener('cff:pretty-route',()=>setActive(current()));
})();


