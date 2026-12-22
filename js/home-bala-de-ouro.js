/* Home: abas "Campeões do ano" e "Bala de Ouro". A aba da premiação só aparece depois que o admin mostra os
 * indicados; a cédula (JS, CSS e lista) só é baixada quando alguém abre a aba. */
(()=>{'use strict';
const home=document.getElementById('home'),tabs=document.getElementById('home-awards-tabs');if(!home||!tabs)return;
const API='https://cff-instagram-community.nakataffb4.workers.dev/api/bala-de-ouro?resumo=1',CACHE='cff-bala-resumo',MAX_AGE=10*60_000,VERSION='20261222-v2';
const buttons=[...tabs.querySelectorAll('[role=tab]')],panel=button=>document.getElementById(button.getAttribute('aria-controls')),badge=tabs.querySelector('[data-bala-badge]');
let busy=false,checked=false,loaded=false;

function ballot(){
 if(loaded)return;loaded=true;
 const css=document.createElement('link');css.rel='stylesheet';css.href='/css/bala-de-ouro.css?v='+VERSION;
 const start=()=>{const js=document.createElement('script');js.src='/js/bala-de-ouro.js?v='+VERSION;js.onerror=()=>{loaded=false;document.getElementById('bala-de-ouro').innerHTML='<p><a href="/bala-de-ouro/">Abrir a página de votação</a></p>';};document.body.append(js);};
 css.onload=css.onerror=start;document.head.append(css);
}
function select(button,focus=false){
 for(const item of buttons){const on=item===button;item.classList.toggle('is-active',on);item.setAttribute('aria-selected',on);item.tabIndex=on?0:-1;panel(item).hidden=!on;}
 if(button.id==='home-bala-tab')ballot();
 if(focus)button.focus();
}
function reveal({phase,opensAt,closesAt}){
 if(!phase||phase==='hidden')return;
 // O resumo pode ter alguns minutos: a etapa é recalculada pelas datas.
 const now=Date.now(),step=phase==='published'?phase:now<opensAt?'scheduled':now<closesAt?'open':'closed';
 badge.textContent={scheduled:new Date(opensAt).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit'}),open:'VOTE',closed:'ENCERRADA',published:'RESULTADO'}[step];
 tabs.hidden=false;
}
async function check(){
 if(checked||busy||!home.classList.contains('active'))return;
 busy=true;
 try{
  let kept=null;try{kept=JSON.parse(localStorage.getItem(CACHE));}catch{}
  if(!(kept&&Date.now()-kept.at<MAX_AGE&&kept.at<=Date.now())){
   const response=await fetch(API,{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('HTTP '+response.status);
   kept={at:Date.now(),data:await response.json()};
   try{localStorage.setItem(CACHE,JSON.stringify(kept));}catch{}
  }
  checked=true;reveal(kept.data);
 }catch{/* Sem resposta, a home continua só com os campeões. */}
 finally{busy=false;}
}
tabs.addEventListener('click',event=>{const button=event.target.closest('[role=tab]');if(button)select(button);});
tabs.addEventListener('keydown',event=>{
 const move={ArrowRight:1,ArrowLeft:-1}[event.key];if(!move)return;
 event.preventDefault();const at=buttons.indexOf(document.activeElement);select(buttons[(at+move+buttons.length)%buttons.length],true);
});
new MutationObserver(check).observe(home,{attributes:true,attributeFilter:['class']});check();
})();
