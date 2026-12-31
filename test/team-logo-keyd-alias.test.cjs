'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const base=path.resolve(__dirname,'..');
const map=JSON.parse(fs.readFileSync(path.join(base,'team-data/logo-map.json'),'utf8'));
const script=fs.readFileSync(path.join(base,'js/team-logo-resolver.min.js'),'utf8');

test('Keyd, Keyd Stars e Vivo Keyd usam o arquivo de escudo existente',async()=>{
  assert.ok(fs.existsSync(path.join(base,'keyd.webp')),'keyd.webp precisa existir');
  assert.equal(map.logos['VIVO KEYD'],'keyd.webp');
  for(const key of ['KEYD','KEYD STARS','VK','VIVO KEYD STARS']){assert.equal(map.logos[key],undefined,'não alterar nomes de equipes históricas');assert.equal(map.aliases[key],undefined,'não adicionar alias de identidade');}

  const handlers={};
  const window={
    cffCareerTeamIdentity:()=>({logo:'escudo.webp'}),
    cffFindLiveTeamLogo:()=> 'escudo.webp'
  };
  const context={
    window,
    document:{addEventListener:(type,listener)=>{handlers[type]=listener}},
    fetch:async(url)=>{assert.match(String(url),/team-data\/logo-map\.json\?v=/);return{ok:true,json:async()=>map}},
    Promise,
  };
  vm.runInNewContext(script,context,{filename:'js/team-logo-resolver.min.js'});
  await window.cffLoadTeamLogoMap();
  for(const name of ['Keyd','Keyd Stars','Vivo Keyd','VK','Vivo Keyd Stars']){
    assert.equal(window.cffFindTeamLogo(name),'keyd.webp',name);
    assert.equal(window.cffResolveTeamLogo(name,'escudo.webp'),'keyd.webp',name);
  }
  // Escudos específicos da era/organização continuam com precedência.
  window.cffCareerTeamIdentity=()=>({logo:'especial.webp'});
  assert.equal(window.cffResolveTeamLogo('Keyd Stars','escudo.webp'),'especial.webp');
  assert.equal(window.cffResolveTeamLogo('Keyd Stars','logo-manual.webp'),'especial.webp');

  let src='escudo.webp';
  const img={
    tagName:'IMG',
    dataset:{teamLogo:'Keyd Stars'},
    getAttribute:key=>key==='src'?src:null,
    set src(value){src=value}
  };
  handlers.error({target:img});
  assert.equal(src,'keyd.webp','o fallback de imagens deve tentar a logo cadastrada');
});

test('perfil do jogador invalida o cache do resolvedor de escudos',()=>{
  const page=fs.readFileSync(path.join(base,'jogador.html'),'utf8');
  const version=script.match(/const V='([\w-]+)'/)[1];
  assert(page.includes('team-logo-resolver.min.js?v='+version));
});
test('escudo trocado no repositório vence o link antigo da planilha, e um link novo da planilha continua valendo',async()=>{
  const sheet=fs.readFileSync(path.join(base,'js/year-ranking-logo-sheet.js'),'utf8'),map=JSON.parse(fs.readFileSync(path.join(base,'team-data/logo-map.json'),'utf8'));
  const run=async real=>{const window={addEventListener(){},CFF_CONFIG:{sheets:{logosEquipes:'sheet'}}},document={documentElement:{},readyState:'complete',addEventListener(){},dispatchEvent(){},querySelectorAll:()=>[]};
    const fetch=async u=>u.startsWith('sheet')?{ok:true,text:async()=>'EQUIPE\tLOGO\nREAL E-SPORTS\t'+real}:{ok:true,json:async()=>map};
    new Function('window','document','fetch','MutationObserver','CustomEvent',sheet.replace(/import\([^)]*\)\.catch\(\(\)=>\{\}\);/g,''))(window,document,fetch,class{observe(){}},class{});
    await window.cffReloadYearSheetLogos();return window.cffFindLiveTeamLogo('REAL E-SPORTS');};
  const [[old,now]]=Object.entries(map.replaced);assert.equal(await run(old),now);assert.equal(await run('https://exemplo.com/outra.webp'),'https://exemplo.com/outra.webp');
});
