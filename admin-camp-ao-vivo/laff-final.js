(function(){
 'use strict';
 const button=document.getElementById('cff-load-laff-final'),status=document.getElementById('cff-laff-status');
 const key='cff_laff_previous_camp_v1',recover=document.getElementById('cff-laff-recover');
 function update(){try{recover.hidden=!localStorage.getItem(key)}catch{}}
 update();
 recover.onclick=()=>{
   const url=URL.createObjectURL(new Blob([localStorage.getItem(key)],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download='camp-anterior-laff.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
 button.onclick=async()=>{
   if(!window.__CFF_CAMP_READY__||!window.CFF_CAMP?.applyBackupText){status.textContent='Aguarde o painel carregar e tente novamente.';return}
   button.disabled=true;
   try{
     const res=await fetch('/admin-camp-ao-vivo/data/laff-s2-final-dia1.json?v=20261220-1',{cache:'no-store'});
     if(!res.ok)throw Error('Não foi possível obter a tabela.');
     const data=await res.json();
     if(data.selectedTeams.length!==12||data.drops.length!==7)throw Error('Tabela incompleta.');
     const current=window.collectBackupData(true);
     
     if(current.selectedTeams?.length){
       if(!confirm('Carregar as seis quedas de 19/12 e substituir o camp aberto? A continuação após a queda 6 será removida do editor. Uma cópia local será salva.'))return;
       const raw=JSON.stringify(current);
       if(localStorage.getItem(key)){
         const url=URL.createObjectURL(new Blob([localStorage.getItem(key)],{type:'application/json'}));
         const a=document.createElement('a');a.href=url;a.download='backup-anterior-laff.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
       }
       localStorage.setItem(key,raw);update()
     }
     await window.CFF_CAMP.applyBackupText(JSON.stringify(data),'LAFF 2026 S2',false);
     const select=document.getElementById('drop-num');
     if(select&&Array.from(select.options).some(o=>o.value==='7')){
       select.value='7';window.loadDropData();
     }
     const check=window.collectBackupData(true);
     if(check.config.tournamentName!==data.config.tournamentName||!data.selectedTeams.every(c=>data.drops.slice(0,6).every((d,i)=>Number(check.drops[i]?.points?.[c])===d.points[c]&&Number(check.drops[i]?.kills?.[c])===d.kills[c])))throw Error('Confira a importação antes de lançar a próxima queda.');
     window.autoSave?.(true);status.textContent='LAFF carregada · 6 quedas concluídas · Champion Point 160';
   }catch(e){status.textContent=e.message}
   finally{button.disabled=false}
 };
})();