import fs from 'node:fs';
function panoramaRows(teams,support,countries=null,region="all"){
 const valid=v=>typeof v==="number"&&Number.isFinite(v),sum=a=>a.reduce((s,v)=>s+(valid(v)?v:0),0),out={};
 for(const t of teams){
  const scopes=new Set([...t.games,...t.aggregates].map(r=>r[0]+"|"+r[1]));
  for(const scope of scopes){const [e,ph]=scope.split("|"),games=t.games.filter(g=>g[0]===e&&g[1]===ph),c=e==="copa"?support.copa[t.id]?.phases?.[ph]:null;
   const q=c?.q??games.length,k=c?.k??(games.length&&games.every(g=>valid(g[6]))?sum(games.map(g=>g[6])):null),w=games.length&&games.every(g=>valid(g[9]))?sum(games.map(g=>g[9])):null,p=games.length&&games.every(g=>valid(g[7]))?sum(games.map(g=>g[7])):null;
   const b=out[scope]??={teams:[],records:{},maps:{}};
   if(q)b.teams.push([t.id,q,k,w,p]);
   const best=(key,value,id,day,drop,map,date)=>{if(!valid(value))return;const row=[value,id,t.id,day,drop,map,date,e,ph];const list=b.records[key]??=[];if(!list.length||value>list[0][0])b.records[key]=[row];else if(value===list[0][0]&&list.length<12)list.push(row)};
   const days=new Map;
   for(const g of games){const [ev,phase,date,day,drop,map,tk,pts,pos,win,players]=g;best("team_k",tk,t.id,day,drop,map,date);best("team_p",pts,t.id,day,drop,map,date);
    if(map&&valid(tk)){const a=b.maps[map]??=[0,0];a[0]+=tk;a[1]++}
    const key=[date,day].join("|");if(!days.has(key))days.set(key,{day,date,team:[],players:new Map});const d=days.get(key);d.team.push(g);
    for(const [pid,pk,dm,a] of players){const meta=t.players[pid],id=meta?.href?.startsWith("/jogador/")?meta.href.split("/").pop():t.id+"--"+pid;if(countries&&region!=="all"&&(region==="br"?countries[id]!=="br":!countries[id]||countries[id]==="br"))continue;for(const [m,v] of [["k",pk],["d",dm],["a",a]])best("player_"+m,v,id,day,drop,map,date);const arr=d.players.get(id)||[];arr.push([pk,dm,a]);d.players.set(id,arr)}
   }
   for(const d of days.values()){if(d.team.length!==6||new Set(d.team.map(g=>g[4])).size!==6)continue;for(const [m,i] of [["k",6],["p",7]])if(d.team.every(g=>valid(g[i])))best("team_day_"+m,sum(d.team.map(g=>g[i])),t.id,d.day,null,null,d.date);for(const [id,rows] of d.players){if(rows.length!==6)continue;for(const [m,i] of [["k",0],["d",1],["a",2]])if(rows.every(r=>valid(r[i])))best("player_day_"+m,sum(rows.map(r=>r[i])),id,d.day,null,null,d.date)}}
  }
 }
 return out;
}
function mergePanorama(chunks){const out={};for(const chunk of chunks)for(const [scope,s] of Object.entries(chunk)){const b=out[scope]??={teams:[],records:{},maps:{}};b.teams.push(...s.teams);for(const [k,rows] of Object.entries(s.records)){const list=b.records[k]??=[];if(!list.length||rows[0][0]>list[0][0])b.records[k]=rows;else if(rows[0][0]===list[0][0])b.records[k]=[...list,...rows].slice(0,12)}for(const [k,a] of Object.entries(s.maps)){const r=b.maps[k]??=[0,0];r[0]+=a[0];r[1]+=a[1]}}return out}
const root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));const teams=read('team-rx-data/2026/index.json').teams.map(t=>read('team-rx-data/2026/'+t.id+'.json')),support=read('team-rx-data/2026/support.json'),countries=read('player-rx-data/2026/nationalities.json').countries;const regional={},teamRegional={},brTeams=new Set(teams.filter(t=>[...t.games,...t.aggregates].some(r=>['s1','s2','copa'].includes(r[0]))).map(t=>t.id));for(const region of ['br','foreign'])regional[region]=Object.fromEntries(Object.entries(panoramaRows(teams,support,countries,region)).map(([key,v])=>[key,Object.fromEntries(Object.entries(v.records).filter(([k])=>k.startsWith('player_')))]));for(const region of ['br','foreign'])teamRegional[region]=Object.fromEntries(Object.entries(panoramaRows(teams.filter(t=>brTeams.has(t.id)===(region==='br')),support)).map(([key,v])=>[key,{records:Object.fromEntries(Object.entries(v.records).filter(([k])=>k.startsWith('team_'))),maps:v.maps}]));fs.writeFileSync(new URL('player-rx-data/2026/panorama.json',root),JSON.stringify({schema:1,scopes:panoramaRows(teams,support),regional,teamRegional})+'\n');
