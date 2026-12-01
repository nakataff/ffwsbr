'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {mergeSources} = require('./build-s2-overview.cjs');
const root = path.resolve(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const base = file => read(path.join(root, 'ffws-br-2026-s2', file));
const values = obj => Object.values(obj || {}).filter(Boolean);
async function build(live) {
  const roster = await mergeSources(base('players.json'),live,base('player-name-map.json'));
  const teams = base('teams.json').teams.map(t => t.name);
  const people = [], ids = new Map(), games = new Map();
  function game(stage, day, drop, map, results) {
    const key = [stage,day,drop].join('/');
    if (games.has(key)) throw Error('Queda duplicada '+key);
    games.set(key,{stage,day,drop,map,teams:results.map(t=>[teams.indexOf(t.team),t.position,t.kills,t.points]),players:[]});
  }
  for(const r of base('stages.json').classificatoria.rounds) game('classificatoria',r.round,r.drop,r.map,r.results);
  for(const stage of ['segundaFase','final']) {
    for(const day of values(live[stage].drops)) for(const d of values(day)) game(stage,d.day,d.drop,d.map,values(d.teams));
  }
  for(const p of roster.entries) {
    const team=teams.indexOf(p.team), key=team+'/'+p.name;
    if(team<0) throw Error('Equipe desconhecida '+p.team);
    if(!ids.has(key)){ids.set(key,people.length);people.push([p.name,team]);}
    const g=games.get([p.stage,p.day,p.drop].join('/'));
    g.players.push([ids.get(key),p.kills,p.damage,p.assists]);
  }
  const coverage={classificatoria:84,segundaFase:36,final:13};
  for(const [stage,n] of Object.entries(coverage)) if([...games.values()].filter(g=>g.stage===stage).length!==n) throw Error('Cobertura incompleta: '+stage);
  for(const g of games.values()) {
    if(g.teams.length!==12||new Set(g.players.map(p=>p[0])).size!==48||g.players.length!==48) throw Error('Escalação incompleta: '+JSON.stringify([g.stage,g.day,g.drop]));
    for(const [team,,kills] of g.teams){
      const lineup=g.players.filter(p=>people[p[0]][1]===team);
      if(lineup.length!==4||lineup.reduce((n,p)=>n+p[1],0)!==kills) throw Error('Divergência de abates: '+[g.stage,g.day,g.drop,teams[team]]);
    }
  }
  const output={teams,people,bonus:live.segundaFase.bonus,games:[...games.values()]};
  fs.writeFileSync(path.join(root,'ffws-br-s2/stats/raio-x/dados.json'),JSON.stringify(output)+'\n');
}
build(read(process.argv[2])).catch(e=>{console.error(e);process.exitCode=1;});
