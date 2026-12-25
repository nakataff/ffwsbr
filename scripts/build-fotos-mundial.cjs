#!/usr/bin/env node
// Resumo leve das fotos do Mundial para os quadros de equipes de outras edições.
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
const out=path.join(root,'player-data/fotos-mundial.json'),source=JSON.parse(fs.readFileSync(path.join(root,'ffws-global-2026/players.json'),'utf8'));
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const photos={},repeated=new Set();
for(const p of source.players){
  if(p.type!=='player'||!p.photo||!fs.existsSync(path.join(root,p.photo)))continue;
  const key=norm(p.name);if(photos[key])repeated.add(key);
  photos[key]={country:p.country||'',team:p.team,photo:p.photo};
}
repeated.forEach(key=>delete photos[key]);
const text=JSON.stringify({updatedAt:source.updatedAt,photos})+'\n';
if(process.argv.includes('--check')){if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==text){console.error('player-data/fotos-mundial.json desatualizado');process.exit(1);}}
else fs.writeFileSync(out,text);
console.log(Object.keys(photos).length+' fotos');
