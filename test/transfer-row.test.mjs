import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../js/transfer-row-core.mjs';
const REF="{{TRef|url=https://x.com/9zTeam/status/2138409816259260720|title=Se ve que este año nos portamos bastante bien…|trans_title=Looks like we behaved pretty well this year…|language={{flag|esmx}} Spanish|author='''9z Team'''}}";
const EXAMPLE=[`{{Transfer Row|date=2026-12-30|name=Haaxszz|flag=|name2=Joker|flag2=|name3=SoyDella|flag3=|team1=|team2=9z Team|ref=${REF} }}`,`{{Transfer Row|date=2026-12-30|name=BNL|flag=|team1=GunDynasty|team2=9z Team|ref=${REF} }}`,`{{Transfer Row|date=2026-12-30|name=Matyzn|flag=|team1=Estorm DRK|team2=9z Team|ref=${REF} }}`].join('\n');
const person=(name,lane,move,other='',extra={})=>({name,lane,move,other,flag:'br',prevRole:'',role:'',...extra});
const gen=(people,extra={})=>C.generate({date:'2027-01-02',team:'LOUD',people,refs:[],...extra}).split('\n').map(l=>l.replace('{{Transfer Row|date=2027-01-02|','').replace('|ref= }}',''));
test('um anúncio vira uma linha por time de origem, idêntico ao exemplo',()=>{
 const r=C.importRows(EXAMPLE);assert.equal(r.used,3);assert.equal(r.state.team,'9z Team');assert.deepEqual(r.state.people.map(p=>p.other),['','','','GunDynasty','Estorm DRK']);assert.equal(C.generate(r.state),EXAMPLE);
});
test('coach e analista saem em linhas próprias',()=>{
 assert.deepEqual(gen([person('A','analyst','arrive'),person('B','player','arrive'),person('C','coach','arrive','Fluxo W7M',{prevRole:'Coach'}),person('D','player','arrive')]),[
  'name=B|flag=br|name2=D|flag2=br|team1=|team2=LOUD','name=C|flag=br|team1=Fluxo W7M|role1=Coach|team2=LOUD|role2=Coach','name=A|flag=br|team1=|team2=LOUD|role2=Analyst']);
});
test('saída, empréstimo, volta, inativo, troca de função e aposentadoria',()=>{
 const one=(...a)=>gen([person('A',...a)])[0].replace('name=A|flag=br|','');
 assert.equal(one('player','leave'),'team1=LOUD|team2=');assert.equal(one('coach','leave'),'team1=LOUD|role1=Coach|team2=');
 assert.equal(one('player','loan','INTZ'),'team1=INTZ|team2=LOUD|role2=Loan|team2_2=INTZ|role2_2=Inactive');
 assert.equal(one('player','loanEnd','INTZ'),'team1=INTZ|role1=Loan|team1_2=LOUD|role1_2=Inactive|team2=LOUD');
 assert.equal(one('player','inactive'),'team1=LOUD|team2=LOUD|role2=Inactive');
 assert.equal(one('analyst','role','',{prevRole:'Coach'}),'team1=LOUD|role1=Coach|team2=LOUD|role2=Analyst');
 assert.equal(one('player','retire'),'team1=LOUD|team2=|role2=Retired');
});
test('barra, colchete e quebra de linha no título não quebram a predefinição',()=>{
 const code=C.refCode({type:'web',url:'https://a.b/c',title:'Oi | [novo]\ntime',author:'LOUD'});
 assert.equal(code,"{{TRef|url=https://a.b/c|title=Oi {{!}} &#91;novo&#93; time|author='''LOUD'''}}");assert.equal(C.parseRefs(code)[0].title,'Oi | [novo] time');
});
test('posts: data pelo link, título sem emoji e nomes com bandeira',()=>{
 assert.equal(C.postInfo('https://x.com/9zTeam/status/2138409816259260720?s=20').date.toISOString().slice(0,16),'2026-12-30T23:00');
 assert.equal(C.postInfo('https://www.instagram.com/p/DhjVGgqO0s5/').date.toISOString().slice(0,10),'2026-12-30');
 assert.equal(C.postTitle('🎅🏻\nBem-vindos… 🎅🏻\nx'),'Bem-vindos…');
 assert.deepEqual(C.peopleInText('🇦🇷 della\n🇬🇧 Bob (Coach)\nsem bandeira'),[{name:'della',flag:'ar',lane:''},{name:'Bob',flag:'uk',lane:'coach'}]);
});
test('elenco segue entradas, saídas, apelidos e páginas renomeadas',()=>{
 const rows=t=>C.parseRows(t),b=C.createBase({'2026/1':rows('{{Transfer Row|date=2026-02-01|name=Velho|team1=fx|team2=loud}}\n{{Transfer Row|date=2026-01-10|name=Ana|flag=br|name2=Velho|team2=Fluxo}}'),'2026/2':rows('{{Transfer Row|date=2026-04-01|name=Novo|team1=LOUD|role1=|team2=LOUD|role2=Coach}}')},{teams:{fx:'Fluxo W7M',fluxo:'Fluxo W7M',loud:'LOUD'},players:{Velho:'Novo'}});
 assert.deepEqual(b.roster(b.findTeam('fx')).map(e=>e.person.name),['Ana']);const [e]=b.roster(b.findTeam('Loud'));
 assert.deepEqual([e.person.page,e.lane,e.since],['Novo','coach','2026-02-01']);assert.equal(b.searchTeams('flu')[0].page,'Fluxo W7M');
});
test('a base publicada abre e acha times e jogadores',()=>{
 const d=JSON.parse(fs.readFileSync(new URL('../data/transfer-row-base.json',import.meta.url))),b=C.createBase(C.unpackPages(d),d);
 assert(b.moves.length>10000);assert.equal(b.findTeam('fx').page,'Fluxo W7M');assert.equal(b.linkFor('SYAZ',b.players.get('SYAZ (Moroccan Player)')),'SYAZ (Moroccan Player)');
});
test('página e painel apontam para os arquivos certos',()=>{
 const html=fs.readFileSync('admin-transfer-row.html','utf8');assert.match(html,/noindex/);assert.match(fs.readFileSync('admin.html','utf8'),/href="admin-transfer-row\.html"/);
 const js=fs.readFileSync('js/admin-transfer-row.js','utf8');for(const [,id] of js.matchAll(/\$\('([\w-]+)'\)/g))assert(html.includes(`id="${id}"`),id);
});

