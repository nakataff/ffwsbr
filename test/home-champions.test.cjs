const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {champions,render,build}=require('../scripts/build-home-champions.cjs');
test('home champions come from the same results as the team pages',()=>{
 const html=fs.readFileSync('index.html','utf8');assert.equal(build(html),html,'Rode node scripts/build-home-champions.cjs');
 const config=JSON.parse(fs.readFileSync('data/campeonatos-2026.json','utf8')),winners=champions();
 for(const event of config.tournaments)assert(winners.has(event.id),event.id+' sem campeã');
 assert.equal(winners.get('laff2026s2'),'LOOPS');assert.equal(winners.get('ffcmbr2026s1'),'LOUD SNICKERS');assert.equal(winners.get('ffcmbr2026s2'),'LOS');
});
test('a tournament without a champion stays out and a new champion replaces the old one',()=>{
 const config={names:{},logos:{},tournaments:[{id:'a',label:'A',href:'/a'},{id:'b',label:'B'}]};
 const out=render(config,new Map([['b','NOVO <TIME>']]));
 assert(!out.includes('href="/a"'));assert(out.includes('NOVO &lt;TIME&gt;'));assert(out.includes('/escudo.webp'));
});
