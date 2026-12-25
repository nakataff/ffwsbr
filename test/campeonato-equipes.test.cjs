const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),{execFileSync}=require('child_process'),{JSDOM}=require('jsdom');
const read=p=>fs.readFileSync(p,'utf8');
async function page(){
  const dom=new JSDOM('<main></main>',{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}),w=dom.window;
  w.fetch=async url=>{const text=read(new URL(String(url),w.location.href).pathname.slice(1));return {ok:true,json:async()=>JSON.parse(text)};};
  w.eval(read('js/player-photo-resolver.min.js'));w.eval(read('js/campeonato-equipes.js'));await w.CFFElencos.ready();
  return w;
}
test('arquivos gerados estão atualizados',()=>{
  for(const f of ['scripts/build-fotos-mundial.cjs','scripts/build-abates-edicoes.cjs'])execFileSync(process.execPath,[f,'--check']);
});
test('WB 2025 S1 tem o ranking de abates com equipe',()=>{
  const {rows}=JSON.parse(read('novos-torneios/abates/wb-2025-s1.json'));
  assert.equal(rows.length,73);assert.deepEqual(rows[0],[1,'MT7','MT7','FLUXO W7M',257,104,2.47]);
  assert.equal(rows.filter(r=>!r[3]).length,1);
});
test('a foto acompanha o jogador e não vai para homônimos',async()=>{
  const {photo}=(await page()).CFFElencos;
  assert.equal(photo({name:'Yago',country:'br'},'LOUD'),'/player-photos/s2/yago.webp');
  assert.equal(photo({name:'JOENA',country:'th'},'EVOS Phoenix'),'/ffws-global-2026/photos/160/bru-joena.webp');
  assert.equal(photo({name:'PETER',country:'th'},'Team Falcons'),'/silhueta.webp');
  assert.equal(photo({name:'Biel7',country:'br'},'XIS'),'/silhueta.webp');
  assert.equal(photo({name:'Rush',country:'br'},'TSM'),'/silhueta.webp');
  assert.equal(photo({name:'Yago',country:'br',homonym:true},'LOUD'),'/silhueta.webp');
});
test('titular e destaque só aparecem com números da edição',async()=>{
  const w=await page(),p=(name,kills,matches)=>({name,kills,matches}),show=players=>{w.document.querySelector('main').innerHTML=w.CFFElencos.grid([{name:'<Time>',players}],{ctx:'x'});return w.document.querySelector('.elenco-card');};
  let card=show([p('A',5,10),p('B',9,10),p('C',1,10),p('D',2,10),p('E',3,2)]);
  assert(card.textContent.includes('4 titulares • 1 reserva'));assert.equal(card.querySelectorAll('.elenco-destaque').length,1);
  assert(card.querySelector('.elenco-destaque').closest('.elenco-jogador').textContent.includes('B'));assert.equal(card.querySelector('.reserva strong').textContent,'E');
  let opened;w.CFFElencos.on('x',{player:(n,t)=>opened=[n,t]});card.querySelector('.elenco-jogador').click();assert.deepEqual(opened,['B','<Time>']);
  card=show([p('A'),p('B')]);assert(card.textContent.includes('2 jogadores'));assert(!/Titular|Reserva|Destaque/.test(card.textContent));
});
