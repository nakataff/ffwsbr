// Compact public index of recorded player team history, not current affiliation hints.
const fs=require('node:fs');
const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
function build(pass,basic){
 const owners=new Map(),players={};
 for(const p of Object.values(pass)){
  const names=[p.id,p.name,...(p.aliases||[])].map(key).filter(Boolean);
  for(const n of names){if(!owners.has(n))owners.set(n,new Set());owners.get(n).add(p.id);}
  const teams=[...(p.history||[]).filter(t=>/^jogador$|^player$/i.test(t.cargo||t.role||'')).map(t=>t.team),...(basic[p.id]?.competitions||[]).filter(c=>Number(c.matches)>0).map(c=>c.team)].filter(Boolean);
  const unique=[...new Map(teams.map(t=>[key(t),t])).values()];if(unique.length)players[p.id]=unique;
 }
 return {players,aliases:Object.fromEntries([...owners].filter(([n,ids])=>ids.size===1&&players[[...ids][0]]).map(([n,ids])=>[n,[...ids][0]]))};
}
module.exports={build};
if(require.main===module){const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));fs.writeFileSync('player-data/card-team-history.json',JSON.stringify(build(read('player-data/passagens.json').players,read('player-data/basic/laff-2026-s1.json').players))+'\n');}
