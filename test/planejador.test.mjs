import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../js/planejador-core.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../data/planejador-elencos.json',import.meta.url),'utf8')),people=new Map(data.people.map(p=>[p.i,p]));
const plan=()=>{const p=C.newPlan('Teste');for(const n of data.start)if(data.rosters[n].length){const t=C.newTeam(n);t.people=C.fromRoster(p,data.rosters[n],people);p.teams.push(t);}return p;};
const team=(p,n)=>p.teams.find(t=>t.name===n);

test('números batem com as fontes do site',()=>{
 const bops=people.get('bops'),f={...C.DEFAULT_FILTER,years:[],comps:['wb2026s2']};
 assert.deepEqual(C.statRow(people.get('yago'),data.comps,f).slice(0,2),[359,121]);
 assert.deepEqual(C.statRow(bops,data.comps,{...f,comps:['lbff9']}).slice(0,2),[347,200]);
 // Ano sem dano informado não derruba a média: só contam as quedas com dano.
 const all=C.statRow(bops,data.comps,{...f,comps:['wb2026s2','lbff9']});
 assert.equal(C.METRICS.dq.value(all),157618/121);assert.equal(C.METRICS.d.value(C.statRow(bops,data.comps,{...f,comps:['lbff9']})),null);
 assert.equal(C.format('dq',null),'–');
});
test('filtro só final usa apenas as finais registradas',()=>{
 const r=C.statRow(people.get('bops'),data.comps,{...C.DEFAULT_FILTER,years:[],comps:['wb2026s2','lbff9'],phase:'final'});assert.deepEqual(r.slice(0,2),[22,13]);
});
test('elenco do cadastro vai para as funções sem repetir ninguém',()=>{
 const p=plan();for(const t of p.teams){assert.equal(new Set(t.people.map(x=>C.norm(x.name))).size,t.people.length,t.name);for(const r of ['RUSH','BOMBA','SUP'])assert.ok(C.inRole(t,r).length<=(r==='RUSH'?2:1),t.name+r);}
 const fx=team(p,'FLUXO W7M');assert.deepEqual(C.inRole(fx,'BOMBA').map(x=>x.name),['Bops']);assert.deepEqual(C.inRole(fx,'COACH').map(x=>x.name),['LUUUKING']);
});
test('contratar atualiza o time de origem; rumor só avisa',()=>{
 const p=plan(),los=team(p,'LOS'),fx=team(p,'FLUXO W7M');let e=C.newPerson('Yago','SUP','rumor',{p:'yago'});
 fx.people.push(e);C.syncOrigin(p,fx,e);assert.equal(los.people.find(x=>x.p==='yago').st,'sai');assert.equal(e.from,'LOS');
 const g=C.newPerson('General!','RUSH','chegou',{p:'general'});fx.people.push(g);C.syncOrigin(p,fx,g);
 assert.equal(los.people.find(x=>x.p==='general').st,'saiu');assert.equal(C.outs(los).length,1);assert.equal(C.duplicates(p).length,0);
 assert.equal(C.moves(p).in.length,1);assert.equal(C.moves(p).out[0].p.to,'FLUXO W7M');
});
test('Mercado da Bala entra uma vez só',()=>{
 const p=plan(),rows=[{jogador:'kauãxp',personId:'kauaxp',status:'rumor',timeOrigem:'INTZ',timeDestino:'LOUD SNICKERS',atualizacao:'31/12/2026',role:'Possível chegada'},{jogador:'NICKZ',personId:'nickz',status:'fechado',timeOrigem:'LOUD SNICKERS',timeDestino:'',atualizacao:'28/12/2026',role:'Jogador'},{jogador:'NICKZ',personId:'nickz',status:'rumor',timeOrigem:'',timeDestino:'LOS',atualizacao:'29/12/2026'},{jogador:'RZN7, NEYAWP',status:'fechado',timeDestino:'VASCO ESPORTS',atualizacao:'11/11/2026'},{jogador:'Velho',status:'fechado',timeDestino:'LOS',atualizacao:'01/01/2026'}];
 C.applyMarket(p,rows,people,'2026-10-01');const before=JSON.stringify(p);assert.equal(C.applyMarket(p,rows,people,'2026-10-01'),0);assert.equal(JSON.stringify(p),before);
 assert.equal(team(p,'LOUD SNICKERS').people.find(x=>x.p==='kauaxp').st,'rumor');assert.equal(team(p,'INTZ').people.find(x=>x.p==='kauaxp').st,'sai');
 assert.equal(team(p,'LOUD SNICKERS').people.find(x=>x.p==='nickz').st,'saiu');assert.equal(team(p,'LOS').people.find(x=>x.p==='nickz').st,'rumor');assert.ok(!team(p,'LOS').people.some(x=>x.name==='Velho'));
 assert.equal(team(p,'VASCO ESPORTS').people.filter(x=>/^ney/i.test(x.name)).length,1);
});
test('link devolve o mesmo plano e recusa conteúdo perigoso',async()=>{
 const p=plan(),code=await C.encodePlan(p),back=await C.decodePlan(code);assert.ok(code.length<6000,'link com '+code.length);
 assert.deepEqual(back.teams.map(t=>t.people.map(x=>[x.name,x.role,x.st,x.p])),p.teams.map(t=>t.people.map(x=>[x.name,x.role,x.st,x.p])));
 const bad=C.normalize({teams:[{name:'X',logo:'javascript:alert(1)',color:'red;',people:[{name:'a',role:'__proto__',st:'constructor',src:'javascript:1',photo:'/x.webp" onerror="1'}]}]});
 assert.equal(bad.teams[0].logo,'');assert.equal(bad.teams[0].color,'#232c3f');assert.equal(bad.teams[0].people[0].st,'indef');assert.equal(bad.teams[0].people[0].src,undefined);assert.equal(bad.teams[0].people[0].photo,undefined);
 assert.equal(C.safeImage('//mal.com/a.webp'),'');await assert.rejects(C.decodePlan('abc'));
});
test('CSV não deixa nome virar fórmula e XLSX sai como zip',async()=>{
 const p=C.newPlan();const t=C.newTeam('T');t.people.push(C.newPerson('=1+1','RUSH'));p.teams.push(t);
 assert.match(C.asCSV(p,people,data.comps,C.DEFAULT_FILTER),/"'=1\+1"/);
 const b=new Uint8Array(await C.asXLSX(plan(),plan().teams,people,data.comps,C.DEFAULT_FILTER).arrayBuffer());assert.equal(String.fromCharCode(...b.slice(0,2)),'PK');
 if(process.env.XLSX_OUT)fs.writeFileSync(process.env.XLSX_OUT,b);
});
