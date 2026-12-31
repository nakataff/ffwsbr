#!/usr/bin/env node
'use strict';
/* Gera a página própria de cada torneio (/{id}/index.html) a partir de um só modelo.
   Os dados continuam em novos-torneios/{id}.json e o desenho em js/torneio.js + css/torneio.css.
   Rode depois de scripts/build-campeonatos.cjs. Uso: node scripts/build-paginas-torneios.cjs [--check] */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
global.window={};require(path.join(root,'js/campeonatos-dados.js'));
const editions=window.CFF_CAMPEONATOS_DADOS;
const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// A versão muda sozinha quando o arquivo muda, para ninguém ver a página antiga em cache.
const hash=text=>crypto.createHash('sha1').update(text).digest('hex').slice(0,10);
const url=file=>'/'+encodeURI(file)+'?v='+hash(read(file));
const css=file=>`<link rel="stylesheet" href="${url(file)}">`,js=file=>`<script defer src="${url(file)}"></script>`;

function nameOf(id){
  const p=id.split('-');
  if(p[0]==='wb')return ['WB',p[1],p[2]?.toUpperCase()].filter(Boolean).join(' ');
  if(id.startsWith('lbff-serie-b-'))return 'LBFF Série B '+id.slice(13).toUpperCase();
  if(id.startsWith('lbff-acesso-'))return 'Acesso à LBFF '+p[2];
  if(p[0]==='lbff')return 'LBFF '+p[1];
  if(p[0]==='copa')return 'Copa Free Fire '+p[2];
  if(p[0]==='showmatch')return 'Showmatch '+p[1][0].toUpperCase()+p[1].slice(1)+' '+p[2];
  if(p[0]==='ewc')return 'EWC '+p[1]+' Free Fire';
  return (+p[1]>=2024?'FFWS Global Finals ':'FFWS ')+p[1]+(p[2]?' '+{singapore:'Singapura',bangkok:'Bangkok',sentosa:'Sentosa'}[p[2]]:'');
}
/* Duas edições têm estatísticas completas em módulo próprio; o restante da página é igual. */
const modules={
  'wb-2025-s2':{prefix:'ffws-br-2025-s2-',start:'final',date:'2025-08-22',own:['datas','stats','notas','comparar'],shared:['classificacao','contra-squad','point-rush','final','mvp','equipes','premiacao','formato'],
    css:[],js:['js/ffws-br-season-layout.min.js','ffws-br-2025-s2/config.js','ffws-br-2025-s2/s2.js']},
  'ewc-2026':{prefix:'ewc-',start:'final',date:'2026-07-15',own:['grupos','repescagem','final','mvp','equipes','stats','player-profile','team-profile'],shared:[],
    css:['ewc 2026/ewc.css'],js:['ewc 2026/config.js','ewc 2026/ewc.js']}
};
const ids=[...Object.keys(editions).filter(id=>editions[id].tabs),'ewc-2026'];
const labels={classificacao:'Classificação',mvp:'Ranking MVP'};

