const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers');
function open(){const db=new DatabaseSync(':memory:'),sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 return {db,make:newPhotos=>C.create({sql,newPhotos,transaction:fn=>fn(),now:()=>Date.parse('2027-01-02T12:30:00Z')})};}
const entry=(name,hash='a',thumbHash='b')=>({name,hash:name+hash,thumbHash:name+thumbHash,photo:'/fotos novas/'+name+'.webp',thumb:'/fotos novas/'+name+' thumb.webp'});
const admin={uid:'admin',admin:true},summary=core=>core.admin(admin,{operation:'summary'}),read=(core,id)=>core.publicRead('person',{id}).person;
test('a new photo reaches the one person with that nick, once, and later admin changes stay',async()=>{
 const x=open();try{
  let core=x.make([entry('guifox'),entry('ninguem-tem-este-nick')]),p=read(core,'guifox');
  assert.equal(p.photo,'/fotos novas/guifox.webp');assert.equal(p.photoThumb,'/fotos novas/guifox thumb.webp');
  assert.deepEqual((await summary(core)).photosWithoutOwner,['ninguem-tem-este-nick']);
  await core.admin(admin,{operation:'savePerson',nonce:crypto.randomUUID(),personId:p.id,revision:p.revision,name:p.name,kind:p.kind,availability:p.availability,aliases:p.aliases,photo:'https://example.com/outra.webp'});
  core=x.make([entry('guifox','a','nova-thumb')]);assert.equal(read(core,'guifox').photo,'https://example.com/outra.webp');
  core=x.make([entry('guifox','foto-trocada')]);assert.equal(read(core,'guifox').photo,'/fotos novas/guifox.webp');
  const revision=read(core,'guifox').revision;assert.equal(read(x.make([entry('guifox','foto-trocada')]),'guifox').revision,revision);
 }finally{x.db.close();}
});
test('a nick shared by two people stays pending',async()=>{
 const x=open();try{
  x.make([]).publicRead('photos',{});x.db.exec("INSERT OR IGNORE INTO career_aliases VALUES('nickrepetido','yago'),('nickrepetido','rojao')");
  const core=x.make([entry('nickrepetido')]);assert.deepEqual((await summary(core)).photosWithoutOwner,['nickrepetido']);assert.notEqual(read(core,'yago').photo,'/fotos novas/nickrepetido.webp');
 }finally{x.db.close();}
});
