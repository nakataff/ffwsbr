'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process'),{JSDOM}=require('jsdom');
const read=p=>fs.readFileSync(p,'utf8');
const editions=(()=>{const c={window:{}};vm.runInNewContext(read('js/campeonatos-dados.js'),c);return c.window.CFF_CAMPEONATOS_DADOS;})();
const tick=()=>new Promise(r=>setTimeout(r,20));
async function open(id,hash=''){
  const dom=new JSDOM(read(id+'/index.html').replace(/<script[^>]*>[\s\S]*?<\/script>/g,''),{url:'https://centralfreefire.com.br/'+id+'/'+hash,runScripts:'outside-only'}),w=dom.window;
  w.fetch=async url=>{const file=decodeURI(String(url).replace(/^https:\/\/centralfreefire\.com\.br/,'').replace(/^\//,'').split('?')[0]);const ok=!/^https?:/.test(file)&&fs.existsSync(file);return {ok,json:async()=>JSON.parse(read(file)),text:async()=>ok?read(file):''};};
  // jsdom não importa módulos: o link da equipe usa o endereço padrão.
  for(const file of ['js/campeonatos-dados.js','js/campeonato-topo.js','js/campeonato-equipes.js','js/mvp-ranking.js'])w.eval(read(file));
  w.eval(read('js/torneio.js').replace("import('/js/team-routes.mjs?v=20261018-career-organized-v1').catch(()=>null)",'null'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  for(let i=0;i<40&&!w.document.querySelector('.page.active:not([aria-busy]) :is(table,.elenco-grade,.s1fix-panel)');i++)await tick();
  return w;
}
const active=w=>w.document.querySelector('.page.active');
test('as páginas publicadas saem do modelo único',()=>{execFileSync('node',['scripts/build-paginas-torneios.cjs','--check']);});
test('todo torneio de arquivo abre as próprias abas sem erro',async()=>{
  for(const [id,e] of Object.entries(editions).filter(([id,e])=>e.tabs&&id!=='wb-2025-s2'))for(const [label,key] of e.tabs){
    const w=await open(id,'#'+key);
    assert.equal(active(w).id,key,id);assert.equal(w.document.querySelector('.s1fix-error'),null,id+' '+label);
    assert.equal(w.document.querySelector('.camp-abas [aria-current]').textContent,label);assert.doesNotMatch(active(w).textContent,/undefined|NaN|\[object/,id+' '+label);w.close();
  }
});
test('Ranking MVP da LBFF 9 filtra por equipe e ordena, sem colunas inexistentes',async()=>{
  const w=await open('lbff-9','#mvp'),d=w.document,page=active(w);
  assert.deepEqual([...page.querySelectorAll('[data-mvp-filter]')].map(b=>b.dataset.mvpFilter),['team']);
  assert.equal(page.querySelector('.ffws-s2-badge').textContent,'100 jogadores');assert.doesNotMatch(page.textContent,/Dano|Assistências/);
  assert.equal(page.querySelector('tbody a').textContent,'Yago');
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  page.querySelector('[data-mvp-filter=team]').click();
  [...page.querySelectorAll('.cff-mvp-filter-options label')].find(l=>l.textContent.trim()==='LOUD').querySelector('input').checked=true;
  page.querySelector('dialog form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.deepEqual([...new Set([...page.querySelectorAll('.ffws-s2-team-name')].map(n=>n.textContent))],['LOUD']);assert(d);w.close();
});
test('etapas somadas da Copa FF 2026 e da WB 2024 fecham com o total',async()=>{
  for(const [id,first,kills] of [['copa-ff-2026','Lc777','82'],['wb-2024','Yago','441']]){
    const w=await open(id,'#mvp'),cells=active(w).querySelectorAll('.ffws-s2-mvp-main-row')[0].cells;
    assert.equal(cells[1].textContent,first);assert.equal(cells[3].textContent,kills);assert(active(w).querySelector('[data-mvp-filter=stage]'));w.close();
  }
});
test('os filtros da final recalculam pontos e a campeã fica em primeiro',async()=>{
  const w=await open('ffws-2024','#final'),page=active(w);
  assert.match(page.querySelector('.s1fix-champion-row').textContent,/Fluxo/);
  const select=page.querySelector('[data-tn-filtro=queda]');select.value='6';select.dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.match(page.querySelector('tbody tr').textContent,/Fluxo/);assert.equal(page.querySelector('tbody .s1fix-points').textContent,'29');assert.equal(page.querySelector('.s1fix-champion-row'),null);w.close();
});
test('totais publicados batem com a soma das quedas ou dos dias',()=>{
  for(const id of Object.keys(editions).filter(id=>editions[id].tabs)){
    const f=JSON.parse(read('novos-torneios/'+id+'.json')).final;if(!f?.cols.includes('matches'))continue;
    const at=n=>f.cols.indexOf(n);
    for(const r of f.rows){const sum=r[at('matches')].reduce((n,m)=>n+(+m.at(-1)||0),0)+(at('headstart')<0?0:+r[at('headstart')]||0);assert(Math.abs(sum-r[at('total')])<=1,id+' '+r[at('team')]+' '+sum+' x '+r[at('total')]);}
  }
});
test('links antigos levam à página do torneio na mesma aba',()=>{
  const go=(search,hash)=>{let to='';vm.runInNewContext(read('js/root-page-redirects.js'),{URLSearchParams,window:{addEventListener(){}},location:{pathname:'/index.html',search,hash,replace:x=>{to=x;}}});return to;};
  assert.equal(go('?torneio=lbff-9','#outros-torneios'),'/lbff-9/');assert.equal(go('?torneio=lbff-9&aba=players','#outros-torneios'),'/lbff-9/#mvp');
  assert.equal(go('','#ewc-final'),'/ewc-2026/#final');assert.equal(go('','#ffws-br-2025-s2-stats'),'/wb-2025-s2/#stats');
  assert.equal(go('?amador=abc','#outros-torneios'),'');assert.equal(go('','#outros-torneios'),'');assert.equal(go('?torneio=<x>','#outros-torneios'),'');
  for(const id of Object.keys(editions).filter(id=>editions[id].tabs))assert.equal(go('?torneio='+id,''),'/'+id+'/');
});
test('Série B da LBFF fecha com a fonte e só liga perfis conferidos',async()=>{
  execFileSync('python3',['scripts/build-lbff-serie-b.py','--check']);
  const data=JSON.parse(read('novos-torneios/lbff-serie-b-2020.json')),total=data.final.cols.indexOf('total');
  assert.deepEqual(data.final.rows.map(r=>r[total]),[273,236,235,219,218,174,172,171,162,161,145,127]);
  const w=await open('lbff-serie-b-2020','#equipes'),page=active(w);
  assert.equal(page.querySelectorAll('.elenco-card').length,36);
  assert.deepEqual([...page.querySelectorAll('a.elenco-jogador')].map(a=>a.getAttribute('href').split('=')[1]).sort(),data.teams.items.flatMap(t=>t.p.map(p=>p.personId).filter(Boolean)).sort());w.close();
  const index=JSON.parse(read('novos-torneios/index.json'));assert(!index.files.some(f=>/serie-b/.test(f)));
  assert(!read('novos-torneios/'+index.radarFile).includes('serie-b'));
});
test('Acesso à LBFF 4 mostra quem subiu, sem campeão nem título',async()=>{
  const data=JSON.parse(read('novos-torneios/lbff-acesso-4.json')),total=data.final.cols.indexOf('total');
  assert.deepEqual(data.final.rows.map(r=>r[total]),[190,184,153,139,124,118,114,107,107,82,78,66]);
  const w=await open('lbff-acesso-4','#final'),text=active(w).textContent;
  assert(!/CAMPEÃ|campeão/i.test(text));assert(text.includes('1º–4º • Série A da LBFF 4'));w.close();
  const titles=JSON.parse(read('player-data/titles-local.json'));assert(![...titles.collective,...titles.individual].some(t=>/Acesso/.test(t.event)));
  const P=require('../js/perfil-competicoes.js');assert.equal(P.eventHref(data.name),'/lbff-acesso-4/');assert.equal(P.eventName(data.name),data.name);assert.equal(P.tier(data.name),'B-Tier');
});
test('Séries B da LBFF 4 à 8 e Acessos seguem os destinos e os totais da fonte',async()=>{
  const P=require('../js/perfil-competicoes.js'),load=id=>JSON.parse(read('novos-torneios/'+id+'.json'));
  const expected={'lbff-serie-b-4':['TEAM SOLID',84,36],'lbff-acesso-5':['INTZ',91,12],'lbff-serie-b-5':['W7M ESPORTS',109,36],'lbff-acesso-6':['SANTOS REAL',104,12],'lbff-serie-b-6':['VASCO ESPORTS',109,36],
    'lbff-acesso-7':['GOD E-SPORTS',140,12],'lbff-serie-b-7':['PAIN GAMING',120,36],'lbff-acesso-8':['TSM',115,12],'lbff-serie-b-8':['MIBR',117,36]};
  for(const [id,[team,points,count]] of Object.entries(expected)){
    const d=load(id),row=d.final.rows[0],at=name=>row[d.final.cols.indexOf(name)];
    assert.deepEqual([at('team'),at('total'),d.teams.items.length,d.final.rows.length],[team,points,count,12],id);
    assert.equal(P.eventHref(d.name),'/'+id+'/');assert.equal(P.eventName(d.name),d.name);assert.equal(P.tier(d.name),'B-Tier');
    // Quem sobe por cada edição da Série B é quem aparece no Acesso seguinte.
    if(id.startsWith('lbff-serie-b')&&id!=='lbff-serie-b-8'){
      const n=+id.at(-1),names=load('lbff-acesso-'+(n+1)).teams.items.map(t=>t.n),from=n===7?1:2;
      assert.equal(d.final.rows.slice(from,from+8).filter(r=>names.includes(r[1])).length,8,id);
    }
  }
  const last=load('lbff-serie-b-8');assert(!last.slotRules.some(r=>/^final/.test(r)));assert(!P.eventHref('Acesso à LBFF 9'));
  const w=await open('lbff-serie-b-7','#final'),text=active(w).textContent;assert(text.includes('1º • Série A da LBFF 8'));assert(!active(w).querySelector('[data-tn-filtro="rodada"]'));w.close();
});
