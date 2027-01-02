'use strict';
// Fotos da pasta "fotos novas": vão para o cadastro quando o nome do arquivo é o nick de uma pessoa só.
// Cada arquivo entra uma vez; o que for mudado depois no admin fica. Nome sem dono, ou com mais de um,
// fica pendente e aparece no resumo do admin-carreiras.
module.exports=function({sql,rows,transaction,key,canonical,snapshot,audit,photos=[]}){
 const marker=(kind,hash)=>'new-'+kind+'-'+hash,done=id=>rows('SELECT value FROM career_meta WHERE id=?',id).length>0;
 const owners=name=>[...new Set(rows('SELECT DISTINCT person AS id FROM career_aliases WHERE alias=?',key(name)).map(r=>canonical(r.id)))].filter(id=>snapshot(id));
 function apply(){
  const pending=[];
  for(const e of photos){
   const photoId=marker('photo',e.hash),thumbId=marker('thumb',e.thumbHash),first=!done(photoId);if(!first&&done(thumbId))continue;
   const people=owners(e.name);if(people.length!==1){if(first)pending.push(e.name);continue;}
   transaction(()=>{
    const before=snapshot(people[0]),data=JSON.parse(before.person.data);
    // Só a thumb mudou: troca apenas se a pessoa ainda usa esta foto.
    if((first||data.photo===e.photo)&&(data.photo!==e.photo||data.photoThumb!==e.thumb)){
     sql.exec('UPDATE career_people SET data=? WHERE id=?',JSON.stringify({...data,photo:e.photo,photoThumb:e.thumb}),people[0]);
     audit(people[0],{uid:'fotos-novas'},'newPhoto',before);
    }
    for(const id of [photoId,thumbId])sql.exec('INSERT OR REPLACE INTO career_meta VALUES(?,1)',id);
   });
  }
  return pending;
 }
 return {apply};
};
