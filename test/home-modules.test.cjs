'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('home modules wait for the classic scripts and keep the order of the page',()=>{
 const html=read('index.html'),listed=[...html.matchAll(/data-cff-module="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(listed.length,5);
 assert.ok(!/<script type="module"[^>]+src=/.test(html),'módulo direto no HTML volta a segurar as notícias');
 for(const url of listed)assert.ok(fs.existsSync(path.join(__dirname,'..',url.split('?')[0])),url);
 const scripts=[...html.matchAll(/<script defer[^>]*src="([^"]+)"/g)].map(m=>m[1]);
 assert.match(scripts.at(-1),/^\/js\/home-modules\.js\?v=/);
 const dom=new JSDOM('<body>'+listed.map(url=>'<script type="text/plain" data-cff-module="'+url+'"></script>').join('')+'</body>',{url:'https://centralfreefire.com.br/',runScripts:'outside-only'});
 dom.window.eval(read('js/home-modules.js'));
 const loaded=[...dom.window.document.querySelectorAll('script')];
 assert.deepEqual(loaded.map(s=>[s.type,s.async,s.getAttribute('src')]),listed.map(url=>['module',false,url]));
 dom.window.close();
});
