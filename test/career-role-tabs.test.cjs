const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const t=(id,role,teamName,extra={})=>({id,role,teamName,status:'ended',start:{},end:{},competitions:[],...extra});
const edition=(id,name,year)=>({competitions:[{id,name,family:'LBFF',period:{year}}]});
async function page(person,html,options){
 const client=await import('../js/career-client.mjs'),dom=new JSDOM('<main id="root">'+html+'</main>',{url:'https://centralfreefire.com.br/test',runScripts:'outside-only'}),w=dom.window;
 Object.assign(w,{...client,readCareer:async()=>({person}),AbortSignal,fetch:async()=>({ok:false})});
 const source=fs.readFileSync(path.join(root,'js/career-public.js'),'utf8').replace(/^import .*\n/gm,'').replace(/^export /gm,'').replace(/await import\('\.\/career-results\.mjs\?v=[^']+'\)/g,'{mountCoachResults(){}}');
 w.eval(source+'\nwindow.careerRoles=careerRoles;window.titleRole=titleRole;window.withArchiveRows=withArchiveRows;');
 const body=w.document.querySelector('#root');await w.mountPersonCareer(body,{id:person.id},options);
 return {w,body,tabs:()=>[...body.querySelectorAll('[data-career-role-tab]')].map(b=>b.dataset.careerRoleTab+':'+b.getAttribute('aria-pressed'))};
}
const azay=()=>({id:'azay',name:'Azay',managed:true,availability:'active',current:[t('b','head_coach','AFROGAMES')],
 tenures:[t('a','player','T1',{order:1,...edition('lbff4','LBFF 4',2021)}),t('b','head_coach','AFROGAMES',{order:2,status:'active'})]});
const profile='<section class="profile-hero"><div class="profile-identity"></div></section><section id="profile-trophies-section"><div data-title-collective><strong>1</strong></div><div class="trophy-year"><div class="trophy-card" data-title-kind="Coletivo" data-title-type="Campeão" data-title-team="T1" data-title-event="LBFF 4"></div></div></section>';
test('the current role opens first and each tab keeps only its own passages and titles',async()=>{
 const f=await page(azay(),profile);
 assert.deepEqual(f.tabs(),['staff:true','player:false']);assert.equal(f.body.dataset.careerRole,'staff');
 assert.equal(f.body.querySelector('[data-title-collective] strong').textContent,'0');
 assert(f.body.querySelector('.career-trail').textContent.includes('AFROGAMES'));assert(!f.body.querySelector('.career-trail').textContent.includes('T1'));
 f.body.querySelector('[data-career-role-tab=player]').click();
 assert.deepEqual(f.tabs(),['staff:false','player:true']);assert.equal(f.body.querySelector('[data-title-collective] strong').textContent,'1');
 assert(f.body.querySelector('.career-trail').textContent.includes('T1'));assert(f.body.querySelector('[data-career-current]').textContent.startsWith('Hoje: AFROGAMES'));
});
test('people with one role have no role tabs, on either page',async()=>{
 const p=azay();p.tenures.pop();p.current=[];
 for(const options of [{},{standalone:true}])assert.deepEqual((await page(p,profile,options)).tabs(),[]);
});
test('without a current team the latest participation decides, in both directions',async()=>{
 const f=await page(azay(),profile),base={id:'x',current:[],availability:'free_agent'};
 const player=year=>t('p','player','A',{order:1,...edition('e1','E1',year)}),coach=year=>t('c','coach','B',{order:2,...edition('e2','E2',year)});
 assert.equal(f.w.careerRoles({...base,tenures:[player(2021),coach(2023)]}).latest,'staff');
 assert.equal(f.w.careerRoles({...base,tenures:[player(2024),coach(2023)]}).latest,'player');
 assert.equal(f.w.careerRoles({...base,tenures:[t('u','player','A',{order:9}),coach(2023)]}).latest,'staff');
});
test('the career page switches role and unmarked coach titles follow the registered passage',async()=>{
 const f=await page(azay(),'',{standalone:true});assert.deepEqual(f.tabs(),['staff:true','player:false']);assert(f.body.textContent.includes('COMISSÃO TÉCNICA'));
 f.body.querySelector('[data-career-role-tab=player]').click();assert(f.body.textContent.includes('CARREIRA DE JOGADOR'));assert(!f.body.querySelector('[data-profile-tab=competitions]'));
 const p=azay();assert.equal(f.w.titleRole({kind:'Coletivo',type:'Campeão',team:'AFROGAMES',event:'WB 2026 S2'},p),'staff');
 assert.equal(f.w.titleRole({kind:'Individual',type:'Seleção LBFF (Coach)',team:'T1'},p),'staff');assert.equal(f.w.titleRole({kind:'Coletivo',type:'Campeão',team:'OUTRA'},p),'player');
});
test('staff-only pages read archived editions, join the same team and gain the player tab',async()=>{
 const row=(eventId,edition,role,result)=>({eventId,edition,year:2022,team:'MIBR',result,...(role?{role}:{})});
 const person={id:'staff-x',name:'X',kind:'staff',current:[],availability:'unknown',tenures:[t('m','analyst','MIBR',{order:1,...edition('lbff9','LBFF 9',2023)})]};
 const archive=Promise.resolve({'staff-x':[row('lbff-serie-b-7','LBFF Série B 7','','Parou na Semifinal'),row('lbff-serie-b-8','LBFF Série B 8','analyst','1º lugar da equipe')]});
 const f=await page(person,'',{standalone:true,archive});assert.deepEqual(f.tabs(),['staff:true','player:false']);
 assert.equal(f.body.querySelectorAll('.career-pro-tenure').length,1);assert(f.body.textContent.includes('LBFF Série B 8'));assert(!f.body.textContent.includes('LBFF Série B 7'));
 f.body.querySelector('[data-career-role-tab=player]').click();assert(f.body.textContent.includes('LBFF Série B 7'));assert(!f.body.querySelector('.career-pro-stats-link'));
 const results=await import('../js/career-results.mjs'),joined=f.w.withArchiveRows(person,(await archive)['staff-x']);
 assert.equal(results.coachSummary(results.linkCoachResults(joined,{aliases:{},teams:{}},new Map())).titles,1);
});
test('a staff passage imported from the WB 2026 S2 roster counts that edition, whatever its record id',async()=>{
 const person={id:'p',name:'P',kind:'player',current:[],availability:'active',tenures:[t('seed-p-2','head_coach','TEAM SOLID',{order:1,competitionMode:'records',source:'https://liquipedia.net/freefire/Free_Fire_World_Series/Brazil/2026/Split_2',start:{edition:'WB 2026 S2'}})]};
 assert((await page(person,'',{standalone:true})).body.textContent.includes('FFWS BR 2026 S2'));
});
test('the career page sends staff to the shared profile page and keeps register-only players',async()=>{
 const client=await import('../js/career-client.mjs'),source=fs.readFileSync(path.join(root,'js/career-public.js'),'utf8').replace(/^import .*\n/gm,'').replace(/^export /gm,'').replace(/location\.replace\(/g,'window.opened=(');
 for(const [role,opened] of [['analyst','/jogador.html?id=x'],['player',undefined]]){
  const person={id:'x',name:'X',current:[],availability:'unknown',tenures:[t('a',role,'T1')]},w=new JSDOM('<body class="career-public-page"><main id="root"></main></body>',{url:'https://centralfreefire.com.br/carreira.html?id=x',runScripts:'outside-only'}).window;
  Object.assign(w,{...client,readCareer:async()=>({person}),AbortSignal,fetch:async()=>({ok:false})});w.eval(source);
  await w.mountPersonCareer(w.document.querySelector('#root'),{id:'x'},{standalone:true});
  assert.equal(w.opened,opened);assert.equal(!!w.document.querySelector('.career-pro-profile'),!opened);
 }
});
