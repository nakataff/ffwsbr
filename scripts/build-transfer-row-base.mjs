// Regenera data/transfer-row-base.json com as transferências, times e redirecionamentos da Liquipedia Free Fire.
// Uso: node scripts/build-transfer-row-base.mjs   (alguns minutos: respeita o limite de pedidos da Liquipedia)
// Se a Liquipedia recusar no meio, espere e rode de novo: as etapas do dia já baixadas ficam na pasta temporária.
// A página já busca sozinha as páginas a partir de `liveFrom`; rode de novo só para atualizar apelidos e páginas renomeadas.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {parseRows,packPages,pageName,transferPage} from '../js/transfer-row-core.mjs';
const API='https://liquipedia.net/freefire/api.php',OUT=new URL('../data/transfer-row-base.json',import.meta.url),now=new Date(),today=now.toISOString().slice(0,10);
const CACHE=path.join(os.tmpdir(),'transfer-row-base-'+today);fs.mkdirSync(CACHE,{recursive:true});
async function api(params){
 // curl segue o proxy e os certificados do ambiente.
 const body=Object.entries({action:'query',format:'json',formatversion:'2',...params}).flatMap(([k,v])=>['--data-urlencode',k+'='+v]);
 const text=execFileSync('curl',['-s','--compressed','-A','TransferRowBase/1.0',API,...body],{maxBuffer:64e6,encoding:'utf8'});await new Promise(r=>setTimeout(r,6000));
 if(text[0]!=='{')throw Error('A Liquipedia recusou o pedido. Espere alguns minutos e rode de novo.');
 return JSON.parse(text);
}
async function list(params,key){const out=[];let c={};do{const d=await api({...params,...c});out.push(...d.query[key].map(x=>x.title));c=d.continue;}while(c);return out;}
const category=title=>list({list:'categorymembers',cmtitle:title,cmlimit:'500',cmnamespace:'0',cmprop:'title'},'categorymembers');
async function step(name,run){const file=path.join(CACHE,name+'.json');if(fs.existsSync(file))return JSON.parse(fs.readFileSync(file,'utf8'));const value=await run();fs.writeFileSync(file,JSON.stringify(value));return value;}
const low=s=>s.replace(/_/g,' ').replace(/\s+/g,' ').trim().toLowerCase();

const sources=await step('transfers',async()=>{const out={};
 for(const years of [[2019,2020,2021],[2022,2023],[2024],[2025],...Array.from({length:now.getFullYear()-2025},(_,i)=>[2026+i])]){
  const d=await api({prop:'revisions',rvprop:'content',rvslots:'main',titles:[...new Set(years.flatMap(y=>Array.from({length:12},(_,i)=>transferPage(y+'-'+(i+1)).title)))].join('|')});
  for(const p of d.query.pages)if(p.revisions)out[p.title]=p.revisions[0].slots.main.content;
 }
 return out;});
const pages={},keys=new Map();for(let y=2019;y<=now.getFullYear();y++)for(let m=1;m<13;m++){const p=transferPage(y+'-'+m);keys.set(p.title,p.key);}
for(const [title,text] of Object.entries(sources))pages[keys.get(title)]=parseRows(text);
const rows=Object.values(pages).flat(),count=new Map();
for(const r of rows)for(const k of ['team1','team2','team1_2','team2_2'])if(r[k]&&!/[{}|[\]<>]/.test(r[k])){const a=count.get(low(r[k]))||{n:0,names:{}};a.n++;a.names[r[k]]=(a.names[r[k]]||0)+1;count.set(low(r[k]),a);}
for(const t of await step('teams',()=>category('Category:Teams')))if(!count.has(low(t)))count.set(low(t),{n:0,names:{[t]:1}});

/* {{#teampage}} diz a página de cada apelido de time e acusa o que não existe como predefinição. */
const teams=await step('teampage',async()=>{const aliases=[...count.keys()],out={};
 const text=(await api({action:'expandtemplates',prop:'wikitext',text:aliases.map((a,i)=>`${i}=={{#teampage:${a}}}`).join('\n')})).expandtemplates.wikitext;
 for(const line of text.split('\n')){const m=line.match(/^(\d+)==(.+)$/);if(m)out[aliases[m[1]]]=m[2].trim();}
 return out;});
for(const a of Object.keys(teams))if(teams[a].includes('<'))delete teams[a];
/* O código usa o nome da página quando ele é aceito como time; senão, o apelido mais usado. */
const emit={};for(const page of new Set(Object.values(teams)))if(teams[low(page)]!==page){
 const best=Object.keys(teams).filter(a=>teams[a]===page&&count.has(a)).sort((a,b)=>count.get(b).n-count.get(a).n)[0];
 if(best)emit[page]=Object.entries(count.get(best).names).sort((a,b)=>b[1]-a[1])[0][0];
}

const redirects=new Set(await step('redtitles',()=>list({list:'allpages',apfilterredir:'redirects',aplimit:'500',apnamespace:'0'},'allpages')));
const players=await step('plred',async()=>{const out={},used=[...new Set(rows.flatMap(r=>r.people.map(p=>pageName(p.link||p.name))))].filter(n=>redirects.has(n));
 for(let i=0;i<used.length;i+=50)for(const r of (await api({titles:used.slice(i,i+50).join('|'),redirects:'1'})).query.redirects||[])out[r.from]=r.to;
 return out;});
const known=new Set(rows.flatMap(r=>r.people.map(p=>{const n=pageName(p.link||p.name);return players[n]||n;}))),extra=(await step('players',()=>category('Category:Players'))).filter(n=>!known.has(n));

fs.writeFileSync(OUT,JSON.stringify({source:'Liquipedia Free Fire (CC BY-SA 3.0)',generated:today,liveFrom:Object.keys(pages).sort().slice(-4)[0],teams,emit,players,extra,...packPages(pages)})+'\n');
console.log(`${rows.length} linhas, ${Object.keys(teams).length} nomes de time, ${Object.keys(players).length} jogadores renomeados, ${extra.length} páginas sem transferência, ${Math.round(fs.statSync(OUT).size/1024)} KB`);
