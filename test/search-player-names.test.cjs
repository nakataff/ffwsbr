const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const index=JSON.parse(read('search-index-lite.json')),known=JSON.parse(read('player-aliases.json'));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),low=v=>v.toLowerCase().trim();
const players=index.items.filter(x=>x.type==='player');

function open(html,script,entries=()=>[]){
 const w=new JSDOM(html,{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}).window;
 w.requestIdleCallback=()=>{};w.AbortSignal=AbortSignal;w.matchMedia=()=>({matches:false,addEventListener(){}});
 w.fetch=async url=>{
  const u=String(url);
  if(u.includes('search-index-lite.json'))return {ok:true,json:async()=>index};
  if(u.includes('careers/search'))return {ok:true,json:async()=>({entries:entries(new URL(u).searchParams.get('query'))})};
  return {ok:true,json:async()=>({teams:[]})};
 };
 w.eval(read(script));w.document.dispatchEvent(new w.Event('DOMContentLoaded',{bubbles:true}));
 return w;
}
const type=(w,id,q)=>{const el=w.document.getElementById(id);el.value=q;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
const homeHtml='<input id="global-search-desktop"><div id="search-results-desktop"></div>';

test('every known alternative name is in the search index',()=>{
 for(const [name,aliases] of Object.entries(known)){
  const item=players.find(x=>low(x.title)===low(name))||players.find(x=>x.aliases.some(a=>low(a)===low(name)));
  if(!item)continue;
  for(const alias of aliases)assert(item.aliases.some(a=>low(a)===low(alias)),`${name}: ${alias}`);
 }
});

test('home search opens Butzin by any of his names, in any letter case',async()=>{
 const w=open(homeHtml,'js/search-fast.min.js');
 try{for(const q of ['BuTton','button','BUTZIN','but']){
  type(w,'global-search-desktop',q);await sleep(450);
  assert.equal(w.document.querySelector('#search-results-desktop [data-fast-id]')?.dataset.fastId,'butzin',q);
 }}finally{w.close();}
});

test('home search keeps a player found by an old name after the live answer arrives',async()=>{
 const w=open(homeHtml,'js/search-fast.min.js',()=>[{id:'erick11',name:'Erick11',kind:'player',team:'LOUD',role:'player',status:'active'}]);
 try{
  type(w,'global-search-desktop','Erick1ng');await sleep(450);
  const rows=w.document.querySelectorAll('#search-results-desktop [data-fast-id=erick11]');
  assert.equal(rows.length,1);assert.match(rows[0].textContent,/LOUD/);
 }finally{w.close();}
});

test('search on the other pages opens Butzin by any of his names',async()=>{
 const w=open('<input id="cff-public-search-input"><div id="cff-public-search-results"></div>','js/public-shell.min.js');
 try{for(const q of ['BuTton','button','BUTZIN','but']){
  type(w,'cff-public-search-input',q);await sleep(120);
  assert.equal(w.document.querySelector('#cff-public-search-results a')?.getAttribute('href'),'jogador.html?id=butzin',q);
 }}finally{w.close();}
});