function page(id){
  const module=modules[id],name=nameOf(id),e=editions[id],champion=e.podium[0].name;
  const keys=module?module.shared:e.tabs.map(([,key])=>key);
  const start=module?module.start:keys.includes('final')?'final':keys[0];
  const version=hash(id==='ewc-2026'?'':read('novos-torneios/'+id+'.json')+(fs.existsSync(path.join(root,'novos-torneios/abates/'+id+'.json'))?read('novos-torneios/abates/'+id+'.json'):''));
  const description=`${name}: ${e.qualifier?'1º lugar':'campeão'} ${champion}, ${module?'classificação, final, ranking de jogadores, equipes e estatísticas':e.tabs.map(([label])=>label.toLowerCase().replace('mvp','MVP')).join(', ')}.`;
  const sections=[...(module?.own||[]).map(key=>`<div id="${module.prefix+key}" class="page" data-team-date="${module.date}" hidden><div id="${module.prefix+key}-content" data-team-date="${module.date}"></div></div>`),
    ...keys.map(key=>`<section id="${key}" class="page tn-pagina" data-tn-secao aria-label="${esc(labels[key]||e.tabs.find(t=>t[1]===key)?.[0]||key)}" hidden><p class="tn-aviso">Carregando…</p></section>`)].join('\n');
  return `<!doctype html>
<html lang="pt-BR">
<head>
<!-- Gerado por scripts/build-paginas-torneios.cjs. Não editar à mão. -->
<base href="/">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#050810">
<title>${esc(name)} | Central Free Fire</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="https://centralfreefire.com.br/${id}/">
<meta property="og:title" content="${esc(name)} | Central Free Fire">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="https://centralfreefire.com.br/${id}/">
<link rel="icon" href="/central%20free%20fire.webp" type="image/webp">
${['css/bundle.min.css','css/public-shell.css','css/shared-navigation.css','css/team-standard.css','css/ffws-br-season-layout.css','ffws-br-2026-s2/s2.css','css/mvp-ranking.css','css/ffws-br-s1-page.css',...(module?.css||[]),'css/campeonato-topo.css','css/campeonato-equipes.css','css/torneio.css'].map(css).join('\n')}
${js('js/root-page-redirects.js').replace(' defer','')}
</head>
<body data-cff-torneio="${id}" data-nome="${esc(name)}" data-inicio="${start}" data-prefixo="${module?.prefix||''}" data-versao="${version}">
<header class="cff-public-topbar"><div class="cff-public-left"><button class="cff-public-menu-button" id="cff-public-menu-open" type="button" aria-label="Abrir menu">☰</button><div class="cff-public-teams"><button class="cff-public-teams-button" id="cff-public-teams-toggle" type="button" aria-expanded="false">EQUIPES ▼</button><div class="cff-public-teams-dropdown" id="cff-public-teams-dropdown"><div class="cff-public-teams-grid" id="cff-public-teams-grid"></div></div></div></div><a class="cff-public-brand" href="/index.html"><img src="/central free fire.webp" alt="Central Free Fire"><span>CENTRAL FREE FIRE</span></a><div class="cff-public-search"><div class="cff-public-search-row"><input id="cff-public-search-input" type="search" placeholder="BUSCAR JOGADOR, EQUIPE OU PÁGINA..." autocomplete="off" aria-label="Buscar"><button id="cff-public-search-submit" type="button">⌕</button></div><div id="cff-public-search-results" class="cff-public-search-results"></div></div></header>
<div class="cff-public-overlay" id="cff-public-overlay"></div>
<aside class="cff-public-sidebar" id="cff-public-sidebar" aria-label="Menu lateral"><div class="cff-public-sidebar-head"><span>MENU</span><button class="cff-public-sidebar-close" id="cff-public-menu-close" type="button" aria-label="Fechar menu">✕</button></div><nav class="cff-public-sidebar-nav" id="cff-public-sidebar-nav"></nav></aside>
<main class="cff-s1-page">
<section data-camp-topo></section>
${sections}
<noscript><p>Ative o JavaScript para ver as tabelas do torneio.</p></noscript>
</main>
${['js/campeonatos-dados.js','js/campeonato-topo.js','js/team-logo-resolver.min.js','js/global-team-logos.js','js/year-ranking-logo-sheet.js','js/player-photo-resolver.min.js','js/campeonato-equipes.js','js/mvp-ranking.js','js/torneio.js',...(module?.js||[]),'js/season-routes.js','js/shared-navigation.js','js/public-shell.min.js','js/site-back-navigation.min.js'].map(js).join('\n')}
<script type="module" src="/js/public-account.js?v=20261104-predictions-page-v1"></script>
</body>
</html>
`;
}
// Só a versão de cache pode ficar para trás; o conteúdo da página, não.
const plain=text=>text.replace(/\?v=[\w-]+/g,'').replace(/data-versao="\w*"/,'');
let failed=false;
for(const id of ids){
  const file=path.join(root,id,'index.html'),text=page(id);
  if(process.argv.includes('--check')){if(!fs.existsSync(file)||plain(fs.readFileSync(file,'utf8'))!==plain(text)){console.error(id+'/index.html está desatualizado. Rode node scripts/build-paginas-torneios.cjs');failed=true;}}
  else{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);}
}
if(failed)process.exit(1);
console.log('Páginas de torneio:',ids.length);
