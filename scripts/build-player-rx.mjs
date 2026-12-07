import fs from 'node:fs';
function buildPlayerIndex(teams){
 const players=new Map,bench={};
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 for(const t of teams)for(const [key,p] of Object.entries(t.players)){
  const id=p.href?.startsWith('/jogador/')?p.href.split('/').pop():t.id+'--'+key;
  const games=t.games.filter(g=>g[10].some(r=>r[0]===key)),ag=t.aggregates.filter(r=>r[2]===key);
  if(!games.length&&!ag.length)continue;
  const person=players.get(id)||{id,name:p.name,href:p.href||null,photo:p.photo||null,teams:[],events:[]};
  if(!person.photo&&p.photo)person.photo=p.photo;
  person.teams.push({id:t.id,key,name:t.name,logo:t.logo});
  const scopes=new Map;
  function add(e,ph,q,k,d,a){for(const phase of [ph,'all']){const scope=e+'|'+phase,arr=scopes.get(scope)||[0,0,0,0,0,0,0];arr[0]+=q;[k,d,a].forEach((v,i)=>{if(valid(v)){arr[1+i]+=v;arr[4+i]+=q}});scopes.set(scope,arr)}}
  for(const g of games){if(ag.some(r=>r[0]===g[0]&&r[1]===g[1]))continue;const r=g[10].find(r=>r[0]===key);add(g[0],g[1],1,r[1],r[2],r[3])}
  for(const r of ag)add(r[0],r[1],r[3],r[4],r[5],r[6]);
  for(const [scope,a] of scopes){const e=scope.split('|')[0];if(!person.events.includes(e))person.events.push(e);const bucket=bench[scope]??={};const total=bucket[id]??=[0,0,0,0,0,0,0];a.forEach((v,i)=>total[i]+=v)}
  players.set(id,person);
 }
 return {players:[...players.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')),scopes:bench};
}
const root=new URL('../',import.meta.url);const read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));const teams=read('team-rx-data/2026/index.json').teams.map(t=>read('team-rx-data/2026/'+t.id+'.json'));const data=buildPlayerIndex(teams);fs.mkdirSync(new URL('player-rx-data/2026/',root),{recursive:true});fs.writeFileSync(new URL('player-rx-data/2026/index.json',root),JSON.stringify({schema:1,year:2026,players:data.players})+'\n');fs.writeFileSync(new URL('player-rx-data/2026/benchmark.json',root),JSON.stringify({schema:1,scopes:data.scopes})+'\n');console.log(data.players.length+' players');