test('empréstimo a outro time, volta e saída de quem ficou inativo, como no caso do Lipe7w',()=>{
 const one=p=>gen([person('Lipe7w','coach',p.move,p.other||'',p)],{team:'sx gg'})[0].replace('name=Lipe7w|flag=br|','');
 assert.equal(one({move:'loanOut',other:'line 10 (sx gaming)'}),'team1=sx gg|role1=Coach|team2=sx gg|role2=Inactive|team2_2=line 10 (sx gaming)|role2_2=Loan');
 assert.equal(one({move:'loanEnd',other:'line 10 (sx gaming)'}),'team1=line 10 (sx gaming)|role1=Loan|team1_2=sx gg|role1_2=Inactive|team2=sx gg|role2=Coach');
 const code="{{Transfer Row|date=2026-01-25|name=Lipe7w|flag=br|team1=sx gg|role1=coach|role2=inactive|team2=sx gg|role2_2=loan|team2_2=line 10 (sx gaming)|ref=}}";
 const r=C.importRows(code);assert.equal(r.state.people[0].move,'loanOut');
 const b=C.createBase({'2026/1':C.parseRows(code)});assert.deepEqual(['sx gg','line 10 (sx gaming)'].map(t=>b.roster(b.findTeam(t))[0].lane),['coach','coach']);
});
test('Mercado: separa o que já consta, o que falta e os rumores',()=>{
 const b=C.createBase({'2026/4':C.parseRows('{{Transfer Row|date=2026-12-20|name=Redxz7|flag=br|name2=Ana|flag2=br|team2=Team X}}\n{{Transfer Row|date=2026-12-01|name=Mexico|flag=mx|team2=Team Y}}\n{{Transfer Row|date=2026-11-01|name=MEXICO|link=Mexico (BR)|flag=br|team2=Team Z}}')},{teams:{'team x':'Team X','team y':'Team Y'}});
 const e=(jogador,timeOrigem,timeDestino,extra={})=>({jogador,timeOrigem,timeDestino,status:'fechado',role:'Jogador',atualizacao:'22/12/2026',...extra}),[a,c,d,r]=C.marketItems(b,[e('Redxzzz, Novato','Várias origens','TEAM X'),e('Ana','TEAM X',''),e('Mexico','TEAM Y','Sem equipe / F/A'),e('Ana','','TEAM Y',{status:'rumor'})]);
 assert.deepEqual(a.people.map(p=>[p.player?.name,p.done]),[['Redxz7',true],[undefined,false]]);assert(a.mixed);assert.equal(a.missing,1);assert.equal(a.date,'2026-12-22');
 assert.equal(c.missing,1);assert.equal(d.people[0].player.flag,'mx');assert.equal(d.to,null);assert.equal(r.missing,0);
 const info=C.tenureInfo(a,'Novato',[{name:'novato',role:'analyst',start:{date:'2026-12-22'},sourceUrl:'https://www.instagram.com/p/abc12345/'}],false);assert.deepEqual(info,{lane:'analyst',url:'https://www.instagram.com/p/abc12345/'});
});
test('páginas da Liquipedia: trimestre até 2026 e mês a partir de 2027',()=>{
 assert.equal(C.transferPage('2026-12-31').title,'Player Transfers/2026/4th Quarter');assert.equal(C.transferPage('2027-01-02').title,'Player Transfers/2027/January');
 assert.deepEqual(C.transferPages('2026/3','2027-02-10').map(p=>p.key),['2026/3','2026/4','2027/01','2027/02']);assert.deepEqual(C.transferPages('2027/11','2028-01-01').map(p=>p.key),['2027/11','2027/12','2028/01']);
});
const names={teams:{'pain gaming':'paiN Gaming',axs:'AXS','team solid':'Team Solid'}},move=(date,name,f)=>({date,team1:'',team2:'',refs:[],...f,people:[{name,flag:'br',link:''}]});
const site={'2026/4':[move('2026-10-01','Correia',{team2:'AXS'}),move('2026-10-01','Treta',{team2:'paiN Gaming',role2:'Coach'})]};
const note=(code,id='a1')=>({id,code}),overlay=(pages,entry)=>{const real=C.createBase(pages,names);return C.createBase({...pages,'9999/9':C.pendingRows(real,entry).rows},names);};
test('o que foi montado no gerador já muda o elenco e a pessoa',()=>{
 const left=note('{{Transfer Row|date=2027-01-02|name=Treta|flag=br|team1=paiN Gaming|role1=Coach|team2=|ref= }}'),b=overlay(site,left),p=b.findPlayer('Treta');
 assert.equal(b.roster(b.findTeam('paiN Gaming')).length,0);assert.equal(b.current(p),null);assert.equal(p.moves.at(-1).pending,'a1');
 const c=overlay(site,note('{{Transfer Row|date=2027-01-02|name=Correia|flag=br|team1=AXS|team2=|ref= }}'));assert.equal(c.current(c.findPlayer('Correia')),null);
});
test('o anotado sai da lista quando a Liquipedia registra, e mudar de função não conta como repetido',()=>{
 const entry=note('{{Transfer Row|date=2027-01-02|name=Correia|flag=br|team1=AXS|team2=|ref= }}');assert.equal(C.pendingRows(C.createBase(site,names),entry).left,1);
 const now={...site,'2027/01':[move('2027-01-03','Correia',{team1:'AXS'})]};assert.equal(C.pendingRows(C.createBase(now,names),entry).left,0);
 const role=note('{{Transfer Row|date=2026-10-20|name=Treta|flag=br|team1=paiN Gaming|role1=Coach|team2=paiN Gaming|role2=Analyst|ref= }}');assert.equal(C.pendingRows(C.createBase(site,names),role).left,1);
});
