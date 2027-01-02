import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../js/planejador-core.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../data/planejador-elencos.json',import.meta.url),'utf8')),people=new Map(data.people.map(p=>[p.i,p]));
const plan=()=>{const p=C.newPlan('Teste');for(const n of new Set([...data.start,...data.startOld])){const t=C.newTeam(n);t.people=C.fromRoster(p,data.rosters[n],people);p.teams.push(t);}return p;};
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
 const p=plan();team(p,'INTZ').people=[C.newPerson('kauãxp','RUSH','fica',{p:'kauaxp'})];const rows=[{jogador:'kauãxp',personId:'kauaxp',status:'rumor',timeOrigem:'INTZ',timeDestino:'LOUD SNICKERS',atualizacao:'31/12/2026',role:'Possível chegada'},{jogador:'NICKZ',personId:'nickz',status:'fechado',timeOrigem:'LOUD SNICKERS',timeDestino:'',atualizacao:'28/12/2026',role:'Jogador'},{jogador:'NICKZ',personId:'nickz',status:'rumor',timeOrigem:'',timeDestino:'LOS',atualizacao:'29/12/2026'},{jogador:'RZN7, NEYAWP',status:'fechado',timeDestino:'VASCO ESPORTS',atualizacao:'11/11/2026'},{jogador:'Velho',status:'fechado',timeDestino:'LOS',atualizacao:'01/01/2026'}];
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
test('silhueta não conta como foto',()=>{for(const id of ['Sbriça','Carioca','LukaSZ'])assert.ok(!data.people.find(p=>p.n===id).p,id);});
test('CIVIS fica com quem jogou a LAFF',()=>{const t=team(plan(),'CIVIS');assert.deepEqual(C.outs(t).map(p=>p.name).sort(),['Destroi7','Hugo7','LukaSZ','SOARES']);assert.equal(t.people.filter(p=>!C.isOut(p)&&!['COACH','ANALISTA'].includes(p.role)).length,6);});
test('CSV não deixa nome virar fórmula e XLSX sai como zip',async()=>{
 const p=C.newPlan();const t=C.newTeam('T');t.people.push(C.newPerson('=1+1','RUSH'));p.teams.push(t);
 assert.match(C.asCSV(p,people,data.comps,C.DEFAULT_FILTER),/"'=1\+1"/);
 const b=new Uint8Array(await C.asXLSX(plan(),plan().teams,people,data.comps,C.DEFAULT_FILTER).arrayBuffer());assert.equal(String.fromCharCode(...b.slice(0,2)),'PK');
 if(process.env.XLSX_OUT)fs.writeFileSync(process.env.XLSX_OUT,b);
});
test('parte principal nunca passa de 4: rumor que sobra vai para Rumores',()=>{
 const p=plan(),los=team(p,'LOS'),names=l=>l.map(x=>x.name),before=C.layout(p,los);assert.ok(before.main<=4);
 const nick=C.newPerson('NICKZ','RUSH','rumor',{p:'nickz'});los.people.push(nick);let l=C.layout(p,los);
 assert.deepEqual(names(l.rumors),['NICKZ']);assert.equal(l.lists.RUSH.length,2);assert.equal(C.place(p,los,nick),'_RUMOR');
 const rows=C.grid(p,p.teams,{out:true});assert.equal(rows.filter(r=>r.part==='line').length,4);assert.equal(rows.filter(r=>r.part==='rumor').length,1);assert.match(C.asText(p,[los]),/🟡 Rumores: NICKZ \(rush\)/);
 // Saiu alguém: o rumor ocupa a vaga, a não ser que esteja marcado para ficar em Rumores.
 l.lists.RUSH[0].st='saiu';assert.equal(C.place(p,los,nick),'RUSH');nick.side=1;assert.equal(C.place(p,los,nick),'_RUMOR');assert.equal(C.normalize(JSON.parse(JSON.stringify(p))).teams.find(t=>t.name==='LOS').people.at(-1).side,1);
});
test('quem está certo e não coube vai para a Reserva, mesmo com vagas demais abertas',()=>{
 const p=C.newPlan(),t=C.newTeam('T');p.teams.push(t);for(const n of 'ABCDE')t.people.push(C.newPerson(n,'RUSH'));t.extra={RUSH:3};
 let l=C.layout(p,t);assert.equal(l.main,4);assert.equal(l.lists.RUSH.length+l.lists.RESERVA.length,5);
 p.roles=p.roles.filter(r=>r.id!=='RESERVA');l=C.layout(p,t);assert.equal(l.lists.RESERVA.length,5-l.lists.RUSH.length);
 C.clearTeam(t);assert.equal(t.people.length,0);assert.equal(C.layout(p,t).main,4);
});
test('link curto passa pelo serviço de links do site e volta igual, com foto enviada',async()=>{
 const {createTierShare,getTierShare,TIER_SHARE_SCHEMA}=await import('../cloudflare/instagram-community/tier-shares.js'),{DatabaseSync}=await import('node:sqlite'),db=new DatabaseSync(':memory:');for(const q of TIER_SHARE_SCHEMA)db.exec(q);
 const env={DB:{prepare:q=>({bind:(...v)=>({run:async()=>({meta:{changes:Number(db.prepare(q).run(...v).changes)}}),first:async()=>db.prepare(q).get(...v)||null})})}},url='https://x.test/api/tier-share';
 const p=plan();p.teams[0].people[0].photo='data:image/webp;base64,'+'AAAA'.repeat(9000);const look={filter:{...C.DEFAULT_FILTER,years:[2025]},out:false};
 const r=await createTierShare(new Request(url,{method:'POST',headers:{Origin:'https://centralfreefire.com.br','Content-Type':'application/json'},body:JSON.stringify({payload:await C.packShare(p,look)})}),env);assert.equal(r.status,201);
 const {id}=await r.json(),back=await C.unpackShare((await (await getTierShare(new Request(url+'/'+id),env,id)).json()).payload);
 assert.deepEqual(back.look,look);assert.deepEqual(back.plan.teams,p.teams);
});
test('LOOPS: elenco da LAFF, Ninja de coach e saídas confirmadas, também em plano salvo',()=>{
 const t=team(plan(),'LOOPS'),on=t.people.filter(p=>!C.isOut(p));assert.deepEqual(on.filter(p=>!['COACH','ANALISTA'].includes(p.role)).map(p=>p.p).sort(),['brota10','laff2-uid-198288938','lost21','pa-o7']);
 assert.deepEqual(C.inRole(t,'COACH').map(p=>p.name),['Ninja']);assert.deepEqual(C.outs(t).map(p=>p.p).sort(),['draxx7','iguinmvp']);
 const old=C.newPlan(),l=C.newTeam('LOOPS');old.teams.push(l);l.people=[['draxx7','RUSH','fica'],['iguinmvp','RUSH','renovou'],['staff-s2-vt','COACH','fica']].map(([p,r,st])=>C.newPerson(p,r,st,{p}));
 assert.ok(C.applyFixes(old,data.fixes,people)>0);assert.deepEqual(l.people.map(p=>p.p+':'+p.st),['draxx7:saiu','iguinmvp:renovou','ninja:fica']);
 l.people[0].st='fica';assert.equal(C.applyFixes(C.normalize(JSON.parse(JSON.stringify(old))),data.fixes,people),0);
});
test('modo compacto junta reservas, rumores e saídas e esconde linha vazia sem perder ninguém',()=>{
 const p=plan(),los=team(p,'LOS');for(const n of ['R1','R2','R3'])los.people.push(C.newPerson(n,'RUSH','rumor'));
 const all=C.grid(p,p.teams,{out:true}),few=C.grid(p,p.teams,{out:true,...C.gridLook(C.COMPACT)}),who=rows=>rows.flatMap(r=>r.cells.flatMap(c=>c.list||(c.p?[c.p]:[]))).map(x=>x.u).sort();
 assert.ok(few.length<all.length);assert.deepEqual(who(few),who(all));for(const k of ['bench','rumor','out'])assert.equal(few.filter(r=>r.part===k).length,1);
 assert.deepEqual(C.cleanLook({mode:'<x>',hide:1,x:2}),{...C.LOOK,hide:true});
});

