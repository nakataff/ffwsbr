(()=>{'use strict';
// Keep an explicit tournament link across legacy navigation initialization.
const initialTournament=new URLSearchParams(location.search).get('torneio');
if(initialTournament&&/^[a-z0-9-]{1,100}$/.test(initialTournament))window.cffInitialTournament=initialTournament;
const sections=['classificatoria','segunda-fase','final','mvp','equipes','datas','selecoes','stats','notas','comparar'];
const prefixes=['ffws-br-s2','ffws-global-2026'];
const pages=new Map(prefixes.flatMap(prefix=>sections.map(section=>[prefix+'-'+section,'/'+prefix+'/'+section])));
pages.set('ffws-global-2026-jogadores','/ffws-global-2026/jogadores');
pages.set('ffws-global-2026-jogador','/ffws-global-2026/jogador');
pages.set('ffws-global-2026-equipe','/ffws-global-2026/equipe');
pages.set('ffws-global-2026-inicio','/ffws-global-2026/inicio');
pages.set('ffws-br-s2-inicio','/ffws-br-s2/inicio');
pages.set('ffws-global-2026-last-chance','/ffws-global-2026/last-chance');
pages.set('ffws-global-2026-formato','/ffws-global-2026/formato');
function pageFromPath(path=location.pathname){for(const prefix of prefixes){const match=String(path).match(new RegExp('^/'+prefix+'/([^/]+)(?:/index\\.html|/)?$'));if(match&&pages.has(prefix+'-'+match[1]))return prefix+'-'+match[1];}return '';}
function pathForPage(page){return pages.get(page)||'';}
function pageFromLocation(){const hash=location.hash.replace(/^#/,'');return pages.has(hash)?hash:pageFromPath();}
// Título e endereço oficial de cada aba; sem isso, todas ficavam com os da home.
const events={'ffws-br-s2':'WB 2026 S2','ffws-global-2026':'FFWS Global Finals 2026'};
const names={inicio:'Início',formato:'Formato',classificatoria:'Classificatória','segunda-fase':'Segunda fase','last-chance':'Last Chance',final:'Final',mvp:'Ranking MVP',equipes:'Equipes',datas:'Datas',selecoes:'Seleções',stats:'Estatísticas',notas:'Notas CFF',comparar:'Comparar jogadores',jogadores:'Jogadores'};
const worldNames={classificatoria:'Knockout • Fase 1','segunda-fase':'Knockout • Fase 2',final:'Grande Final',selecoes:'Seleções da season',stats:'Estatísticas gerais'};
function titleForPage(page){const prefix=prefixes.find(value=>pages.has(page)&&page.startsWith(value+'-'));if(!prefix)return '';const tab=page.slice(prefix.length+1),name=prefix==='ffws-global-2026'&&worldNames[tab]||names[tab];return name?name+' · '+events[prefix]+' | Central Free Fire':'';}
let base=null;
function applyHead(page){
 document.documentElement?.removeAttribute('data-cff-secao'); // a aba já abriu
 const canonical=document.querySelector('link[rel="canonical"]');
 base??={title:document.title,url:canonical?.getAttribute('href')||''};
 if(/^ffws-global-2026-(?:equipe|jogador)$/.test(page))return; // o próprio perfil define o título
 document.title=titleForPage(page)||base.title;
 if(canonical&&base.url)canonical.setAttribute('href',titleForPage(page)?'https://centralfreefire.com.br'+pathForPage(page):base.url);
}
window.CFF_SEASON_ROUTES={pageFromPath,pathForPage,pageFromLocation,titleForPage,applyHead};
})();
