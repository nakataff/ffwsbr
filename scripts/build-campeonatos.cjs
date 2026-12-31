#!/usr/bin/env node
'use strict';
/* Gera js/campeonatos-dados.js: edições, datas e pódio usados no topo único das
   páginas de campeonato. Tudo sai dos arquivos de resultado de cada torneio.
   Uso: node scripts/build-campeonatos.cjs [--check] */
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),out=path.join(root,'js/campeonatos-dados.js');
const json=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');

const archive=json('novos-torneios/index.json');
const map=json('team-data/logo-map.json'),logos=new Map(),aliases=new Map(Object.entries(map.aliases).map(([k,v])=>[norm(k),norm(v)]));
const addLogo=(name,logo)=>{const key=norm(name);if(key&&logo&&!/escudo\.webp|silhueta/.test(logo)&&!logos.has(key))logos.set(key,logo);};
for(const [name,logo] of Object.entries(map.logos))addLogo(name,logo);
for(const file of ['ffws-global-2026/teams.json','ewc 2026/home-final.json'])for(const t of json(file).teams)addLogo(t.name||t.team,t.logo);
const historical=json('team-data/historical-teams.json');
for(const t of Array.isArray(historical)?historical:Object.values(historical.teams||{}))addLogo(t.name,t.logo);
const visual={KEYDSTARS:'VIVOKEYD',FLUXO:'FLUXOW7M'};
const logoFor=name=>{const key=norm(name);return logos.get(key)||logos.get(aliases.get(key))||logos.get(visual[key])||'';};
const team=name=>{const logo=logoFor(name);return logo?{name,logo}:{name};};
const top3=names=>names.filter(Boolean).slice(0,3).map(team);

const laff1=json('dados laff/final.json'),laff2=json('laff-2026-s2/data.json');
const laff2Names=new Map(laff2.teams.map(t=>[t.id,t.name]));
const wb1=json('ffws-br-2026-s1/home-results.json'),wb1Days=json('ffws-br-2026-s1/dates.json');
const wb2=json('ffws-br-2026-s2/inicio-resumo.json');
const world=json('ffws-global-2026/stages.json');
const ewc=json('ewc 2026/home-final.json'),ewcDates=json('ewc 2026/datas.json'),ewcTeams=json('ewc 2026/times.json');
const wb1Dates=Object.values(wb1Days).filter(Array.isArray).flat().map(d=>d.date).filter(d=>/^\d{4}-/.test(d)).sort();
const ordered=rows=>[...rows].sort((a,b)=>(a.position||a.rank)-(b.position||b.rank));

const editions={
  'laff-2026-s2':{start:laff2.days.map(d=>d.date).sort()[0],end:laff2.stages.final.date,teams:laff2.teams.length,
    podium:top3(ordered(laff2.stages.final.teams).map(t=>laff2Names.get(t.teamId)))},
  'laff-2026-s1':{start:'2026-06-12',end:'2026-06-28',teams:24,podium:top3(ordered(laff1).map(t=>t.team))},
  'wb-2026-s2':{start:wb2.dateStart,end:wb2.dateEnd,teams:wb2.teams.length,podium:top3(ordered(wb2.stages.final.rows).map(t=>t.team)),
    note:{label:'Vagas no Mundial',teams:wb2.worldQualifiedTeams.map(team)}},
  'wb-2026-s1':{start:wb1Dates[0],end:wb1Dates.at(-1),teams:16,podium:top3(ordered(wb1.teams).map(t=>t.team))},
  'ffws-2026':{start:world.event.startDate,end:world.event.endDate,teams:world.event.teamCount,place:'Bangkok, Tailândia',podium:top3(ordered(world.final.rows).map(t=>t.team))},
  'ewc-2026':{start:ewcDates.startDate,end:ewcDates.endDate,teams:ewcTeams.teams.length,place:ewcDates.location,podium:top3(ordered(ewc.teams).map(t=>t.team))}
};
/* Abas de cada torneio de arquivo, sempre na ordem da WB 2026 S1. Só entra o que a edição tem;
   js/torneio.js desenha cada uma e o topo do campeonato mostra esta mesma lista. */
function tabsOf(id,data){
  const list=(data.standings||[]).filter(t=>t.rows?.length),main=list.filter(t=>t.type!=='pointRush'),paid=(data.prizePool?.rows||[]).length>0,awards=data.awards?.rows||data.awards||[];
  const ranking=data.playerRanking?.rows?.length||data.individualRanking?.rows?.length||fs.existsSync(path.join(root,'novos-torneios/abates/'+id+'.json'));
  return [
    main.length&&[data.standingsLabel||(main[0].stageId==='playins'?'Play-ins':'Classificatória'),'classificacao'],
    data.clashSquad&&['Contra Squad','contra-squad'],
    list.length>main.length&&['Point Rush','point-rush'],
    data.final?.rows?.length&&[data.qualifier?'Resultado':'Final','final'],
    ranking&&['Ranking MVP','mvp'],
    data.teams?.items?.length&&['Equipes','equipes'],
    [...(data.standings||[]),data.final].some(t=>t?.maps?.some(m=>/^\d{4}-/.test(m[2]||'')))&&['Datas','datas'],
    (paid||awards.length)&&['Premiação','premiacao'],
    data.format&&['Formato','formato']
  ].filter(Boolean);
}
for(const entry of [...archive.entries,...archive.copaEntries,...(archive.serieBEntries||[])]){
  if(!/^(wb|lbff|ffws|copa-ff|showmatch)-/.test(entry.id))continue;
  const data=json('novos-torneios/'+entry.id+'.json'),table=data.final||data.standings?.[0];
  const column=table?.cols?.indexOf('team')??-1;
  let names=column>=0?table.rows.slice(0,3).map(r=>r[column]):[];
  if(!names.length){const event=archive.year2026.events.find(e=>e.detailId===entry.id);names=event?[event.winner,event.runnerUp,event.third]:[entry.champion];}
  editions[entry.id]={start:data.startDate||data.date||'',end:data.endDate||data.date||'',year:Number(data.year),teams:entry.teamCount,
    ...(data.location?{place:data.location.split(' · ')[0]}:{}),podium:top3(names),...(data.qualifier?{qualifier:true,note:{label:'Subiram',teams:data.final.rows.slice(0,4).map(r=>team(r[column]))}}:{}),tabs:tabsOf(entry.id,data)};
}
for(const [id,e] of Object.entries(editions)){
  if(!e.podium.length||e.podium.some(t=>!t.name))throw Error('Pódio ausente em '+id);
  for(const key of Object.keys(e))if(e[key]===''||e[key]===undefined)delete e[key];
}
const text='/* Gerado por scripts/build-campeonatos.cjs. Não editar à mão. */\nwindow.CFF_CAMPEONATOS_DADOS='+JSON.stringify(editions,null,1)+';\n';
if(process.argv.includes('--check')){
  if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==text){console.error('js/campeonatos-dados.js está desatualizado. Rode node scripts/build-campeonatos.cjs');process.exit(1);}
  console.log('Campeonatos em dia:',Object.keys(editions).length);
}else{fs.writeFileSync(out,text);console.log('Campeonatos gravados:',Object.keys(editions).length);}
