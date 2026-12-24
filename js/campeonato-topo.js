/* Topo único das páginas de campeonato: edições, pódio e abas na mesma ordem.
   Os números vêm de js/campeonatos-dados.js (scripts/build-campeonatos.cjs). */
(() => {
  'use strict';
  const data=window.CFF_CAMPEONATOS_DADOS||{};
  const worldLogo='/ffws-global-2026/Free_Fire_World_Series_2021_icon_allmode.png';
  // Ordem das edições em cada competição: da mais nova para a mais antiga.
  const families={
    laff:{kicker:'Liga Ascensão de Free Fire',logo:'/laff.webp',editions:[['laff-2026-s2','2026 S2'],['laff-2026-s1','2026 S1']],title:label=>'LAFF '+label},
    // A LBFF virou WB em 2024: as duas formam uma sequência só.
    wb:{kicker:'FFWS Brasil',logo:'/wb.webp',editions:[['wb-2026-s2','WB 2026 S2'],['wb-2026-s1','WB 2026 S1'],['wb-2025-s2','WB 2025 S2'],['wb-2025-s1','WB 2025 S1'],['wb-2024','WB 2024'],...[9,8,7,6,5,4,3,1].map(n=>['lbff-'+n,'LBFF '+n,{kicker:'Liga Brasileira de Free Fire',logo:'/lbff.webp'}])],title:label=>label},
    global:{kicker:'Mundial de Free Fire',logo:worldLogo,editions:[['ffws-2026','2026'],['ffws-2025','2025'],['ffws-2024','2024'],['ffws-2023','2023'],['ffws-2022-bangkok','2022 Bangkok'],['ffws-2022-sentosa','2022 Sentosa'],['ffws-2021-singapore','2021'],['ffws-2019','2019']],title:label=>(parseInt(label,10)>=2024?'FFWS Global Finals ':'FFWS ')+label},
    ewc:{kicker:'Esports World Cup',logo:'/ewc%202026/Esports_World_Cup_triangle_icon_darkmode.png',editions:[['ewc-2026','2026']],title:label=>'EWC '+label},
    copa:{kicker:'C.O.P.A. Free Fire',logo:'/copaff26.webp',editions:[2026,2023,2022,2020].map(y=>['copa-ff-'+y,String(y)]),title:label=>'Copa FF '+label}
  };
  // Mesma sequência em todos: início, fases, MVP, equipes, datas, seleções, números.
  const after=(prefix,items)=>items.map(([label,suffix])=>[label,prefix+suffix]);
  const common=[['Ranking MVP','mvp'],['Equipes','equipes'],['Datas','datas'],['Seleções','selecoes'],['Estatísticas','stats']];
  const tail=[['Notas CFF','notas'],['Comparar','comparar']];
  const laff=n=>after('/laff-2026-s'+n+'/#',[['Classificatória','classificacao'],['Repescagem','repescagem'],['Final','final'],...common.map(([label,key])=>[label,'laff-'+key])]);
  const pages={
    'laff-2026-s2':laff(2),
    'laff-2026-s1':laff(1),
    'wb-2026-s2':[...after('/ffws-br-s2/',[['Início','inicio'],['Classificatória','classificatoria'],['Segunda fase','segunda-fase'],['Final','final'],...common,['Raio-X','stats/raio-x/'],...tail])],
    'wb-2026-s1':after('/ffws-br-s1.html#',[['Classificatória','tabela'],['Final','final'],['Ranking MVP','mvp'],['Equipes','equipes'],['Datas','datas'],['Seleções','selecao-da-semana'],['Estatísticas','stats'],['Notas CFF','notas-cff'],['Comparar','comparar-1v1']]),
    'wb-2025-s2':[['Classificatória','@standings'],['Contra Squad','@clash'],['Point Rush','@pointRush'],['Pontos iniciais','@headstart'],['Final','@final'],...after('/index.html#ffws-br-2025-s2-',[...common,...tail]),['Prêmios coletivos','@prize'],['Prêmios individuais','@awards'],['Formato','@format']],
    'ffws-2026':after('/ffws-global-2026/',[['Início','inicio'],['Fase 1','classificatoria'],['Fase 2','segunda-fase'],['Repescagem','last-chance'],['Final','final'],['Ranking MVP','mvp/'],['Equipes','equipes'],['Jogadores','jogadores/'],['Datas','datas'],['Seleções','selecoes'],['Estatísticas','stats/'],['Raio-X','stats/raio-x/'],...tail,['Formato','formato']]),
    'ewc-2026':after('/index.html#ewc-',[['Fase de grupos','grupos'],['Repescagem','repescagem'],['Final','final'],['Ranking MVP','mvp'],['Equipes','equipes'],['Estatísticas','stats']])
  };
  const homes={'laff-2026-s2':'/laff-2026-s2/#final','laff-2026-s1':'/laff-2026-s1/#final','wb-2026-s2':'/ffws-br-s2/inicio','wb-2026-s1':'/ffws-br-s1.html#final','ffws-2026':'/ffws-global-2026/inicio','ewc-2026':'/index.html#ewc-final'};
  const archiveUrl=(id,tab)=>'/index.html?torneio='+id+(tab?'&aba='+tab:'')+'#outros-torneios';
  const homeOf=id=>homes[id]||archiveUrl(id);
  const familyOf=id=>Object.values(families).find(f=>f.editions.some(([key])=>key===id));
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const src=logo=>/^(https?:|\/)/.test(logo)?logo:'/'+logo;
  const months=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  function period(e){
    if(!e.start)return e.year?String(e.year):'';
    const [y,m,d]=e.start.split('-').map(Number),[y2,m2,d2]=(e.end||e.start).split('-').map(Number);
    const end=d2+' de '+months[m2-1]+' de '+y2;
    if(e.start===(e.end||e.start))return end;
    return y===y2&&m===m2?d+' a '+end:d+' de '+months[m-1]+(y===y2?'':' de '+y)+' a '+end;
  }
  const badge=(t,size)=>`<img src="${esc(src(t.logo||'escudo.webp'))}" width="${size}" height="${size}" alt="" data-team-logo="${esc(t.name)}" onerror="this.onerror=null;this.src='/escudo.webp'">`;

  /* ---- Qual campeonato está aberto ---- */
  const archiveId=()=>new URLSearchParams(location.search).get('torneio')||'';
  function resolve(page){
    const path=location.pathname.replace(/index\.html$/,'');
    let match=path.match(/^\/laff-2026-s([12])\/$/);
    if(match){
      const id='laff-2026-s'+match[1],base='/laff-2026-s'+match[1]+'/#';
      if(page==='laff-classificatoria'){const stage=window.cffLAFFTablePhase?.()||'final';return {id,tab:base+(stage==='classificatoria'?'classificacao':stage)};}
      return {id,tab:base+(/profile$/.test(page)?'laff-equipes':page)};
    }
    if(document.body.dataset.cffSeason==='s1')return {id:'wb-2026-s1',tab:'/ffws-br-s1.html#'+page};
    if(path==='/ffws-br-s2/stats/raio-x/')return {id:'wb-2026-s2',tab:path};
    match=path.match(/^\/ffws-global-2026\/(mvp|stats|jogadores|jogador|stats\/raio-x)\/?$/);
    if(match&&!document.getElementById('main-content'))return {id:'ffws-2026',tab:'/ffws-global-2026/'+(match[1]==='jogador'?'jogadores':match[1])+'/'};
    if(page==='outros-torneios'){const id=archiveId();return familyOf(id)?{id,tab:'@'+(archiveTabs().find(t=>t.active)?.key||''),archive:true}:null;}
    if(page.startsWith('ffws-br-s2-'))return {id:'wb-2026-s2',tab:'/ffws-br-s2/'+page.slice(11)};
    if(page.startsWith('ffws-br-2025-s2-'))return {id:'wb-2025-s2',tab:'/index.html#'+page};
    if(page.startsWith('ffws-global-2026-')){const key=page.slice(17);return {id:'ffws-2026',tab:'/ffws-global-2026/'+(key==='equipe'?'equipes':key)};}
    if(/^ewc-(?!.*player-profile)/.test(page))return {id:'ewc-2026',tab:'/index.html#'+(page==='ewc-team-profile'?'ewc-equipes':page==='ewc-2026'?'ewc-grupos':page)};
    return null;
  }

  /* ---- Torneios de arquivo: as abas vêm do próprio torneio ---- */
  const archiveOrder=['format','standings','clash','pointRush','headstart','final','worldDrops','players','teams','prize','awards'];
  function archiveTabs(){
    return [...document.querySelectorAll('#ot-details-tabs .ot-tab')].map(b=>({key:(b.getAttribute('onclick')||'').match(/changeOtTab\('([^']+)'/)?.[1]||'',label:b.textContent.trim(),active:b.classList.contains('active')}))
      .filter(t=>t.key).sort((a,b)=>archiveOrder.indexOf(a.key)-archiveOrder.indexOf(b.key));
  }
  function tabsFor(id,archive){
    if(pages[id])return pages[id];
    return archive?archiveTabs().map(t=>[t.label,'@'+t.key]):[];
  }
  const hrefFor=(id,route)=>route.startsWith('@')?archiveUrl(id,route.slice(1)):route;
  const same=(a,b)=>a.replace(/\/$/,'')===b.replace(/\/$/,'');

  function markup(state){
    const {id,tab,archive}=state,group=familyOf(id),edition=data[id]||{podium:[]},[,label,own]=group.editions.find(([key])=>key===id),family={...group,...own};
    const facts=[period(edition),edition.place,edition.teams?edition.teams+' equipes':''].filter(Boolean);
    const places=['Campeão','Vice','3º lugar'];
    const switcher=family.editions.length>1?`<nav class="camp-edicoes" aria-label="Edições">${family.editions.map(([key,name])=>`<a href="${esc(homeOf(key))}"${key===id?' aria-current="true"':''}>${esc(name)}</a>`).join('')}</nav>`:'';
    const note=edition.note?`<p class="camp-nota"><span>${esc(edition.note.label)}</span>${edition.note.teams.map(t=>`<b>${badge(t,18)}${esc(t.name)}</b>`).join('')}</p>`:'';
    return `<header class="camp-cabeca"><div class="camp-identidade"><img class="camp-logo" src="${esc(family.logo)}" alt=""><div>
      <p class="camp-liga">${esc(family.kicker)}</p><p class="camp-titulo" role="heading" aria-level="1">${esc(family.title(label))}</p>
      <p class="camp-fatos">${facts.map(f=>`<span>${esc(f)}</span>`).join('')}</p></div></div>
      ${edition.podium.length?`<ol class="camp-podio" aria-label="Pódio">${edition.podium.map((t,i)=>`<li class="camp-p${i+1}">${badge(t,i?30:40)}<div><span>${places[i]}</span><strong>${esc(t.name)}</strong></div></li>`).join('')}</ol>`:''}
      ${note}${switcher}</header>
      <nav class="camp-abas" aria-label="Seções do campeonato">${tabsFor(id,archive).map(([name,route])=>`<a href="${esc(hrefFor(id,route))}" data-camp-rota="${esc(route)}"${same(route,tab)?' aria-current="page"':''}>${esc(name)}</a>`).join('')}</nav>`;
  }

  /* ---- Montagem ---- */
  let root=null,shown='',lastPage='';
  function place(archive){
    if(!root){
      root=document.querySelector('[data-camp-topo]')||document.createElement('section');
      root.classList.add('camp-topo');root.addEventListener('click',onClick);
    }
    if(root.hasAttribute('data-camp-topo'))return;
    if(archive){const tabs=document.getElementById('ot-details-tabs');if(tabs&&root.nextElementSibling!==tabs)tabs.before(root);return;}
    const shell=document.getElementById('main-content');
    if(shell){const box=shell.querySelector(':scope > .container')||shell;if(root.parentElement!==box)box.prepend(root);return;}
    const main=document.querySelector('main');
    if(main&&root.nextElementSibling!==main){root.classList.add('camp-topo-solto');main.before(root);}
  }
  function update(page){
    if(page)lastPage=page;
    const state=resolve(lastPage||document.querySelector('.page.active')?.id||'');
    document.body.classList.toggle('camp-ativo',Boolean(state));
    if(!state){if(root)root.hidden=true;return;}
    place(state.archive);root.hidden=false;
    const html=markup(state);
    if(html===shown)return;
    const scroll=root.querySelector('.camp-abas')?.scrollLeft||0;
    root.innerHTML=shown=html;
    root.querySelector('.camp-abas').scrollLeft=scroll;
    center();
  }
  // No celular as listas rolam para o lado; a opção aberta fica sempre à vista.
  function center(){
    root?.querySelectorAll('.camp-abas,.camp-edicoes').forEach(list=>{
      const open=list.querySelector('[aria-current]');
      if(open&&list.scrollWidth>list.clientWidth)list.scrollLeft=open.offsetLeft-(list.clientWidth-open.offsetWidth)/2;
    });
  }
  function onClick(event){
    const link=event.target.closest('a[data-camp-rota]');
    if(!link||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const route=link.dataset.campRota,open=resolve(lastPage);
    if(route.startsWith('@')){
      if(open?.archive&&typeof window.changeOtTab==='function'){event.preventDefault();window.changeOtTab(route.slice(1));}
      return;
    }
    // Dentro da home as páginas trocam sem recarregar o site.
    if(!document.getElementById('main-content')||document.body.dataset.cffSeason==='s1'||typeof window.navigate!=='function')return;
    const id=route.startsWith('/index.html#')?route.slice(12):window.CFF_SEASON_ROUTES?.pageFromPath(route);
    if(id&&document.getElementById(id)?.classList.contains('page')){event.preventDefault();window.navigate(id);}
  }
  function watchArchive(){
    const tabs=document.getElementById('ot-details-tabs');if(!tabs)return;
    let wanted=new URLSearchParams(location.search).get('aba')||'';
    new MutationObserver(()=>{
      const list=archiveTabs();
      if(wanted&&list.length){
        const key=wanted;wanted='';
        const url=new URL(location.href);url.searchParams.delete('aba');history.replaceState(history.state,'',url);
        if(list.some(t=>t.key===key&&!t.active)){window.changeOtTab?.(key);return;}
      }
      update();
    }).observe(tabs,{childList:true});
    const view=document.getElementById('ot-details-view');
    if(view)new MutationObserver(()=>update()).observe(view,{attributes:true,attributeFilter:['style']});
  }
  window.addEventListener('load',center);
  window.CFFCampeonato={update,resolve};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchArchive,{once:true});else watchArchive();
})();
