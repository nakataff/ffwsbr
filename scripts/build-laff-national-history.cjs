// Reconcile basic LAFF profiles with the national Hall of Fame archive.
const fs=require('node:fs');
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
function build(basic,base,aliases,routes,teams){
 const players={};
 for(const p of Object.values(basic)){
  if(routes[p.id]!=='l')continue;
  const key=norm(p.name),names=Object.keys(base).filter(n=>norm(n)===key);
  const owners=aliases.filter(a=>[a.name,...(a.aliases||[])].some(n=>norm(n)===key));
  // No fuzzy nickname matches: an ambiguous identity requires manual confirmation.
  if(names.length!==1||owners.length!==1||owners[0].id!==p.id)continue;
  const rows=Object.entries(base[names[0]]||{}).filter(([ed,r])=>/^(?:LBFF\s+\d+|WB\s+20\d{2}(?:\s+[FS]\d+)?)$/i.test(ed)&&Number.isFinite(r?.k)&&Number.isFinite(r?.q)&&r.k>=0&&r.q>0).map(([edition,r])=>({edition,kills:r.k,matches:r.q,team:teams[p.id]?.[edition]||r.team||r.equipe||'',damage:null,assists:null}));
  if(rows.length)players[p.id]=rows;
 }
 return {schema:1,players};
}
module.exports={build};
if(require.main===module){
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const out=build(read('player-data/basic/laff-2026-s1.json').players,read('lbffData.json'),read('player-data/aliases.json').players,read('player-data/routes.json').routes,read('player-data/edition-teams.json').players);
 fs.writeFileSync('player-data/laff-national-history.json',JSON.stringify(out)+'\n');
}
