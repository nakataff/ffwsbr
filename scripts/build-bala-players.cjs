#!/usr/bin/env node
'use strict';
// Lista fechada de atletas das categorias "qualquer jogador" do Bala de Ouro. Use --check para conferir.
// Regenere antes de abrir a votação: tirar um atleta depois apagaria da apuração os votos dele.
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),OUT='cloudflare/instagram-community/bala-players.js';
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),'utf8'));
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function build(){
  const known=new Map();
  for(const p of read('player-rx-data/2026/index.json').players){const key=norm(p.name);known.set(key,[...(known.get(key)||[]),p.id]);}
  const seen=new Set();
  return read('ranking-data/abates-brasil-2026.json').rows.map(r=>{
    // Só liga ao Raio-X quando o nome aponta para um único atleta.
    const match=known.get(norm(r.name))||[],rx=match.length===1?match[0]:'',id=rx||norm(r.name);
    if(!id||seen.has(id))throw Error('Atleta sem id único: '+r.name);seen.add(id);
    const portrait='player-photos/s2/'+norm(r.name)+'.webp',image=fs.existsSync(path.join(ROOT,portrait))?portrait:r.photo;
    return {id,name:r.name,team:r.team,image:encodeURI(image||''),rx:rx?'jogador:'+rx:''};
  });
}
module.exports={build,OUT};
if(require.main===module){
  const content='// Gerado por scripts/build-bala-players.cjs. Ordem: abates no ano.\nexport const BALA_PLAYERS=[\n'+build().map(p=>' '+JSON.stringify(p)).join(',\n')+'\n];\n',dest=path.join(ROOT,OUT);
  if(process.argv.includes('--check')){if(!fs.existsSync(dest)||fs.readFileSync(dest,'utf8')!==content){console.error('Lista do Bala de Ouro desatualizada. Rode node scripts/build-bala-players.cjs');process.exit(1);}}
  else fs.writeFileSync(dest,content);
}
