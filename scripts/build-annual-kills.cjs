'use strict';
// Ranking anual de abates do Brasil. Gera um resumo estático com as mesmas cinco
// competições do ranking anual de equipes. Execução offline, sem banco de dados.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.join(__dirname,'..'),OUT='ranking-data/abates-brasil-2026.json';
const FILES=['lbffData.json','ffws-br-2026-s2/hall-player-stats.json','ranking-data/hall-extra-events.json','ranking-data/brasil-2026.json','ranking-data/brasil-2026-source.json','player-data/photo-map.json'];
const EVENTS=[['copa','Copa FF','Copa FF 2026'],['s1','WB S1','FFWS BR 2026 S1'],['ewc','EWC','EWC 2026'],['s2','WB S2','FFWS BR 2026 S2'],['global','Mundial','FFWS Global Finals 2026']];
// Mesma identidade usada pelo Hall da Fama (scripts/build-hall-extra-events.py).
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/0/g,'O').replace(/[^A-Z0-9]/g,'');
const compareRows=(a,b)=>b.kills-a.kills||b.matches-a.matches||a.name.localeCompare(b.name,'pt-BR');
function build([history,s2,extras,teams,source,photoMap],exists=file=>fs.existsSync(path.join(ROOT,file))){
  const players=new Map(),logos=new Map(teams.rows.map(r=>[r.team,r.logo]));
  const teamName=v=>{const name=String(v||'').trim().toUpperCase();return source.aliases[name]||name;};
  const add=(event,key,name,team,kills,matches)=>{
    if(![kills,matches].every(n=>Number.isInteger(n)&&n>=0))throw Error(`Dados inválidos: ${name} em ${event}`);
    if(!matches)return;
    const p=players.get(key)||{key,name,results:[]};
    if(p.results.some(r=>r.event===event))throw Error(`Jogador duplicado: ${name} em ${event}`);
    p.results.push({event,team:teamName(team),kills,matches});players.set(key,p);
  };
  const extra=family=>{const found=extras.events.filter(e=>e.family===family&&e.year===2026);if(found.length!==1)throw Error('Competição ausente: '+family);return found[0].rows;};
  // Estrangeiros da EWC e do Mundial têm chave com prefixo próprio e ficam fora do recorte Brasil.
  const international=key=>/^(?:ewc|global):/.test(key);
  for(const [key,name,team,kills,matches] of extra('copa'))add('copa',key,name,team,kills,matches);
  for(const [name,editions] of Object.entries(history)){const r=editions['WB 2026 S1'];if(r)add('s1',norm(name),name,r.team,r.k,r.q);}
  for(const [key,name,team,kills,matches] of extra('ewc'))if(!international(key))add('ewc',key,name,team,kills,matches);
  for(const p of Object.values(s2.players)){add('s2',norm(p.name),p.name,p.team,p.kills,p.matches);const saved=players.get(norm(p.name));if(saved)saved.name=p.name;}
  for(const [key,name,team,kills,matches] of extra('global'))if(!international(key))add('global',key,name,team,kills,matches);
  const photo=name=>{const key=norm(name).toLowerCase(),raw=String(name).toLowerCase().replace(/[^a-z0-9]/g,'');for(const file of [`home-assets/players/${raw}.webp`,photoMap.photos[raw],photoMap.photos[key]])if(file&&!/^https?:/.test(file)&&exists(file))return file;return '';};
  const rows=[...players.values()].map(p=>{const last=p.results.at(-1);return {name:p.name,team:last.team,logo:logos.get(last.team)||'',photo:photo(p.name),kills:p.results.reduce((n,r)=>n+r.kills,0),matches:p.results.reduce((n,r)=>n+r.matches,0),results:p.results};}).sort(compareRows);
  // Empates em abates e quedas dividem a posição.
  rows.forEach((r,i)=>{const prev=rows[i-1];r.rank=prev&&prev.kills===r.kills&&prev.matches===r.matches?prev.rank:i+1;});
  return {year:2026,region:'Brasil',updatedAt:extras.updatedAt,events:EVENTS.map(([id,label,name])=>({id,label,name})),rows};
}
module.exports={build,FILES,OUT,norm};
if(require.main===module){
  const content=JSON.stringify(build(FILES.map(f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')))))+'\n',dest=path.join(ROOT,OUT);
  if(process.argv.includes('--check')){if(!fs.existsSync(dest)||fs.readFileSync(dest,'utf8')!==content){console.error('Ranking anual de abates desatualizado. Rode node scripts/build-annual-kills.cjs');process.exit(1);}}
  else fs.writeFileSync(dest,content);
  console.log('Ranking anual de abates:',Buffer.byteLength(content),'bytes');
}
