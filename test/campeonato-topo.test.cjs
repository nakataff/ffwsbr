'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),{JSDOM}=require('jsdom');
const read=p=>fs.readFileSync(p,'utf8');
function open(url,body,page){
  const dom=new JSDOM(body,{url:'https://centralfreefire.com.br'+url,runScripts:'outside-only'}),w=dom.window;
  w.eval(read('js/campeonatos-dados.js'));w.eval(read('js/campeonato-topo.js'));w.CFFCampeonato.update(page);return w.document;
}
const tabs=d=>[...d.querySelectorAll('.camp-abas a')].map(a=>a.textContent);
test('pódios publicados correspondem aos resultados de cada torneio',()=>{execFileSync('node',['scripts/build-campeonatos.cjs','--check']);});
test('LAFF S1 e S2 têm as mesmas abas e a edição aberta marcada',()=>{
  const body='<main><section data-camp-topo></section></main>',one=open('/laff-2026-s1/',body,'laff-mvp'),two=open('/laff-2026-s2/',body,'laff-mvp');
  assert.deepEqual(tabs(one),tabs(two));assert.equal(two.querySelector('.camp-p1 strong').textContent,'LOOPS');
  assert.equal(one.querySelector('.camp-edicoes [aria-current]').textContent,'2026 S1');assert.equal(two.querySelector('.camp-abas [aria-current]').textContent,'Ranking MVP');
});
test('o topo aparece só em campeonatos e respeita as fases de cada um',()=>{
  const body='<main id="main-content"><div class="container"></div></main>';
  const own='<body data-cff-torneio="ewc-2026"><main><section data-camp-topo></section></main></body>';
  assert.deepEqual(tabs(open('/ewc-2026/',own,'final')).slice(0,3),['Fase de grupos','Repescagem','Final']);
  assert(tabs(open('/index.html',body,'ffws-global-2026-final')).includes('Repescagem'));
  const home=open('/index.html',body,'home');assert.equal(home.querySelector('.camp-topo'),null);assert(!home.body.classList.contains('camp-ativo'));
});
test('WB e LBFF formam uma sequência única, com a LBFF 9 logo depois da WB 2024',()=>{
  const body='<main id="main-content"><div class="container"></div></main>',own='<body data-cff-torneio="lbff-9"><main><section data-camp-topo></section></main></body>';
  const wb=open('/index.html',body,'ffws-br-s2-final'),lbff=open('/lbff-9/',own,'mvp');
  const list=d=>[...d.querySelectorAll('.camp-edicoes a')].map(a=>a.textContent);
  assert.deepEqual(list(wb),list(lbff));assert.equal(list(wb)[list(wb).indexOf('WB 2024')+1],'LBFF 9');
  assert.equal(lbff.querySelector('.camp-titulo').textContent,'LBFF 9');assert.match(lbff.querySelector('.camp-logo').src,/lbff\.webp$/);
});
