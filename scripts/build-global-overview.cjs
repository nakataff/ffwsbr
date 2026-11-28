/* Offline summaries: no network, database or runtime aggregation. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {build:buildMvp}=require('./build-mvp-summary.cjs');
const BASE = path.join(__dirname, '..', 'ffws-global-2026');
const keys = ['classificatoria', 'segundaFase', 'lastChance', 'final'];
const num = v => Number(v) || 0;
const addKnown=(sum,value)=>sum===null||value===null||value===undefined?null:sum+num(value);
const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').toUpperCase();
function eventsFor(source, key) {
  const phase = source[key] || {};
  if (key !== 'final') return (phase.rounds || []).filter(Boolean);
  const daily = (phase.days || []).flatMap((day, i) => {
    const matches = day.matches || day.rounds || [];
    return matches.length ? matches.map(match => ({...match, day: num(match.day) || num(day.day) || i + 1})) : day.results ? [{...day, day:num(day.day) || i + 1}] : [];
  });
  return daily.length ? daily : (phase.rounds || []).filter(Boolean);
}
const results = event => event.results || event.rows || [];
function aggregate(events, penalties = []) {
  const teams = new Map();
  for (const event of events) for (const r of results(event)) {
    const team = r.team || r.equipe;
    if (!team) continue;
    const key = norm(team);
    if (!teams.has(key)) teams.set(key, {team, points:0, kills:0, booyahs:0, matches:0});
    const row = teams.get(key);
    row.kills += num(r.kills ?? r.abates);
    row.points += num(r.points ?? r.pontos ?? (num(r.placementPoints ?? r.pp) + num(r.kills ?? r.abates)));
    row.booyahs += num(r.booyahs ?? r.booyah ?? (num(r.position ?? r.posicao) === 1 ? 1 : 0));
    row.matches += num(r.matches) || 1;
    row.lastPlace = num(r.position ?? r.posicao) || 99;
    row.lastPoints = num(r.points ?? r.pontos);
  }
  for (const penalty of penalties) {
    const row = teams.get(norm(penalty.team));
    if (!row || !events.some(e => e.round === penalty.round && e.roundDrop === penalty.afterDrop)) continue;
    row.points += penalty.points;
    row.penaltyPoints = (row.penaltyPoints || 0) + penalty.points;
  }
  return [...teams.values()].sort((a,b) => b.points-a.points || b.booyahs-a.booyahs || b.kills-a.kills || a.lastPlace-b.lastPlace || b.lastPoints-a.lastPoints || a.team.localeCompare(b.team,'pt-BR')).map((r,i) => ({...r, position:i+1}));
}
function compactRows(rows) {
  return rows.filter(r => !r.placeholder && num(r.matches) > 0).map((r,i) => ({team:r.team, position:num(r.position)||i+1, points:num(r.points), kills:num(r.kills), booyahs:num(r.booyahs), matches:num(r.matches)}));
}
function conclusionFor(stages, teams, roster, entries) {
  const final=stages.final;
  if(!final?.finished||!final.championTeamId)return null;
  const champion=teams.find(t=>t.id===final.championTeamId),mvp=roster.find(p=>p.id===final.mvp?.playerId);
  if(!champion||final.rows?.[0]?.team!==champion.name||!mvp||mvp.team!==champion.name)throw Error('Campeão ou MVP incompatível com o cadastro');
  const totals=id=>{
    const rows=entries.filter(e=>e.stage==='final'&&e.playerId===id);
    return rows.length?{kills:rows.reduce((s,e)=>s+num(e.kills),0),damage:rows.reduce((s,e)=>addKnown(s,e.damage),0),assists:rows.reduce((s,e)=>addKnown(s,e.assists),0),matches:rows.length}:null;
  };
  const person=p=>({id:p.id,name:p.name,role:p.role,photo:p.photoLarge||p.photo,stats:totals(p.id)});
  const stats=totals(mvp.id);if(!stats)throw Error('MVP sem participação na final');
  const row=final.rows[0];
  return {date:final.date,champion:{id:champion.id,name:champion.name,logo:champion.logo,points:row.points,kills:row.kills,booyahs:row.booyahs,matches:row.matches,winningDrop:eventsFor(stages,'final').length},mvp:{...person(mvp),label:final.mvp.label},lineup:roster.filter(p=>p.team===champion.name&&totals(p.id)).map(person)};
}
function homeSummary(tables, teams, roster, entries, stages, calendar, conclusion) {
  const latest = keys.flatMap(stage => tables[stage].days.filter(day => day.rows.length).map(day => ({stage, ...day})))
    .sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!latest) return null;
  const {stage, date} = latest;
  const finalists=(stages.final?.qualifiedTeams||[]).map(({id,source})=>({...teams.find(t=>t.id===id),source}));
  const table = stage === 'segundaFase' ? latest.rows : tables[stage].rows;
  const teamsByName = new Map(teams.map(t => [norm(t.name), t]));
  const people = new Map(roster.map(p => [p.id, p]));
  const totals = new Map();
  const metrics = ['kills', 'damage', 'assists'];
  for (const e of entries) {
    const p = people.get(e.playerId);
    if (!p || !keys.includes(e.stage) || e.matches === 0) continue;
    if (!totals.has(p.id)) {
      totals.set(p.id, {id:p.id, name:p.name, team:p.team, photo:p.photo ? '/' + p.photo.replace(/^\//, '') : '',
        kills:0, damage:0, assists:0, matches:0, coverage:{kills:0, damage:0, assists:0}});
    }
    const row = totals.get(p.id);
    const matches = num(e.matches) || 1;
    row.matches += matches;
    for (const metric of metrics) {
      if (e[metric] == null || e[metric] === '') continue;
      row[metric] += num(e[metric]);
      row.coverage[metric] += matches;
    }
  }
  const ranking = metric => [...totals.values()].filter(row => row.coverage[metric] > 0)
    .sort((a, b) => b[metric] - a[metric] || b.kills - a.kills || b.damage - a.damage || b.assists - a.assists || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, 6);
  const pendingSessions=calendar.filter(round=>{
    if(stages[round.stage]?.finished)return false;
    const drops=stages[round.stage]?.rounds?.filter(drop=>drop.round===round.round&&drop.date===round.date)||[];
    return !round.matches||drops.length<round.matches;
  }).map(round=>({stage:round.stage,date:round.date,startAt:round.date+'T'+round.time24+':00-03:00'}));
  return {updatedAt:date, source:'Resultados oficiais do Mundial', stage, date, day:latest.day, partial:false,pendingSessions,finalists,...(conclusion?{conclusion}:{}),
    teams:table.slice(0, 6).map(({team, points, kills, booyahs, matches}) => {
      const {id, name, logo} = teamsByName.get(norm(team));
      return {id, name, logo, points, kills, booyahs, matches};
    }), rankings:Object.fromEntries(metrics.map(metric => [metric, ranking(metric)])), days:[]};
}
// Home and selections need totals per player/day, not one record for each drop.
function selectionSummary(roster, entries, metadata, schedule, fallback, stages) {
  const teamsByAlias = new Map(metadata.flatMap(t => [t.id,t.name,t.abbreviation].map(k => [norm(k),t])));
  const peopleById = new Map(roster.map(p => [p.id,p]));
  const dates = new Map(schedule.map(r => [r.stage+':'+r.day,r.date]));
  const buckets = new Map(), played = new Set();
  for (const e of entries) {
    const p = peopleById.get(e.playerId), t = teamsByAlias.get(norm(e.team));
    const date = e.date || dates.get(e.stage+':'+e.day);
    if (!p || !t || teamsByAlias.get(norm(p.team)) !== t || !date || !keys.includes(e.stage) || e.matches === 0) continue;
    const key = e.stage+':'+date;
    if (!buckets.has(key)) buckets.set(key,{stage:e.stage,date,rows:new Map()});
    const rows = buckets.get(key).rows;
    if (!rows.has(p.id)) rows.set(p.id,[p.id,0,0,0,0]);
    const row = rows.get(p.id);
    for (const [i,field] of ['kills','damage','assists'].entries()) row[i+1]=addKnown(row[i+1],e[field]);
    row[4]+=num(e.matches)||1;
    played.add(p.id);
  }
  return {version:1,finished:Object.fromEntries(keys.map(k=>[k,{finished:stages[k]?.finished===true}])),
    teams:metadata.map(({id,name,logo})=>({id,name,logo})),
    players:roster.filter(p=>played.has(p.id)).map(({id,name,team,role,photo,photoLarge})=>({id,name,team,role,photo,photoLarge})),
    days:[...buckets.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(({stage,date,rows})=>({stage,date,players:[...rows.values()]})),
    fallback:fallback?.teams?.length?{date:fallback.date,stage:fallback.stage,teams:fallback.teams}:null
  };
}
function build({stages, dates, teams, groups, players, standingsDay1, includeMvp=false}) {
  const groupById = new Map(Object.entries(groups.groups).flatMap(([g,ids]) => ids.map(id => [id,g])));
  if (teams.teams.length !== 24 || groupById.size !== 24 || Object.values(groups.groups).some(ids => ids.length !== 6)) throw Error('Grupos incompletos ou duplicados');
  if (teams.teams.some(t => !groupById.has(t.id))) throw Error('Equipe sem grupo');
  const metadata = teams.teams.map(t => ({id:t.id,name:t.name,abbreviation:t.abbreviation,logo:t.logo,group:groupById.get(t.id)}));
  const format = Object.fromEntries(keys.map(key => {
    const f=stages.format[key];
    return [key,Object.fromEntries(['label','dateLabel','description','timeLabel','rules','pools','matchdays'].filter(k=>f[k]!==undefined).map(k=>[k,f[k]]))];
  }));
  const tables = {}, teamDays=[];
  const idByName=new Map(metadata.map(t=>[norm(t.name),t.id]));
  for (const key of keys) {
    const phase = stages[key] || {}, events = eventsFor(stages,key);
    const schedule = dates.rounds.filter(r=>r.stage===key);
    const days = [...new Set(schedule.map(r=>num(r.day)))].filter(Boolean);
    const byDay = Object.fromEntries(days.map(day => {
      const entries = events.filter(e=>num(e.day || e.round)===day);
      const fallback = (phase.rows||[]).filter(r=>num(r.day || phase.day)===day);
      const rows=key==='final'&&phase.finished&&fallback.length?fallback:entries.some(e=>results(e).length)?aggregate(entries,phase.penalties):fallback;
      const date=schedule.find(r=>num(r.day)===day)?.date;
      if(date&&rows.length)teamDays.push({stage:key,date,teams:rows.map(r=>[idByName.get(norm(r.team)),r.points,r.kills,r.booyahs,r.matches,r.lastPlace||99]).filter(r=>r[0])});
      return [day,compactRows(rows)];
    }));
    // Phase 2 resets every day; never sum its four independent standings.
    const rows = key==='segundaFase' ? [] : compactRows(phase.rows?.length ? phase.rows : aggregate(events,phase.penalties));
    tables[key] = {finished:!!phase.finished,rows,...(key==='final'?{participants:phase.qualifiedTeams||[]}:{}),days:days.map(day=>({day,date:schedule.find(r=>num(r.day)===day)?.date,rows:byDay[day]})),...((phase.penalties||[]).length?{penalties:phase.penalties}:{})};
  }
  const roster=(players.players||[]).filter(p=>!p.left && norm(p.rosterStatus)!=='SAIU');
  const sameTeam=(value,t)=>[t.name,t.abbreviation,t.id,t.wikiName].some(alias=>norm(alias)===norm(value));
  // Normalize a registered nickname only within the player's own team.
  const entries=(players.entries||[]).map(e=>{
    const t=teams.teams.find(t=>sameTeam(e.team,t));
    if(!t)return e;
    const candidates=roster.filter(p=>sameTeam(p.team,t)&&(e.playerId?p.id===e.playerId:[p.name,...(p.aliases||[])].some(alias=>norm(alias)===norm(e.name||e.player))));
    return candidates.length===1?{...e,name:candidates[0].name,team:t.name}:e;
  });
  const top10 = {};
  for (const key of ['geral',...keys]) {
    const ranks = new Map();
    for (const e of entries) {
      if (key!=='geral' && e.stage!==key) continue;
      if (!keys.includes(e.stage) || !(e.name||e.player) || !e.team) continue;
      const id=norm(e.name||e.player)+'__'+norm(e.team);
      if (!ranks.has(id)) ranks.set(id,{name:e.name||e.player,team:e.team,kills:0,damage:0,assists:0,matches:0});
      const r=ranks.get(id);
      for (const field of ['kills','damage','assists']) r[field]=addKnown(r[field],e[field]);
      r.matches+=num(e.matches)||1;
    }
    top10[key]=[...ranks.values()].sort((a,b)=>b.kills-a.kills||b.damage-a.damage||b.assists-a.assists).slice(0,10);
  }
  const squads=metadata.map(t=>({id:t.id,players:roster.filter(p=>norm(p.team)===norm(t.name)||norm(p.team)===norm(t.abbreviation)).sort((a,b)=>Number(!!b.starter)-Number(!!a.starter)||num(a.order)-num(b.order)).map(p=>({id:p.id||'',name:p.name,role:p.roleShort||p.role||'',country:p.country||p.flag||'',captain:!!p.captain,starter:!!p.starter}))}));
  const updatedAt=[stages.updatedAt,dates.updatedAt,teams.updatedAt,groups.updatedAt,players.updatedAt].filter(Boolean).sort().at(-1);
  // One small public snapshot: never fetch the complete players database on this page.
  const sumEntries=entries=>entries.length ? entries.reduce((r,e)=>({kills:r.kills+num(e.kills),damage:addKnown(r.damage,e.damage),assists:r.assists+num(e.assists),matches:r.matches+(num(e.matches)||1)}),{kills:0,damage:0,assists:0,matches:0}) : null;
  const teamProfiles=teams.teams.map(t=>{
    const members=roster.filter(p=>sameTeam(p.team,t));
    const statsByStage=Object.fromEntries(keys.map(key=>{
      const events=eventsFor(stages,key).map(e=>({...e,results:results(e).filter(r=>sameTeam(r.team||r.equipe,t))})).filter(e=>e.results.length);
      const rows=aggregate(events,stages[key]?.penalties),fallback=compactRows(stages[key]?.rows||[]).find(r=>sameTeam(r.team,t));
      // Phase 2 totals are descriptive statistics only, never a cumulative standing.
      return [key,rows.length?Object.fromEntries(['points','kills','booyahs','matches'].map(k=>[k,rows[0][k]])):fallback?Object.fromEntries(['points','kills','booyahs','matches'].map(k=>[k,fallback[k]])):null];
    }));
    const finalPosition=stages.final?.rows?.find(row=>sameTeam(row.team,t))?.position;
    const elimination=['lastChance','classificatoria'].map(stage=>({stage,row:stages[stage]?.rows?.find(row=>sameTeam(row.team,t))})).find(({stage,row})=>row&&(stage==='lastChance'?row.position>4:row.position>20));
    const result=stages.finished&&finalPosition?{stage:'final',position:finalPosition,champion:stages.final.championTeamId===t.id,label:stages.final.championTeamId===t.id?'Campeão mundial':finalPosition===2?'Vice-campeão mundial':finalPosition+'º na Grande Final'}:stages.finished&&elimination?{stage:elimination.stage,position:elimination.row.position,champion:false,label:'Eliminado na '+(elimination.stage==='lastChance'?'repescagem':'Fase 1')}:null;
    return {...metadata.find(m=>m.id===t.id),region:t.region,qualification:t.qualification,statsByStage,...(result?{result}:{}),
      players:members.map(p=>({id:p.id||'',name:p.name,type:p.type==='staff'||/coach|analista|manager|treinador/i.test(p.role||'')?'staff':'player',role:p.role||p.roleShort||'',country:p.country||p.flag||'',...(p.photo?{photo:p.photo}:{}),
        statsByStage:Object.fromEntries(['geral',...keys].map(key=>[key,sumEntries(entries.filter(e=>sameTeam(e.team,t)&&norm(e.name||e.player)===norm(p.name)&&(key==='geral'?keys.includes(e.stage):e.stage===key)))]))})),
      fixtures:dates.rounds.filter(r=>r.stage==='classificatoria'&&r.groups?.includes(groupById.get(t.id))).map(r=>({date:r.date,time:r.time24,label:r.label,groups:r.groups}))};
  });
  const conclusion=conclusionFor(stages,metadata,roster,entries);
  const home=homeSummary(tables,metadata,roster,entries,stages,dates.rounds,conclusion);
  return {
    ...(home?{'home-resumo.json':home}:{}),
    'equipes-resumo.json':{updatedAt,teams:teamProfiles,...(conclusion?{conclusion}:{})},
    'inicio-resumo.json':{tournament:stages.tournament,updatedAt,finished:!!stages.finished,...(conclusion?{conclusion}:{}),format,teams:metadata,tables,rounds:dates.rounds.map(r=>({key:r.key,stage:r.stage,day:r.day,label:r.label,date:r.date,time24:r.time24,groups:r.groups,matches:r.matches,seededTeams:r.seededTeams}))},
    'inicio-mvp-top10.json':{updatedAt,top10},
    'inicio-elencos.json':{updatedAt,teams:squads},
    'selecoes-resumo.json':{...selectionSummary(roster,entries,metadata,dates.rounds,standingsDay1,stages),teamDays},
    ...(includeMvp?{'mvp-resumo.json':{...(conclusion?{finalMvp:conclusion.mvp,finished:true}:{}),...buildMvp({edition:'global',stages:keys,teams:metadata,roster,entries,periods:dates.rounds.map(({stage,day,round,session,groups,date})=>({stage,day,round,session,groups,date}))})}}:{})
  };
}
if (require.main === module) {
  const read=name=>JSON.parse(fs.readFileSync(path.join(BASE,name+'.json'),'utf8'));
  const output=build({...Object.fromEntries(['stages','dates','teams','groups','players'].map(name=>[name,read(name)])),standingsDay1:read('standings-day1'),includeMvp:true});
  for (const [name,data] of Object.entries(output)) {
    const text=JSON.stringify(data)+'\n',file=path.join(BASE,name);
    if (process.argv.includes('--check')) {if (!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text) throw Error('Regere '+name);}
    else fs.writeFileSync(file,text);
    console.log(name+': '+Buffer.byteLength(text)+' bytes');
  }
}
module.exports={build,aggregate};
