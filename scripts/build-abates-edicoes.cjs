#!/usr/bin/env node
// Une lbffData.json aos elencos de cada WB/LBFF: ranking de abates com equipe e nick da edição.
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..'),dir=path.join(root,'novos-torneios/abates');
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const EDITIONS={'lbff-1':['LBFF 1'],'lbff-3':['LBFF 3'],'lbff-4':['LBFF 4'],'lbff-5':['LBFF 5'],'lbff-6':['LBFF 6'],'lbff-7':['LBFF 7'],'lbff-8':['LBFF 8'],'lbff-9':['LBFF 9'],'wb-2024':['WB 2024 F1','WB 2024 F2'],'wb-2025-s1':['WB 2025 S1'],'wb-2025-s2':['WB 2025 S2']};
const data=read('lbffData.json'),teamsOf=read('player-data/edition-teams.json').players;
// Nicks da mesma pessoa, só a partir dos cadastros do site.
const people=[...read('player-data/aliases.json').players.map(p=>[p.id,p.name,...(p.aliases||[])]),...Object.values(read('player-data/historical.json').players).map(p=>[p.id,p.name,...(p.aliases||[])])].map(names=>new Set(names.map(norm).filter(Boolean)));
// Grafias diferentes do mesmo nick; só valem quando a equipe da edição também confere.
const SPELLING={natividade:'nativa',lipaulo:'lip4ulo',vitin:'vittin',gus:'gusz',ratiin:'ratin',vinhal:'vinhaal'};
const teamKey=v=>norm(v).replace(/^losgrandes$/,'los').replace(/^minersgg$/,'miners').replace(/(esports?|gaming|snickers|team|netshoes|e)$/g,'').replace(/^(team|vivo|netshoes)/,'');
const aliasesOf=name=>{const out=new Set([norm(name)]);people.forEach(set=>{if(set.has(norm(name)))set.forEach(n=>out.add(n));});return out;};
const loose=v=>norm(v).replace(/0/g,'o').replace(/\d+/g,'');
let failed=false;
for(const [id,keys] of Object.entries(EDITIONS)){
  const edition=read(`novos-torneios/${id}.json`),roster=edition.teams.items.flatMap(t=>t.p.map(p=>({nick:p.n,team:t.n})));
  const stats=Object.entries(data).map(([name,e])=>{const parts=keys.map(k=>e[k]).filter(Boolean);return parts.length&&{name,kills:parts.reduce((n,p)=>n+(+p.k||0),0),matches:parts.reduce((n,p)=>n+(+p.q||0),0),aliases:aliasesOf(name),teams:new Set([...aliasesOf(name)].flatMap(a=>keys.map(k=>teamsOf[a]?.[k])).filter(Boolean))};}).filter(Boolean);
  const onTeam=(s,r)=>[...s.teams].some(t=>teamKey(t)===teamKey(r.team));
  const free=new Set(roster);
  const claim=test=>stats.filter(s=>!s.row).forEach(s=>{const hits=[...free].filter(r=>test(s,r));if(hits.length===1){s.row=hits[0];free.delete(hits[0]);}});
  claim((s,r)=>norm(r.nick)===norm(s.name));
  claim((s,r)=>s.aliases.has(norm(r.nick)));
  // Mesma equipe registrada na edição e mesmo nick sem números ou letras de enfeite.
  claim((s,r)=>onTeam(s,r)&&(loose(r.nick)===loose(s.name)||(Math.min(loose(r.nick).length,loose(s.name).length)>=3&&(loose(r.nick).includes(loose(s.name))||loose(s.name).includes(loose(r.nick))))));
  claim((s,r)=>onTeam(s,r)&&SPELLING[norm(s.name)]===norm(r.nick));
  const rows=stats.sort((a,b)=>b.kills-a.kills||a.matches-b.matches||a.name.localeCompare(b.name,'pt-BR')).map((s,i)=>[i+1,s.row?.nick||s.name.split('|')[0],s.name.split('|')[0],s.row?.team||[...s.teams][0]||'',s.kills,s.matches,s.matches?+(s.kills/s.matches).toFixed(2):null]);
  const text=JSON.stringify({type:'playerRanking',title:'Ranking de abates • '+edition.name,cols:['pos','player','link','team','kills','matches','avgKills'],rows,...(keys.length>1?{stages:keys.map((k,i)=>'Fase '+(i+1)),split:stats.map(s=>keys.map(k=>{const e=data[s.name][k];return e?[+e.k||0,+e.q||0]:null;}))}:{})})+'\n',file=path.join(dir,id+'.json');
  if(process.argv.includes('--check')){if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text){console.error(id+' desatualizado');failed=true;}}
  else fs.writeFileSync(file,text);
  if(process.argv.includes('--verbose'))console.log(id,rows.length,'| sem equipe:',stats.filter(s=>!s.row).map(s=>s.name+' '+s.kills+'/'+s.matches).join(', '),'| elenco sem número:',[...free].map(r=>r.nick+'@'+r.team).join(', '));
}
if(failed)process.exit(1);