test('planilha padrão tem só os 14 times da FFWS Brasil 2027',()=>{
 assert.equal(data.start.length,14);for(const n of ['LOOPS','PHOENIX HAWK'])assert.ok(data.start.includes(n));for(const n of ['CIVIS','VASCO ESPORTS'])assert.ok(!data.start.includes(n));
});
test('atualização automática traz só o que mudou e respeita o que a pessoa editou',()=>{
 const roster={LOS:[['yago','Yago','player',''],['general','General!','player',''],['mtsexy','mtsexy.','player',''],['raone7','Raone7','player','']]},get=n=>roster[n],none=[];
 const auto=(p,market=none)=>C.autoTeams(p,['LOS'],get,market,people,'2026-10-12'),p=C.newPlan(),t=C.newTeam('LOS');p.teams.push(t);t.people=C.fromRoster(p,roster.LOS,people);
 const go=m=>C.mergeAuto(p,auto(p,m),auto(p)),st=id=>t.people.find(x=>x.p===id)?.st;assert.equal(go(),0);
 // A pessoa marcou um como "Pode sair" e tirou outro da planilha.
 t.people.find(x=>x.p==='general').st='sai';t.people=t.people.filter(x=>x.p!=='raone7');assert.equal(go(),0);assert.equal(st('raone7'),undefined);
 const rumor={jogador:'NICKZ',personId:'nickz',status:'rumor',timeDestino:'LOS',atualizacao:'29/12/2026'};assert.equal(go([rumor]),1);assert.equal(st('nickz'),'rumor');
 // Rumor apagado pela pessoa não volta; contratação confirmada entra.
 const kept=t.people;t.people=t.people.filter(x=>x.p!=='nickz');assert.equal(go([rumor]),0);assert.equal(st('nickz'),undefined);t.people=kept;
 roster.LOS=[['general','General!','player',''],['nickz','NICKZ','player','']];assert.equal(go([{...rumor,status:'fechado',atualizacao:'03/01/2027'},rumor]),3);
 assert.deepEqual(['nickz','yago','mtsexy','general','raone7'].map(st),['chegou','saiu','saiu','sai',undefined]);
 const back=C.normalize(JSON.parse(JSON.stringify(p)));assert.deepEqual(back.auto,p.auto);assert.equal(C.light(p).auto,undefined);
});
test('mesmo time na origem e no destino não conta como contratação, e saída do dia vale',()=>{
 const p=C.newPlan(),t=C.newTeam('INTZ');p.teams.push(t);
 C.applyMarket(p,[{jogador:'PEREIRA',personId:'pereira',status:'fechado',timeOrigem:'INTZ',timeDestino:'INTZ',atualizacao:'02/01/2027'},{jogador:'GUS, PEREIRA',status:'fechado',timeOrigem:'INTZ',timeDestino:'',atualizacao:'02/01/2027'}],people,'2026-10-12');
 assert.deepEqual(t.people.map(x=>x.name+x.st),['GUSsaiu','PEREIRAsaiu']);
});
test('plano com a lista inicial antiga troca de times uma vez, sem tirar time editado',()=>{
 const make=n=>C.newTeam(n),old=()=>{const p=C.newPlan();p.teams=data.startOld.map(make);return p;};let p=old();
 C.moveStart(p,data,()=>true,make);assert.deepEqual(p.teams.map(t=>t.name).sort(),[...data.start].sort());assert.equal(C.moveStart(p,data,()=>true,make),0);
 p=old();C.moveStart(p,data,t=>t.name!=='CIVIS',make);assert.ok(team(p,'CIVIS')&&!team(p,'VASCO ESPORTS'));
 p=old();p.teams.pop();C.moveStart(p,data,()=>true,make);assert.equal(p.teams.length,13);
});
test('funções: criar, mover, mudar vagas e remover',async()=>{
 const p=plan(),ids=()=>C.activeRoles(p).map(r=>r.id),rows=()=>C.grid(p,p.teams).map(r=>r.role.id),n=p.teams.reduce((s,t)=>s+t.people.length,0);
 const six=C.addRole(p,{name:'Sexto',group:'bench',near:'RESERVA'});assert.equal(ids()[ids().indexOf('RESERVA')+1],six.id);assert.ok(rows().includes(six.id));assert.equal(C.part(six),'bench');
 // Parte principal cheia: só entra tirando a vaga de outra função, e continua em 4.
 assert.equal(C.addRole(p,{name:'Flex'}),null);const flex=C.addRole(p,{name:'Flex',near:'RUSH',after:false,from:'RUSH'});assert.equal(ids()[0],flex.id);assert.equal(C.lineFree(p),0);assert.ok(p.teams.every(t=>C.layout(p,t).main===4));
 assert.equal(C.roleSeats(p,'SUP',1),false);const before=rows().filter(x=>x==='RESERVA').length;assert.ok(C.roleSeats(p,'RESERVA',1));assert.equal(rows().filter(x=>x==='RESERVA').length,before+1);
 C.moveRole(p,six.id,-1);assert.ok(ids().indexOf(six.id)<ids().indexOf('RESERVA'));assert.equal(C.canMoveRole(p,six.id,-1),false);
 const back=await C.decodePlan(await C.encodePlan(p));assert.equal(C.part(back.roles.find(r=>r.id===six.id)),'bench');
 p.teams[0].people.push(C.newPerson('Novo',six.id));C.removeRole(p,six.id,'RESERVA');assert.ok(!p.roles.some(r=>r.id===six.id));assert.equal(p.teams[0].people.at(-1).role,'RESERVA');
 C.removeRole(p,'COACH');assert.ok(!rows().includes('COACH'));assert.equal(p.teams.reduce((s,t)=>s+t.people.length,0),n+1);assert.ok(C.showRole(p,'COACH'));assert.ok(rows().includes('COACH'));
});

