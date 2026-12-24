const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),P=require('../js/perfil-competicoes.js');
test('the same championship has one name and one link in every profile',()=>{
 for(const n of ['Global Series 2026','FFWS Global Finals 2026','Free Fire World Series - Global Finals 2026'])assert.equal(P.eventName(n),'FFWS Global Finals 2026');
 assert.equal(P.eventName('FFWS BR 2026 S2'),'WB 2026 S2');assert.equal(P.eventName('FFWS BR 2024 S1'),'WB 2024 F1');assert.equal(P.eventName('WB 2024 F1'),'WB 2024 F1');assert.equal(P.eventName('FFWS 2021 Singapura'),'FFWS 2021 Singapura');assert.equal(P.eventName('Copa Free Fire 2026'),'Copa FF 2026');assert.equal(P.eventName('Liga <x>'),'Liga <x>');
 assert.equal(P.eventHref('FFWS SEA 2026'),'');assert.equal(P.eventHref('Showmatch Yuta 2026'),'');
 for(const f of fs.readdirSync('novos-torneios').filter(f=>/^(ffws|wb|lbff|copa)-/.test(f))){const id=f.slice(0,-5),d=JSON.parse(fs.readFileSync('novos-torneios/'+f));if(id==='copa-ff-2020'||P.eventId(d.name||d.nome||id))assert.equal(P.eventHref(id.replace(/-/g,' ')).includes(id),true,id)}
});
test('dates stay honest and medals are only for final placements',()=>{
 assert.equal(P.dateLabel('LBFF 5',''),'2021');assert.equal(P.dateLabel('LBFF 4','2021-03-20'),'20/03/2021');assert.equal(P.dateLabel('Showmatch',''),'—');
 assert(P.sortDate('LBFF 5','2021')>P.sortDate('LBFF 4','2021-03-20'));
 assert.equal(P.medal('1st'),' is-p1');assert.equal(P.medal('3º'),' is-p3');for(const v of ['1º (classificatória)','10º','13th','—',null])assert.equal(P.medal(v),'');assert.equal(P.placeLabel('6th'),'6º');
});
