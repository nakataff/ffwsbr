/* Carrega por último os módulos da home (conta, chat, carreiras, votos).
   Como <script type="module"> no HTML, eles seguravam as notícias e o resto da página até o
   Firebase responder. A lista fica nas tags <script type="text/plain" data-cff-module> do index.html. */
(()=>{
  'use strict';
  document.querySelectorAll('script[data-cff-module]').forEach(tag=>{
    const script=document.createElement('script');
    script.type='module';script.async=false; // roda na ordem do HTML
    script.src=tag.dataset.cffModule;tag.replaceWith(script);
  });
})();