test('Atualizar elencos traz as mudanças de todos os times sem apagar rumor, função e contratação da pessoa',()=>{
 const roster={LOS:[['yago','Yago','player',''],['general','General!','player',''],['raone7','Raone7','player','']],INTZ:[]},p=C.newPlan(),los=C.newTeam('LOS'),intz=C.newTeam('INTZ');p.teams.push(los,intz);
 los.people=C.fromRoster(p,roster.LOS,people).filter(x=>x.p!=='raone7');los.people.find(x=>x.p==='yago').role='RESERVA';los.people.push(C.newPerson('Rumor meu','RUSH','rumor'),C.newPerson('Reforço meu','RUSH','chegou'));
 intz.people=['GUS','honeyzL'].map(n=>C.newPerson(n,'RUSH','sai',{p:n==='GUS'?'guszx':'honeyzl'}));
 const market=[{jogador:'NICKZ',personId:'nickz',status:'rumor',timeDestino:'LOS',atualizacao:'29/12/2026'},{jogador:'GUS',personId:'guszx',status:'fechado',timeOrigem:'INTZ',timeDestino:'LOS',atualizacao:'02/01/2027'}];
 const go=()=>C.autoTeams(p,['LOS','INTZ'],n=>roster[n],market,people,'2026-10-12').map((f,i)=>C.refreshTeam(p,p.teams[i],f));
 const [a,b]=go(),st=t=>Object.fromEntries(t.people.map(x=>[x.name,x.st]));assert.deepEqual([a.added,a.talk,b.left],[2,1,2]);/* Raone7 entra porque ainda não havia registro do time. */
 assert.deepEqual(st(los),{Yago:'fica','General!':'fica','Rumor meu':'rumor','Reforço meu':'chegou',Raone7:'fica',NICKZ:'rumor',GUS:'chegou'});assert.equal(los.people.find(x=>x.p==='yago').role,'RESERVA');
 assert.deepEqual(st(intz),{GUS:'saiu',honeyzL:'saiu'});assert.equal(intz.people[0].to,'LOS');
 const before=JSON.stringify(p);assert.ok(go().every(r=>!Object.values(r).some(Boolean)));assert.equal(JSON.stringify(p),before);
});
test('situação de todos muda só quem está no time; comissão é opcional',()=>{
 const p=plan(),los=team(p,'LOS'),line=los.people.filter(x=>!['COACH','ANALISTA'].includes(x.role)).length;los.people.push(C.newPerson('R','RUSH','rumor'),C.newPerson('S','RUSH','saiu'));
 assert.equal(C.statusAll(p,los,'sai'),line);assert.equal(los.people.find(x=>x.role==='COACH').st,'fica');assert.equal(C.statusAll(p,los,'sai'),0);assert.equal(C.statusAll(p,los,'sai',true),los.people.length-2-line);assert.deepEqual(los.people.slice(-2).map(x=>x.st),['rumor','saiu']);
});
test('quem estava como "pode sair" vira saída quando ela se confirma',()=>{
 const roster={LOS:[['yago','Yago','player','']]},auto=p=>C.autoTeams(p,['LOS'],n=>roster[n],[],people,'2026-10-12'),p=C.newPlan(),t=C.newTeam('LOS');p.teams.push(t);t.people=C.fromRoster(p,roster.LOS,people);
 C.mergeAuto(p,auto(p),auto(p));t.people[0].st='sai';t.people[0].to='LOUD';C.mergeAuto(p,auto(p),auto(p));assert.equal(t.people[0].st,'sai');roster.LOS=[];C.mergeAuto(p,auto(p),auto(p));assert.equal(t.people[0].st,'saiu');assert.equal(t.people[0].to,undefined);
});

