#!/usr/bin/env node
'use strict';
// Mantém os jogadores da LAFF 2026 S2 e as equipes das duas edições de 2026 em search-index-lite.json, com o mesmo ID que a página do jogador usa.
// Os endereços das equipes vêm de scripts/build-team-views.py: rode-o antes.
// node scripts/build-search-laff.cjs [--check]
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),file=path.join(root,'search-index-lite.json');
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {build}=require('../js/laff-career-bridge.js');
const EVENT='LAFF 2026 S2';
// Mesma normalização das buscas (js/search-fast.min.js e js/public-shell.min.js).
const norm=v=>String(v||'').replace(/[Øø]/g,'o').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

function update(index,laff){
 const ids=new Set(laff.entries.map(e=>e.id));
 // Sai quem foi vinculado a outro perfil: o endereço antigo já abre o perfil único.
 const items=index.items.filter(x=>x.type!=='player'||!(x.id.startsWith('laff2-')&&!ids.has(x.id))&&!laff.redirects.has(x.id)).map(x=>({...x}));
 const byId=new Map(items.filter(x=>x.type!=='team').map(x=>[x.id,x]));
 for(const e of laff.entries){
  let item=byId.get(e.id);
  if(!item){item={type:'player',id:e.id,title:e.p.name,sub:e.t.name,image:'silhueta.webp',aliases:[],event:EVENT};items.push(item);byId.set(e.id,item);}
  else if(item.event===EVENT)Object.assign(item,{title:e.p.name,sub:e.t.name});
  const names=[e.p.name,e.old?.jogador,...(e.confirmed?.aliases||[])].filter(Boolean);
  // "wlz.r7" também precisa ser achado por "wlzr7".
  for(const name of [...names,...names.map(n=>norm(n).replace(/ /g,''))]){
   if(![item.title,...(item.aliases||[])].some(a=>norm(a)===norm(name)))item.aliases=[...(item.aliases||[]),name];
  }
 }
 // Equipes da LAFF, com o endereço do perfil completo (/equipe/...).
 for(const t of laff.teams){
  const url=laff.teamRoutes[norm(t.name).replace(/ /g,'')];if(!url)continue;
  const id=url.split('/').pop();let item=items.find(x=>x.type==='team'&&x.id===id);
  if(!item){item={type:'team',id,title:t.name,sub:EVENT,image:t.logo||'escudo.webp',aliases:[]};items.push(item);}
  item.url=url;
  for(const name of [t.name,norm(t.name).replace(/ /g,'')])if(![item.title,...(item.aliases||[])].some(a=>norm(a)===norm(name)))item.aliases=[...(item.aliases||[]),name];
 }
 return {...index,items};
}
function current(){const teams=[...json('laff-2026-s2/data.json').teams,...json('dados laff/classificacao.json').laffStandings.map(t=>({name:t.team}))],teamRoutes=json('team-data/historical-index.json').routes;return {...build(...['dados laff/abates.json','laff-2026-s2/data.json','laff-2026-s2/player-identities.json','player-data/routes.json','player-data/aliases.json'].map(json)),teams,teamRoutes};}

if(require.main===module){
 const before=fs.readFileSync(file,'utf8'),next=JSON.stringify(update(JSON.parse(before),current()));
 if(process.argv.includes('--check')){if(next.trim()!==before.trim()){console.error('search-index-lite.json desatualizado: rode node scripts/build-search-laff.cjs');process.exit(1);}}
 else fs.writeFileSync(file,next+(before.endsWith('\n')?'\n':''));
}
module.exports={update,current};
