const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{build}=require('../js/laff-career-bridge.js');
const json=p=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',p),'utf8')),key=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
test('every LAFF-only profile opens by its nick without taking another player address',()=>{
 const routes=json('player-data/routes.json'),laff=build(json('dados laff/abates.json'),json('laff-2026-s2/data.json'),json('laff-2026-s2/player-identities.json'),routes,json('player-data/aliases.json'));
 const only=laff.entries.filter(e=>!e.existingId);assert(only.length>0);
 for(const e of only){const nick=key(e.p.name);assert.equal(laff.lookup(new URLSearchParams({id:nick})),e,nick);assert.equal(routes.routes[nick],undefined,nick);assert.equal(laff.lookup(new URLSearchParams({id:e.id})),e);}
});