test('atualizar mantendo respeita quem a pessoa tirou; atualizar tudo volta ao cadastro',()=>{
 const roster=[['yago','Yago','player',''],['general','General!','player',''],['raone7','Raone7','player','']],p=C.newPlan(),t=C.newTeam('LOS');p.teams.push(t);t.people=C.fromRoster(p,roster,people);p.auto={los:C.autoState(t)};assert.equal(C.editedTeam(p,t),false);
 const fresh=()=>C.autoTeams(p,['LOS'],()=>roster,[],people,'2026-10-12')[0],st=()=>t.people.map(x=>x.name+':'+x.st).sort();
 t.people=t.people.filter(x=>x.p!=='raone7');const y=t.people.find(x=>x.p==='yago');y.st='sai';y.role='RESERVA';y.note='obs';t.people.push(C.newPerson('Meu','RUSH','rumor'));assert.ok(C.editedTeam(p,t));
 const kept=st();assert.ok(!Object.values(C.refreshTeam(p,t,fresh())).some(Boolean));assert.deepEqual(st(),kept);
 assert.equal(C.resetTeam(p,t,fresh()),true);assert.deepEqual(st(),['General!:fica','Raone7:fica','Yago:fica']);const z=t.people.find(x=>x.p==='yago');assert.deepEqual([z.role,z.note,z.u],['RESERVA','obs',y.u]);assert.equal(C.resetTeam(p,t,fresh()),false);assert.equal(C.editedTeam(p,t),false);
});

test('esconder rumores tira só a linha de rumores; quem ocupa vaga na line fica',()=>{
 const p=C.newPlan(),t=C.newTeam('T');p.teams.push(t);t.people=[C.newPerson('A','RUSH'),C.newPerson('B','RUSH','rumor'),C.newPerson('D','RUSH','negociando')];
 const names=o=>C.grid(p,[t],o).flatMap(r=>r.cells.map(c=>c.p?.name)).filter(Boolean);assert.deepEqual(names({}),['A','B','D']);assert.deepEqual(names({rumor:false}),['A','B']);assert.deepEqual([...C.shownStatus(p,[t],{rumor:false})],['fica','rumor']);
 assert.ok(!C.grid(p,[t],{rumor:false,blank:1}).some(r=>r.part==='rumor'));const text=C.asText(p,[t],{rumor:false});assert.match(text,/Rush: A, B \(rumor\)/);assert.ok(!/Rumores|D \(/.test(text));assert.equal(t.people.length,3);
});
