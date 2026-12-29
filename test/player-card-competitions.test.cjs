const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function api(){const window={CFF_PERFIL:require('../js/perfil-competicoes.js')};vm.runInNewContext(fs.readFileSync('js/player-profile-insights.js','utf8'),{window});return window.CFF_PROFILE_INSIGHTS;}
const plain=v=>JSON.parse(JSON.stringify(v));
const rows=[
 {name:'Copa FF 2026',year:2026,team:'LOS',kills:78,matches:34,damage:59238,assists:55,final:{kills:31,matches:16,damage:23504,assists:19}},
 {name:'WB 2026 S2',year:2026,team:'LOS',kills:359,matches:121,damage:281682,assists:213,final:null},
 {name:'Copa FF 2023',year:2023,team:'X',kills:null,matches:null,damage:null,assists:null,final:null}
];
const period={label:'Temporada 2026',rows,kills:437,matches:155,damage:340920,assists:268,avg:437/155};
test('damage is shortened only in presentation',()=>{const {compactDamage:c}=api();
 assert.equal(c('312.102'),'312k');assert.equal(c(312102),'312k');assert.equal(c('8.412'),'8,4k');assert.equal(c('940'),'940');assert.equal(c('999.600'),'1M');assert.equal(c('1.254.300'),'1,25M');assert.equal(c('—'),'—');});
test('competition table is newest first, skips editions without numbers and nests the final',()=>{const a=api();
 assert.deepEqual(plain(a.competitionRows({},period).map(r=>[r.event,r.kills])),[['WB 2026 S2',359],['Copa FF 2026',78]]);
 assert.deepEqual(plain(a.competitionRows({},period,{withFinal:true}).map(r=>[r.name,r.kills,!!r.sub])),[['WB 2026 S2',359,false],['Copa FF 2026',78,false],['Só a final',31,true]]);
 assert.deepEqual(plain(a.competitionRows({},period,{stage:'final',withFinal:true}).map(r=>[r.event,r.kills])),[['Copa FF 2026',31]]);
 assert.deepEqual(plain(a.competitionRows({},period,{pick:['wb2026s2']}).map(r=>r.event)),['WB 2026 S2']);});
test('finals only swaps performance numbers and keeps participations',()=>{const a=api(),all=a.cardStageDetails(period,[],{}),final=a.cardStageDetails(period,[],{},{},'final');
 assert.equal(all.values.kills,'437');assert.equal(all.values.finalKills,'31');
 assert.equal(final.values.kills,'31');assert.equal(final.values.matches,'16');assert.equal(final.values.avg,'1,94');assert.equal(final.values.editions,all.values.editions);
 const none=a.cardStageDetails({...period,rows:[rows[1]]},[],{},{},'final');assert.equal(none.values.kills,'—','missing finals are never shown as zero');});
test('table leaves room for indicators and stays inside the panel in every format',()=>{const a=api();
 for(const format of ['feed','story','square','portrait','poster','wide'])for(const style of ['classic','stats'])for(const tableRows of [1,5,10,18])for(const n of [0,4]){
  const metrics=Array.from({length:n},(_,i)=>({id:'m'+i})),x=a.cardLayout(metrics,format==='story',{format,style,tableRows});
  assert(x.tableSpace>70,[format,style,tableRows,n].join());assert(x.gridBottom>=x.gridTop-1e-6,'grid '+[format,style,tableRows,n]);assert(Math.abs(x.gridBottom+x.tableSpace-x.footTop)<1e-6);if(n)assert(x.rowH>=70,[format,style,tableRows,x.rowH].join());
 }});
test('comparison highlights the best value, lower for placements, and ignores ties and unknowns',()=>{const {compareWinners:w}=api();
 assert.deepEqual(plain(w('kills',['1.200','937','—'])),[true,false,false]);assert.deepEqual(plain(w('avg',['2,69','2,72'])),[false,true]);
 assert.deepEqual(plain(w('bestPlacement',['2º','1º','10º'])),[false,true,false]);assert.deepEqual(plain(w('evolution',['-0,20','+0,10'])),[false,true]);
 assert.deepEqual(plain(w('kills',['10','10'])),[false,false]);assert.deepEqual(plain(w('kills',['10','—'])),[false,false]);assert.deepEqual(plain(w('bestMap',['A','B'])),[false,false]);});
test('comparison fits two to four players in every format',()=>{const {compareLayout:c}=api();
 for(const format of ['feed','story','square','portrait','poster','wide'])for(const n of [2,3,4])for(const rows of [1,4,8]){
  const x=c(n,rows,format,{footer:true}),tag=[format,n,rows].join();
  assert.equal(x.photos.length,n);assert.equal(x.centers.length,n);assert(x.photos[0][3]>=x.H*.32,tag);assert(x.top+x.rowH*rows<=x.bottom-40,tag);assert(x.rowH>40,tag+' '+x.rowH);
  assert(x.centers.every(v=>v-x.valueW/2>=-1&&v+x.valueW/2<=x.W+1),tag);}});
