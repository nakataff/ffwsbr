#!/usr/bin/env node
/* Monta os campeões do ano da home a partir dos resultados das equipes. Use --check para conferir. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),ROOT=path.resolve(__dirname,'..');
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),'utf8'));
const esc=value=>String(value).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const OPEN='<ol class="home-champions-grid">',CLOSE='</ol>';

function champions(){
 const found=new Map,manifest=read('career-data/results/manifest.json');
 for(const file of new Set(Object.values(manifest.teams)))for(const event of read('career-data/results/'+file).editions){
  if(!event.stages.some(stage=>stage.finished&&stage.champion))continue;
  if(found.has(event.id))throw Error('Mais de uma campeã em '+event.id);
  found.set(event.id,event.team);
 }
 return found;
}
function render(config,winners){
 return config.tournaments.flatMap(event=>{
  const team=winners.get(event.id);if(!team)return [];
  const name=config.names[team]||team,body=`<span class="home-champion-event">${esc(event.label)}</span><img src="${esc(config.logos[team]||'/escudo.webp')}" alt="" width="72" height="72" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/escudo.webp'"><strong>${esc(name)}</strong>`;
  const cls='home-champion'+(event.world?' is-world':'');
  return ['    <li>'+(event.href?`<a class="${cls}" href="${esc(event.href)}">${body}</a>`:`<div class="${cls}">${body}</div>`)+'</li>'];
 }).join('\n');
}
function build(html){
 const start=html.indexOf(OPEN),end=html.indexOf(CLOSE,start);
 if(start<0||end<0)throw Error('Painel de campeões não encontrado em index.html');
 return html.slice(0,start+OPEN.length)+'\n'+render(read('data/campeonatos-2026.json'),champions())+'\n'+html.slice(end);
}
if(require.main===module){
 const file=path.join(ROOT,'index.html'),html=fs.readFileSync(file,'utf8'),next=build(html);
 if(process.argv.includes('--check')){if(next!==html){console.error('Campeões da home desatualizados. Rode node scripts/build-home-champions.cjs');process.exit(1)}}
 else if(next!==html)fs.writeFileSync(file,next);
 console.log('Campeões da home conferidos.');
}
module.exports={champions,render,build};
