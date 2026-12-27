const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const totals=require('../scripts/build-s2-player-totals.cjs');
test('WB 2026 S2 profile totals cover all phases and stay in sync',()=>{
 assert.equal(totals.build(),fs.readFileSync('ffws-br-2026-s2/player-totals.json','utf8'));
 const p=JSON.parse(totals.build()).players.butzin;assert.deepEqual([p.kills,p.matches,p.damage,p.stages.classificatoria.kills],[204,120,126982,138]);
});
test('the player page opens with one career table, newest first, and keeps details closed',async()=>{
 const w=new JSDOM('<main id="player-root"></main>',{url:'https://centralfreefire.com.br/jogador.html?id=butzin',runScripts:'outside-only'}).window;
 try{
  w.fetch=async url=>{try{return {ok:true,json:async()=>JSON.parse(fs.readFileSync(decodeURI(String(url).split('?')[0].replace(/^\//,''))))}}catch{return {ok:false}}};
  for(const f of ['perfil-competicoes','global-player-manifest','global-player-profile','copa-player-manifest','copa-player-profile','player-profile-insights','player-year-history','player-career-divisions','player-page.min'])w.eval(fs.readFileSync('js/'+f+'.js','utf8'));
  const d=w.document;for(let i=0;i<60&&!/FLUXO[^]*4º/.test(d.querySelector('[data-pi-career]')?.textContent||'');i++)await new Promise(r=>setTimeout(r,50));
  const rows=[...d.querySelectorAll('.perfil-carreira tbody tr:not(.perfil-ano)')].map(tr=>[...tr.cells].map(c=>c.textContent)),names=rows.map(r=>r[1].replace(/FLUXO.*|Magic.*|Team.*|SS E.*/i,''));
  assert.deepEqual(names.slice(0,4),['FFWS Global Finals 2026','WB 2026 S2','EWC 2026','WB 2026 S1']);assert.equal(new Set(names).size,names.length);
  assert.deepEqual([rows[1][3],rows[1][4],rows[1][5]],['1º','204','120']);assert.equal(rows[2][3],'5º');
  assert.equal(d.querySelector('.perfil-abas').nextElementSibling.id,'player-career');assert(d.querySelector('.perfil-clube a').href.includes('time=FLUXO'));
  // One divider per year, newest first, and a filter with only the years of the table.
  const years=()=>[...d.querySelectorAll('.perfil-ano')].map(r=>r.textContent),all=years(),select=d.querySelector('[data-pi-year]');
  assert(all.length>1&&all[0]==='2026');assert.deepEqual(all,[...new Set(all)].sort().reverse());assert.deepEqual([...select.options].map(o=>o.textContent),['Todos os anos',...all]);assert.equal(d.querySelector('[data-pi-scope]'),null);
  const change=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event('change'));};change(select,all[1]);assert.deepEqual(years(),[all[1]]);
  // Amateur rows join the years; a year without rows in the chosen type goes back to all of them.
  w.CFF_PROFILE_INSIGHTS.setAmateurs([{when:'2019-05-01',html:'<tr data-amador="x"><td>2019</td></tr>'}]);assert.deepEqual(years(),[all[1]]);
  change(d.querySelector('[data-pi-scope]'),'amateur');assert.deepEqual(years(),['2019']);assert.equal(d.querySelector('[data-pi-year]'),null);
  change(d.querySelector('[data-pi-scope]'),'all');change(d.querySelector('[data-pi-year]'),'');assert.deepEqual(years(),[...all.filter(y=>y>'2019'),'2019',...all.filter(y=>y<'2019')]);
  assert([...d.querySelectorAll('.pi-panel,.player-year-history-details,.profile-teammates')].every(x=>!x.open));
 }finally{w.close()}
});
