const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const code=fs.readFileSync('js/hall-fame-lite.min.js','utf8'),model=code.slice(code.indexOf('/* BEGIN HALL RELATIVE MODEL'),code.indexOf('/* END HALL RELATIVE MODEL')),api=new Function(model+'return {relativeMedian,relativeBaseline,relativeAnalysis,relativeCareer};')();
const {relativeBaseline,relativeAnalysis}=api;
test('median, weighted mean, cutoff and reference are computed without short participation bias',()=>{
 const rows=[{name:'A',k:20,q:10},{name:'B',k:5,q:5},{name:'C',k:0,q:5},{name:'D',k:100,q:1},{name:'E',k:null,q:10}];
 const b=relativeBaseline(rows,50);assert.equal(b.minimum,5);assert.equal(b.count,3);assert.equal(b.median,1);assert.equal(b.mean,1.25);assert.equal(b.top.name,'A');assert.equal(b.bottom.name,'C');
 const a=relativeAnalysis(rows[0],b,{median:1.5});assert.equal(a.index,200);assert.equal(a.projected,3);assert.equal(a.expected,10);assert.equal(a.surplus,10);assert.equal(a.rank,1);assert.equal(a.topGap,0);assert.equal(a.bottomGap,2);assert.equal(a.range,100);
 const d=relativeAnalysis(rows[3],b,b);assert.equal(d.qualified,false);assert.equal(d.rank,null);assert.equal(d.topGap,null);assert.equal(d.bottomGap,null);
});
test('ties use competition ranks and midpoint percentile; flat distribution and zero denominator remain undefined',()=>{
 const rows=[{name:'A',k:5,q:5},{name:'B',k:10,q:10}],b=relativeBaseline(rows,50),a=relativeAnalysis(rows[0],b,b);assert.equal(a.rank,1);assert.equal(a.pct,50);assert.equal(a.range,null);
 const zero=relativeBaseline([{name:'Z',k:0,q:10}],50),z=relativeAnalysis({k:0,q:10},zero,zero);assert.equal(z.index,null);assert.equal(z.projected,null);assert.equal(z.topGap,0);assert.equal(z.topPct,null);
 assert.equal(relativeAnalysis({k:null,q:10},b,b).rate,null);assert.equal(relativeBaseline([],50).median,null);
});
test('actual archive: LBFF 1 vs WB 2026 S2 context and TATU13 LBFF 8 projection',()=>{
 const h=JSON.parse(fs.readFileSync('lbffData.json')),c=JSON.parse(fs.readFileSync('ffws-br-2026-s2/hall-player-stats.json')),rows=ed=>Object.entries(h).flatMap(([name,e])=>e[ed]?[{name,...e[ed]}]:[]);
 const early=relativeBaseline(rows('LBFF 1')),late=relativeBaseline(Object.values(c.players).map(r=>({name:r.name,k:r.kills,q:r.matches}))),b=relativeBaseline(rows('LBFF 8'));
 assert.equal(early.minimum,42);assert.equal(early.count,48);assert.equal(late.minimum,61);assert.equal(late.count,56);
 assert.equal(early.median.toFixed(2),'0.84');assert.equal(late.median.toFixed(2),'1.62');
 const a=relativeAnalysis(h.TATU13['LBFF 8'],b,late);assert.equal(a.rate,1.375);assert(a.projected>2.2&&a.projected<2.4);assert(a.rank>0);
});
test('comparators and cards include split positions and contextual presets',()=>{
 const studio=fs.readFileSync('js/hall-card-studio.js','utf8'),html=fs.readFileSync('index.html','utf8');assert(html.indexOf('id="hall-edition-context"')<html.indexOf('id="hist-comp-p1"'));
 assert(code.includes("cardRegister('edition-context'"));assert(code.includes('compareRelativePanel(root,p1,p2,e1,e2,a,b,limit)'));assert(studio.includes('data-analysis-preset'));assert(studio.includes("c.better==='lower'?Math.min"));
});

test('career correction weights every eligible drop and excludes short splits',()=>{const a=api.relativeCareer([{k:20,q:10,pivot:1,minimum:5},{k:60,q:30,pivot:2,minimum:15},{k:100,q:1,pivot:1,minimum:5}]);assert.equal(a.k,180);assert.equal(a.q,41);assert.equal(a.eligibleK,80);assert.equal(a.eligibleQ,40);assert.equal(a.eligibleCount,2);assert.equal(a.index,125);assert.equal(a.expected,70);assert.equal(a.surplus,10);assert.equal(api.relativeCareer([{k:2,q:1,pivot:1,minimum:5}]).index,null);});

test('general ranking is default and minimum edition filter reranks before searching',()=>{const start=code.indexOf('function relativeRankWithMinimum('),end=code.indexOf('function relativeRankedRows(',start),rank=new Function(code.slice(start,end)+'return relativeRankWithMinimum;')();const rows=[{name:'A',index:200,editions:1},{name:'B',index:180,editions:3},{name:'C',index:180,editions:2},{name:'D',index:150,editions:4}];const out=rank(rows,2);assert.equal(out.map(r=>r.name+':'+r.rank).join(','),'B:1,C:1,D:3');assert(code.includes("scope:'career',page:0"));assert(code.includes("data-rel-mode"));assert(code.includes("relativeRankedRows().filter"));});
