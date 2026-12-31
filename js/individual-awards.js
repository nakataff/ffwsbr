(()=>{'use strict';
const URL='/player-data/titles-local.json?v=20261231-serie-b-perfis';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[Øø]/g,'o').replace(/[^a-z0-9]/gi,'').toLowerCase();
const eventKey=v=>norm(v).replace(/^ffwsbr(?:asil)?/,'wb').replace(/^wb(\d{2})([fs]\d)$/,'wb20$1$2');
const club=v=>{const k=norm(v);return ({fluxo:'fluxow7m',fx:'fluxow7m',fxw7m:'fluxow7m',loud:'loudsnickers',ts:'teamsolid',solid:'teamsolid',a7:'alpha7',crvg:'vascoesports',vasco:'vascoesports',nmg:'minersgg',netshoesminers:'minersgg',miners:'minersgg',lgd:'los',losgrandes:'los',keydstars:'vivokeyd',keyd:'vivokeyd',vk:'vivokeyd',b4:'b4esports',b4e:'b4esports',liquid:'teamliquid',mgs:'magicsquad',pain:'paingaming',ss:'ssesports',sccp:'corinthians',e1:'e1sports'})[k]||k};
function normalize(row){
 if(!row||!row.event||!row.type)return null;
 const k=norm(row.type);if(/^mva/.test(k))return null;
 let type=String(row.type).trim();
 if(['revelationplayer','revelacao','jogadorrevelacao','rookieoftheyear'].includes(k))type='Jogador Revelação';
 else if(/favoriteroster|elencofavorito/.test(k))type='Seleção da WB';
 else if(['mvpregularseason','mvpfaseregular'].includes(k))type='MVP Fase Regular';
 else if(['mvpfinals','mvpfinal','mvpdafinal','mvpdagrandefinal'].includes(k))type='MVP da Grande Final';
 else if(/^selecaodawb/.test(k))type='Seleção da WB'+(/coach|tecnico/.test(k)?' (Coach)':'');
 if(norm(row.player)==='luuuking'&&type==='Seleção da WB')type+=' (Coach)';
 return {...row,type};
}
function merge(rows){
 const out=[],keys=new Set(),aliases=new Map();
 for(const raw of rows||[]){const r=normalize(raw);if(!r?.player||!r.playerId)continue;for(const a of [r.player,...r.playerAliases||[]]){const k=norm(a);if(!aliases.has(k))aliases.set(k,new Set);aliases.get(k).add(r.playerId)}}
 for(const raw of rows||[]){const r=normalize(raw);if(!r?.player)continue;const ids=aliases.get(norm(r.player)),id=r.playerId||(ids?.size===1?[...ids][0]:norm(r.player));const k=[eventKey(r.event),norm(r.type),club(r.team),id].join('|');if(keys.has(k))continue;keys.add(k);out.push(r)}
 return out;
}
function forTeam(rows,team){const names=[team?.name,team?.abbreviation,...team?.aliases||[]].filter(Boolean).map(club);return merge(rows).filter(r=>names.includes(club(r.team)))}
let promise;
function load(){return promise||(promise=fetch(URL,{cache:'default'}).then(r=>{if(!r.ok)throw Error('Premiações indisponíveis');return r.json()}).catch(e=>{promise=null;throw e}))}
window.CFF_INDIVIDUAL_AWARDS={normalize,merge,forTeam,load,eventKey,club,URL};
})();
