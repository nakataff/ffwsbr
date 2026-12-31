/* Nome, link, data e colocação dos campeonatos, iguais nos perfis de equipe e de jogador. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFF_PERFIL=api})(typeof window==='object'?window:globalThis,()=>{
'use strict';
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const key=v=>plain(v).toLowerCase().replace(/[^a-z0-9]/g,'');
/* Cada campeonato tem um id só, seja qual for o nome usado na base. */
function eventId(value){
 const k=key(value).replace(/^freefireworldseries/,'ffws').replace(/^ffwsbrasil/,'ffwsbr');let m;
 if((m=k.match(/^(?:wb|ffwsbr)(20\d\d)(?:(?:s|f|split)([12]))?$/)))return 'wb-'+m[1]+(m[2]?'-s'+m[2]:'');
 if((m=k.match(/^(?:ffws)?(?:globalseries|globalfinals|mundial)(20\d\d)$/)))return 'ffws-'+m[1];
 if((m=k.match(/^ffws(2019|2021|2023|2024|2025|2026)(?:singapur[ae]|singapore|globalfinals)?$/)))return 'ffws-'+m[1]+(m[1]==='2021'?'-singapore':'');
 if((m=k.match(/^ffws2022(bangkok|sentosa)$/)))return 'ffws-2022-'+m[1];
 if((m=k.match(/^(?:ewc|esportsworldcup)(20\d\d)$/)))return 'ewc-'+m[1];
 if((m=k.match(/^(?:acessoalbff|lbffacesso)([4-9])$/)))return 'lbff-acesso-'+m[1];
 if((m=k.match(/^lbffserieb(20\d\d|[4-8])$/)))return 'lbff-serie-b-'+m[1];
 if((m=k.match(/^lbff(?:serieaetapa|seriea)?([1-9])$/)))return 'lbff-'+m[1];
 if((m=k.match(/^laff(20\d\d)s([12])/)))return 'laff-'+m[1]+'-s'+m[2];
 if((m=k.match(/^copa(?:ff|freefire)(20\d\d)$/)))return 'copa-ff-'+m[1];
 return '';
}
function eventName(value){
 const id=eventId(value),p=id.split('-');
 if(!id)return String(value??'');
 if(p[0]==='wb')return 'WB '+p[1]+(p[2]?' '+(p[1]==='2024'?p[2].replace('s','F'):p[2].toUpperCase()):'');
 if(p[0]==='ffws')return +p[1]>=2024?'FFWS Global Finals '+p[1]:'FFWS '+p[1]+(p[2]?' '+({singapore:'Singapura',bangkok:'Bangkok',sentosa:'Sentosa'})[p[2]]:'');
 if(p[1]==='acesso')return 'Acesso à LBFF '+p[2];
 if(p[1]==='serie')return 'LBFF Série B '+p[3];
 if(p[0]==='lbff')return 'LBFF '+p[1];
 if(p[0]==='copa')return 'Copa FF '+p[2];
 return p[0].toUpperCase()+' '+p[1]+(p[2]?' '+p[2].toUpperCase():'');
}
const pages={'wb-2026-s2':'/ffws-br-s2/final','wb-2026-s1':'/ffws-br-s1.html#final','ewc-2026':'/ewc-2026/#final','ffws-2026':'/ffws-global-2026/final/','laff-2026-s2':'/laff-2026-s2/#final','laff-2026-s1':'/laff-2026-s1/#final'};
const archive=new Set(['wb-2025-s2','wb-2025-s1','wb-2024','ffws-2025','ffws-2024','ffws-2023','ffws-2022-bangkok','ffws-2022-sentosa','ffws-2021-singapore','ffws-2019','lbff-9','lbff-8','lbff-7','lbff-6','lbff-5','lbff-4','lbff-3','lbff-1','lbff-serie-b-2020','lbff-acesso-4','lbff-serie-b-4','lbff-acesso-5','lbff-serie-b-5','lbff-acesso-6','lbff-serie-b-6','lbff-acesso-7','lbff-serie-b-7','lbff-acesso-8','lbff-serie-b-8','copa-ff-2026','copa-ff-2023','copa-ff-2022','copa-ff-2020']);
function eventHref(value){const id=eventId(value).replace(/^(wb-2024)-s[12]$/,'$1');return pages[id]||(archive.has(id)?'/'+id+'/':'')}
/* Só para ordenar campeonatos sem o dia registrado; esta data nunca aparece na tela. */
const order={'lbff-1':'2020-03','lbff-3':'2020-11','lbff-4':'2021-03','lbff-5':'2021-07','lbff-6':'2021-10','lbff-7':'2022-04','lbff-8':'2022-10','lbff-9':'2023-08','lbff-serie-b-2020':'2020-10-25','lbff-acesso-4':'2020-11-07','lbff-serie-b-4':'2021-03-28','lbff-acesso-5':'2021-04-03','lbff-serie-b-5':'2021-07-25','lbff-acesso-6':'2021-07-31','lbff-serie-b-6':'2021-10-23','lbff-acesso-7':'2021-11-06','lbff-serie-b-7':'2022-04-09','lbff-acesso-8':'2022-04-23','lbff-serie-b-8':'2022-10-22','ffws-2019':'2019-11','ffws-2021-singapore':'2021-05','ffws-2022-sentosa':'2022-05','ffws-2022-bangkok':'2022-11','ffws-2023':'2023-11','ffws-2024':'2024-11','ffws-2025':'2025-11','ffws-2026':'2026-11','wb-2024-s1':'2024-05','wb-2024-s2':'2024-10','wb-2024':'2024-10-31','wb-2025-s1':'2025-06','wb-2025-s2':'2025-10','wb-2026-s1':'2026-05','wb-2026-s2':'2026-10','ewc-2026':'2026-07','laff-2025-s1':'2025-06','laff-2026-s1':'2026-06','laff-2026-s2':'2026-12','copa-ff-2020':'2020-12','copa-ff-2022':'2022-12','copa-ff-2023':'2023-02','copa-ff-2026':'2026-02'};
const sortDate=(value,date)=>/^\d{4}-\d{2}/.test(date||'')?String(date):order[eventId(value)]||String(date||'');
const eventYear=(value,date)=>(String(date||'').match(/20\d\d/)||String(value||'').match(/20\d\d/)||(order[eventId(value)]||'').match(/20\d\d/)||[''])[0];
function dateLabel(value,date){return /^\d{4}-\d{2}-\d{2}$/.test(date||'')?date.split('-').reverse().join('/'):eventYear(value,date)||'—'}
const placeLabel=value=>value==null||value===''?'—':String(value).replace(/(\d+)(?:st|nd|rd|th)\b/gi,'$1º');
/* Medalha só para colocação final: "1º (classificatória)" não é título. */
function medal(value){const m=placeLabel(value).trim().match(/^([123])(?:º|°)?$/);return m?' is-p'+m[1]:''}
/* Mesmo peso para todas as edições de um campeonato; nos demais vale o da base. */
function tier(value,current=''){const id=eventId(value),family=/^lbff-(serie-b|acesso)/.test(id)?'serieb':id.split('-')[0],known={ffws:'S',ewc:'S',wb:'A',lbff:'A',serieb:'B',copa:'A',laff:'B'}[family]||(String(current||'').match(/^([SABCD])(?:-Tier)?$/i)||[])[1];return known?known.toUpperCase()+'-Tier':''}
return{tier,key,eventId,eventName,eventHref,sortDate,eventYear,dateLabel,placeLabel,medal};
});
