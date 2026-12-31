'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('each season tab gets its own title and canonical, and the home gets its own back',()=>{
 const canonical={href:'https://centralfreefire.com.br/',getAttribute(){return this.href;},setAttribute(_,value){this.href=value;}};
 const document={title:'Central Free Fire | Home',querySelector:()=>canonical},window={};
 vm.runInNewContext(read('js/season-routes.js'),{window,document,location:{search:'',pathname:'/',hash:''},URLSearchParams});
 const routes=window.CFF_SEASON_ROUTES;
 routes.applyHead('ffws-br-s2-mvp');
 assert.equal(document.title,'Ranking MVP · WB 2026 S2 | Central Free Fire');
 assert.equal(canonical.href,'https://centralfreefire.com.br/ffws-br-s2/mvp');
 routes.applyHead('ffws-global-2026-segunda-fase');
 assert.equal(document.title,'Knockout • Fase 2 · FFWS Global Finals 2026 | Central Free Fire');
 routes.applyHead('home');
 assert.equal(document.title,'Central Free Fire | Home');
 assert.equal(canonical.href,'https://centralfreefire.com.br/');
 for(const prefix of ['ffws-br-s2','ffws-global-2026'])for(const tab of fs.readdirSync(path.join(__dirname,'..',prefix))){
  const file=prefix+'/'+tab+'/index.html',title=routes.titleForPage(prefix+'-'+tab);
  if(title&&fs.existsSync(path.join(__dirname,'..',file))&&read(file).includes("location.replace('/index.html"))assert.ok(read(file).includes('<title>'+title+'</title>'),file);
 }
});

test('small photos point to an existing thumbnail and other addresses stay as they are',()=>{
 const window={};vm.runInNewContext(read('js/player-photo-resolver.min.js'),{window,fetch(){}});
 const thumb=window.cffPhotoThumb;
 for(const file of fs.readdirSync(path.join(__dirname,'../player-photos/s2')))assert.ok(fs.existsSync(path.join(__dirname,'..',thumb('player-photos/s2/'+file))),file);
 assert.equal(thumb('/player-photos/s2/a.webp'),'/player-photos/thumbs/a.webp');
 assert.equal(thumb('yago.webp'),'player-photos/thumbs/raiz/yago.webp');
 assert.ok(fs.existsSync(path.join(__dirname,'..',thumb('yago.webp'))));
 assert.equal(thumb('silhueta.webp'),'silhueta.webp');
 assert.equal(thumb('https://i.postimg.cc/a/b.webp'),'https://i.postimg.cc/a/b.webp');
 const base='https://res.cloudinary.com/demo/image/upload/';
 assert.equal(thumb(base+'f_auto,q_auto:good,c_limit,w_1600/v1/foto.webp'),base+'f_auto,q_auto:good,c_limit,w_400/v1/foto.webp');
 assert.equal(thumb(base+'v2/circulo.webp#circulo=1'),base+'v2/circulo.webp#circulo=1');
});
