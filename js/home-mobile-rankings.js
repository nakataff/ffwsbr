(()=>{
  'use strict';
  // No celular, os destaques do torneio e o cenário do ano ficam recolhidos.
  function init(){
    const home=document.getElementById('home');
    const selection=home?.querySelector('#home-tournament-selection-panel');
    const toggle=document.getElementById('home-rankings-mobile-toggle');
    const center=home?.querySelector('.home-center-column');
    const scenario=document.getElementById('home-scenario-mobile-toggle');
    if(!selection||!toggle||!center||!scenario)return;

    const action=toggle.querySelector('[data-home-rankings-action]');
    const scenarioAction=scenario.querySelector('[data-home-scenario-action]');
    const media=window.matchMedia('(max-width: 620px)');

    function updateTournament(expanded){
      selection.classList.toggle('is-rankings-expanded',expanded);
      toggle.setAttribute('aria-expanded',String(expanded));
      if(action)action.textContent=expanded?'OCULTAR DESTAQUES':'VER DESTAQUES';
    }
    function updateScenario(expanded){
      center.classList.toggle('is-scenario-expanded',expanded);
      scenario.setAttribute('aria-expanded',String(expanded));
      if(scenarioAction)scenarioAction.textContent=expanded?'OCULTAR CENÁRIO':'VER CENÁRIO';
    }
    updateTournament(false);
    updateScenario(false);
    center.classList.add('home-scenario-ready');
    selection.classList.add('home-rankings-ready');
    toggle.addEventListener('click',()=>updateTournament(toggle.getAttribute('aria-expanded')!=='true'));
    scenario.addEventListener('click',()=>updateScenario(scenario.getAttribute('aria-expanded')!=='true'));
    const onViewportChange=()=>{updateTournament(false);updateScenario(false);};
    if(media.addEventListener)media.addEventListener('change',onViewportChange);
    else if(media.addListener)media.addListener(onViewportChange);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
