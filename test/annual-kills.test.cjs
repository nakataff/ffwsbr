'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {build,FILES,OUT}=require('../scripts/build-annual-kills.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),inputs=()=>FILES.map(read);
test('published kills ranking matches the sources and every total is the sum of its events',()=>{
 const data=build(inputs());assert.deepEqual(data,read(OUT));
 for(const r of data.rows){assert.equal(r.kills,r.results.reduce((n,x)=>n+x.kills,0));assert.equal(r.matches,r.results.reduce((n,x)=>n+x.matches,0));assert.equal(new Set(r.results.map(x=>x.event)).size,r.results.length);}
 assert(data.rows.every((r,i,a)=>!i||a[i-1].kills>=r.kills));
 assert.deepEqual(data.rows.slice(0,3).map(r=>[r.name,r.kills,r.matches]),[['Yago',937,348],['MT7',906,333],['Rigby245',876,346]]);
});
test('international players stay out and a duplicated identity stops the build',()=>{
 const data=build(inputs());assert(!data.rows.some(r=>['LYON','TEAM FALCONS','ALL GAMERS GLOBAL'].includes(r.team)));
 const broken=inputs();const copa=broken[2].events.find(e=>e.family==='copa');copa.rows.push(copa.rows[0]);assert.throws(()=>build(broken),/duplicado/);
});
