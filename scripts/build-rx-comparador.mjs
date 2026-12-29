// Gera os números do comparador do Raio-X: node scripts/build-rx-comparador.mjs
// Fontes: team-rx-data/2026/*.json e as funções (posições) cadastradas em cada competição.
import fs from 'node:fs';
import '../raio-x-jogador/model.js';
const M=globalThis.CFF_PLAYER_RX_MODEL,root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
const write=(p,v)=>fs.writeFileSync(new URL(p,root),JSON.stringify(v)+'\n');
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const index=read('player-rx-data/2026/index.json').players,countries=read('player-rx-data/2026/nationalities.json').countries;
const teamIndex=read('team-rx-data/2026/index.json').teams,teams=new Map(teamIndex.map(t=>[t.id,read('team-rx-data/2026/'+t.id+'.json')]));

/* Funções. 3º homem conta como Rush e Sniper como Suporte, a mesma regra do MVP do Mundial. */
const ROLE={RUSH:'RUSH','3º HOMEM':'RUSH',SUP:'SUP',SUPORTE:'SUP',GRAN:'GRAN',GRANADEIRO:'GRAN'};
const teamAlias={loudsnickers:'loud',bigetronbyvitality:'btr'},teamKey=s=>teamAlias[norm(s)]||norm(s);
const sources=[];
function source(){const byName=new Map;sources.push(byName);return (names,role,team)=>{if(!ROLE[role])return;for(const k of new Set(names.filter(Boolean).map(norm))){const l=byName.get(k)||[];l.push({role:ROLE[role],team:teamKey(team)});byName.set(k,l)}}}
// Ordem de preferência: WB S2, Mundial, EWC, WB S1.
{const add=source();for(const p of read('ffws-br-2026-s2/players.json').players)add([p.name,...(p.aliases||[])],p.role,p.team)}
{const add=source(),g=read('ffws-global-2026/mvp-resumo.json'),general=new Map(read('ffws-global-2026/jogadores-resumo.json').players.map(p=>[p.id,p.generalId]));for(const p of g.players)add([p[0],general.get(p[5])],p[2],g.teams[p[1]][0])}
{const add=source();for(const t of read('ewc 2026/times.json').teams)for(const p of t.players)add([p.name,...(p.aliases||[])],p.role,t.name)}
{const add=source();for(const [k,p] of Object.entries(read('ffws-br-2026-s1/player-meta.json').players))add([k,p.name,...(p.aliases||[])],p.role,p.team)}
function roleOf(person){
 const own=new Set(person.teams.map(t=>teamKey(t.name))),names=new Set([person.name,person.id.split('--').pop(),...person.teams.map(t=>t.key)].map(norm));
 const found=byName=>[...names].flatMap(n=>byName.get(n)||[]);
 for(const s of sources){const hit=found(s).find(x=>own.has(x.team));if(hit)return hit.role}
 // Sem equipe em comum, só vale o nome quando ele pertence a um único cadastro.
 const all=sources.flatMap(found);return all.length&&new Set(all.map(x=>x.team)).size===1?all[0].role:null;
}
const players={},scopes={};
for(const person of index){
 players[person.id]={r:roleOf(person),br:countries[person.id]==='br'?1:0};
 const data=M.extract(person,person.teams.map(t=>teams.get(t.id)));
 for(const key of new Set([...data.games,...data.ag].map(r=>r.e+'|'+r.ph))){const [event,phase]=key.split('|');(scopes[key]??={})[person.id]=M.compareRow(M.scoped({...data,games:data.games.filter(r=>r.ph===phase),ag:data.ag.filter(r=>r.ph===phase)},{event}))}
}
write('player-rx-data/2026/comparador.json',{schema:1,fields:M.compareFields,players,scopes});

/* Equipes: mesmos critérios de cobertura da página (EWC usa os totais oficiais; Copa FF só tem totais). */
const valid=v=>typeof v==='number'&&Number.isFinite(v),sum=a=>a.reduce((s,v)=>s+(valid(v)?v:0),0);
const teamScopes={},teamInfo={};
for(const t of teamIndex){
 const data=teams.get(t.id);teamInfo[t.id]={br:t.events.some(e=>['s1','s2','copa'].includes(e))?1:0};
 for(const key of new Set([...data.games,...data.aggregates].map(r=>r[0]+'|'+r[1]))){
  const [e,ph]=key.split('|'),games=data.games.filter(g=>g[0]===e&&g[1]===ph),ag=data.aggregates.filter(r=>r[0]===e&&r[1]===ph),detail=e==='ewc'&&ag.length?[]:games,copa=e==='copa'?ag:[];
  const cq=sum(copa.map(r=>r[3]))/4,with_=i=>games.filter(g=>valid(g[i])),pos=with_(8),placed=games.filter(g=>valid(g[6])&&valid(g[7]));
  const covered=c=>detail.filter(g=>g[10].length===4&&g[10].every(p=>valid(p[c]))).length+sum(ag.filter(r=>valid(r[c+3])).map(r=>r[3]))/4;
  const total=c=>sum(detail.flatMap(g=>g[10].map(p=>p[c])))+sum(ag.map(r=>r[c+3]));
  (teamScopes[key]??={})[t.id]=[games.length+cq,sum(games.map(g=>g[6]))+sum(copa.map(r=>r[4])),with_(6).length+cq,sum(games.map(g=>g[7])),with_(7).length,sum(games.map(g=>g[9])),with_(9).length,pos.filter(g=>g[8]<=3).length,sum(pos.map(g=>g[8])),pos.length,total(2),covered(2),total(3),covered(3),sum(placed.map(g=>g[7]-g[6])),placed.length,pos.filter(g=>g[8]<=5).length,with_(6).filter(g=>g[6]>=10).length,with_(6).length];
 }
}
write('team-rx-data/2026/comparador.json',{schema:1,fields:['q','k','kq','p','pq','w','wq','top3','pos','posq','d','dq','a','aq','pl','plq','top5','ten','detail'],teams:teamInfo,scopes:teamScopes});
const count=Object.values(players).reduce((o,p)=>(o[p.r]=(o[p.r]||0)+1,o),{});console.log(index.length+' jogadores',count,teamIndex.length+' equipes');
