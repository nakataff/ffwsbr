/* Bala de Ouro — premiação com indicados do admin, voto popular (conta Google) e voto do júri (link + código).
 * Regras: uma cédula por conta Google e uma por jurado; escolhas podem mudar até o encerramento.
 * Totais só saem daqui para o admin, ou para o público depois da divulgação.
 */
import {verifyToken} from '../camp-notifications/auth.js';
import {BALA_PLAYERS} from './bala-players.js';
export const BALA_VERSION='20261222-v1';
export const BALA_EDITION='2026';
export const BALA_SCHEMA=[
 'CREATE TABLE IF NOT EXISTS bala_config (edition TEXT PRIMARY KEY,payload TEXT NOT NULL,results TEXT,salt TEXT NOT NULL,revision INTEGER NOT NULL,updated_at INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS bala_voters (edition TEXT NOT NULL,voter_key TEXT NOT NULL,label TEXT NOT NULL,ip_hash TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,voided_at INTEGER,PRIMARY KEY(edition,voter_key))',
 'CREATE INDEX IF NOT EXISTS idx_bala_voters_ip ON bala_voters(edition,ip_hash,created_at)',
 'CREATE INDEX IF NOT EXISTS idx_bala_voters_created ON bala_voters(edition,created_at DESC)',
 'CREATE TABLE IF NOT EXISTS bala_jurors (id TEXT PRIMARY KEY,edition TEXT NOT NULL,name TEXT NOT NULL,token TEXT NOT NULL UNIQUE,code TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,failures INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL)',
 "CREATE TABLE IF NOT EXISTS bala_votes (edition TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('public','jury')),voter TEXT NOT NULL,category TEXT NOT NULL,nominee TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(edition,kind,voter,category))",
 'CREATE INDEX IF NOT EXISTS idx_bala_votes_tally ON bala_votes(edition,kind,category,nominee)'
];
// Folgado de propósito: redes móveis e escolas dividem o mesmo IP.
export const IP_NEW_VOTERS_PER_DAY=40;
const MAX_FAILURES=6,LOCK_MS=15*60_000,DAY=86_400_000;
const CODE_ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
// Rascunho inicial: indicados sugeridos pelos dados de 2026 do site. Vale até o primeiro "Salvar" do admin.
const DRAFT_PLAYERS={rigby245:['Rigby245','LOS'],butzin:['BuTziN','FLUXO W7M'],nickz:['NICKZ','LOUD SNICKERS'],giuh:['Giuh','FLUXO W7M'],
 jnmvp7:['JNmvp7','ALPHA7'],yago:['Yago','LOS'],mt7:['MT7','FLUXO W7M'],guaxa:['GUAXA','LOUD SNICKERS'],honeyzl:['honeyzL','INTZ'],
 kakazk:['KaKaZk','RISE GAMING'],raone7:['Raone7','LOS'],trap:['TRAP','LOUD SNICKERS'],bops:['Bops','FLUXO W7M'],gus:['GUS','INTZ','guszx'],
 vitinxp:['vitinxp','TEAM SOLID'],general:['General!','LOS'],black02:['BLACK02','RUSH GAMING'],pitbull:['Pitbull','TEAM SOLID'],
 bad9:['bad9','CPT VOX'],igor7:['IGOR7','INFLUENCE RAGE'],sam7:['Sam7','ALPHA7'],nepoign:['nepoIGN','INFLUENCE RAGE']};
const player=id=>({id,name:DRAFT_PLAYERS[id][0],team:DRAFT_PLAYERS[id][1],image:'player-photos/s2/'+id+'.webp',rx:'jogador:'+(DRAFT_PLAYERS[id][2]||id)});
// Coach não tem Raio-X próprio: o link leva ao do time.
const other=(id,name,team,image,rx)=>({id,name,team,image,rx:'time:'+rx});
const DEFAULT_CATEGORIES=[
 ['melhor-equipe','Melhor Equipe',[other('fluxo-w7m','FLUXO W7M','','Fluxo%202.webp','fluxo-w7m'),other('loud','LOUD SNICKERS','','loud%202.webp','loud-snickers'),other('los','LOS','','Los.webp','los'),other('rush-gaming','RUSH GAMING','','Rush.webp','rush-gaming'),other('team-solid','TEAM SOLID','','Team%20Solid%202.webp','team-solid')]],
 ['melhor-rush','Melhor Rush',['rigby245','butzin','nickz','giuh','jnmvp7'].map(player)],
 ['melhor-suporte','Melhor Suporte',['yago','mt7','guaxa','honeyzl','kakazk'].map(player)],
 ['melhor-granadeiro','Melhor Granadeiro',['raone7','trap','bops','gus','vitinxp'].map(player)],
 ['melhor-capitao','Melhor Capitão',['bops','trap','general','black02','pitbull'].map(player)],
 ['melhor-jogador','Melhor Jogador',['yago','mt7','bops','rigby245','trap'].map(player)],
 ['melhor-coach','Melhor Coach',[other('luuuking','LUUUKING','FLUXO W7M','luuuking.webp','fluxo-w7m'),other('joker','JOKER','LOUD SNICKERS','assets/coaches/joker.webp','loud-snickers'),other('lipao','LIPÃO','LOS','assets/coaches/lipao.webp','los'),other('ribas','Ribas','RUSH GAMING','assets/coaches/ribas.webp','rush-gaming'),other('putsgrilo','PUTSGRILO','TEAM SOLID','assets/coaches/putsgrilo.webp','team-solid')]],
 ['atleta-revelacao','Atleta Revelação',['jnmvp7','bad9','igor7','sam7','nepoign'].map(player)],
 ['craque-da-tropa','Craque da Tropa',[],{publicOnly:true,open:true}]];
// Período definido pelo admin, no horário de Brasília. Os indicados já foram liberados por ele; para ocultar, use o painel.
export const defaultConfig=()=>({visible:true,opensAt:Date.parse('2026-12-28T00:00:00-03:00'),closesAt:Date.parse('2027-01-11T23:59:00-03:00'),juryWeight:70,
 categories:DEFAULT_CATEGORIES.map(([id,name,nominees,{publicOnly=false,open=false}={}])=>({id,name,publicOnly,open,nominees:nominees.map(n=>({...n}))}))});

// Categoria aberta: em vez de indicados do admin, vale qualquer atleta da lista fechada do site.
export const nomineesOf=category=>category.open?BALA_PLAYERS:category.nominees;
const fail=(message,status=400)=>Object.assign(Error(message),{status});
const text=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const validId=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9-]{0,59}$/.test(value);
const hex=bytes=>[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
const randomHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const randomCode=()=>[...crypto.getRandomValues(new Uint8Array(8))].map(b=>CODE_ALPHABET[b%32]).join('');
const cleanCode=value=>String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,20);
async function digest(value){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));}
export function maskEmail(email){const [user,domain]=String(email).split('@');return user.slice(0,3)+'***@'+(domain||'');}
// Em IPv6 cada casa recebe um /64 inteiro; contar endereços isolados não limitaria nada.
export function network(ip){
 if(!ip.includes(':'))return ip;
 const [head,tail='']=ip.split('::'),left=head?head.split(':'):[],right=tail?tail.split(':'):[];
 const full=ip.includes('::')?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right]:left;
 return full.slice(0,4).map(part=>parseInt(part,16).toString(16)).join(':');
}
function cleanImage(value){
 const image=String(value??'').trim();
 if(!image)return'';
 if(image.length>400||/["'<>\\\s]/.test(image.replace(/ /g,'%20')))throw fail('Endereço de imagem inválido.');
 if(/^https:\/\//i.test(image)||(/^\/?[^/:][^:]*$/.test(image)&&!image.includes('..')))return image.replace(/ /g,'%20');
 throw fail('Use uma imagem do site ou um endereço https.');
}
function cleanRx(value){
 const rx=String(value??'');
 if(rx&&!/^(jogador|time):[a-z0-9][a-z0-9-]{0,59}$/.test(rx))throw fail('Raio-X inválido.');
 return rx;
}
export function cleanConfig(input){
 const opensAt=Number(input?.opensAt)||0,closesAt=Number(input?.closesAt)||0,juryWeight=Number(input?.juryWeight);
 if(!Number.isSafeInteger(opensAt)||!Number.isSafeInteger(closesAt)||opensAt<0||closesAt<0)throw fail('Datas inválidas.');
 if(opensAt&&closesAt&&closesAt<=opensAt)throw fail('O encerramento precisa ser depois da abertura.');
 if(!Number.isInteger(juryWeight)||juryWeight<0||juryWeight>100)throw fail('O peso do júri vai de 0 a 100.');
 if(!Array.isArray(input.categories)||!input.categories.length||input.categories.length>30)throw fail('Cadastre de 1 a 30 categorias.');
 const seen=new Set();
 const categories=input.categories.map(category=>{
  const name=text(category?.name,60);
  if(!validId(category?.id)||seen.has(category.id)||!name)throw fail('Há uma categoria sem nome ou repetida.');
  seen.add(category.id);
  if(!Array.isArray(category.nominees)||category.nominees.length>20)throw fail('Use no máximo 20 indicados em '+name+'.');
  const ids=new Set(),open=category.open===true;
  const nominees=(open?[]:category.nominees).map(nominee=>{
   const label=text(nominee?.name,60);
   if(!validId(nominee?.id)||ids.has(nominee.id)||!label)throw fail('Há um indicado sem nome ou repetido em '+name+'.');
   ids.add(nominee.id);
   return {id:nominee.id,name:label,team:text(nominee.team,60),image:cleanImage(nominee.image),rx:cleanRx(nominee.rx)};
  });
  return {id:category.id,name,publicOnly:category.publicOnly===true,open,nominees};
 });
 const visible=input.visible===true;
 if(visible){
  if(!opensAt||!closesAt)throw fail('Defina a abertura e o encerramento antes de mostrar a página.');
  const short=categories.find(c=>nomineesOf(c).length<2);
  if(short)throw fail('Coloque pelo menos 2 indicados em '+short.name+' antes de mostrar a página.');
 }
 return {visible,opensAt,closesAt,juryWeight,categories};
}
export function phaseOf(config,published,now){
 if(!config.visible)return'hidden';
 if(published)return'published';
 if(now<config.opensAt)return'scheduled';
 return now<config.closesAt?'open':'closed';
}
/* Nota = peso do júri × fatia dos votos do júri + peso do público × fatia dos votos populares. */
export function computeResults(config,tallies){
 return config.categories.map(category=>{
  const list=nomineesOf(category),count=kind=>Object.fromEntries(list.map(n=>[n.id,Number(tallies?.[kind]?.[category.id]?.[n.id])||0]));
  const pub=count('public'),jury=category.publicOnly?{}:count('jury');
  const sum=o=>Object.values(o).reduce((a,b)=>a+b,0),pubTotal=sum(pub),juryTotal=sum(jury);
  const weight=category.publicOnly?0:config.juryWeight;
  const nominees=list.map(n=>{
   const publicShare=pubTotal?pub[n.id]/pubTotal*100:0,juryShare=juryTotal?(jury[n.id]||0)/juryTotal*100:0;
   return {id:n.id,name:n.name,team:n.team,image:n.image,publicVotes:pub[n.id],juryVotes:jury[n.id]||0,publicShare,juryShare,
    score:Math.round((juryShare*weight+publicShare*(100-weight))*1000)/100000};
  }).sort((a,b)=>b.score-a.score||b.juryVotes-a.juryVotes||b.publicVotes-a.publicVotes);
  const [first,second]=nominees,same=second&&first.score===second.score&&first.juryVotes===second.juryVotes&&first.publicVotes===second.publicVotes;
  const voted=pubTotal+juryTotal>0;
  return {id:category.id,name:category.name,publicOnly:category.publicOnly,open:category.open===true,juryWeight:weight,publicTotal:pubTotal,juryTotal,
   winner:voted&&first&&!same?first.id:'',tie:!!(voted&&same),nominees};
 });
}

export function createBalaService({json,verifyAdmin,verify=verifyToken,now=()=>Date.now()}){
 const all=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results||[];
 const one=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
 async function load(db){
  const row=await one(db,'SELECT payload,results,salt,revision FROM bala_config WHERE edition=?1',BALA_EDITION);
  if(!row)return {config:defaultConfig(),results:null,salt:'',revision:0};
  return {config:JSON.parse(row.payload),results:row.results?JSON.parse(row.results):null,salt:row.salt,revision:row.revision};
 }
 // Na categoria aberta o público vê só o vencedor e os primeiros colocados.
 const shown=result=>result.open?[...result.nominees].sort((a,b)=>(b.id===result.winner)-(a.id===result.winner)).slice(0,5):result.nominees;
 const publicCategories=(config,results)=>config.categories.map(category=>{
  const {id,name,publicOnly,open=false}=category,ids=results&&open&&new Set(shown(results.find(r=>r.id===id)).map(n=>n.id));
  return {id,name,publicOnly,open,nominees:ids?nomineesOf(category).filter(n=>ids.has(n.id)):nomineesOf(category)};
 });
 function publicResults(results){
  const round=n=>Math.round(n*10)/10;
  return results.map(c=>({id:c.id,winner:c.winner,nominees:shown(c).map(n=>({id:n.id,score:round(n.score),publicShare:round(n.publicShare),juryShare:round(n.juryShare)}))}));
 }
 function view(state){
  const phase=phaseOf(state.config,!!state.results,now());
  if(phase==='hidden')return {ok:true,phase,edition:BALA_EDITION};
  const {opensAt,closesAt,juryWeight}=state.config;
  return {ok:true,phase,edition:BALA_EDITION,opensAt,closesAt,juryWeight,categories:publicCategories(state.config,phase==='published'&&state.results),
   ...(phase==='published'?{results:publicResults(state.results)}:{})};
 }
 async function voterOf(request,salt){
  const token=(request.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)throw fail('Entre com sua conta Google para votar.',401);
  const user=await verify(token),email=String(user.email||'').trim().toLowerCase();
  if(user.provider!=='google.com'||!user.email_verified||!email)throw fail('Entre com sua conta Google para votar.',401);
  // O e-mail (e não o uid) identifica a cédula: excluir e recriar a conta no site não dá outro voto.
  return {key:await digest(salt+':voter:'+email),label:maskEmail(email)};
 }
 const ballot=async(db,kind,voter)=>Object.fromEntries((await all(db,'SELECT category,nominee FROM bala_votes WHERE edition=?1 AND kind=?2 AND voter=?3',BALA_EDITION,kind,voter)).map(v=>[v.category,v.nominee]));
 function choices(config,votes,kind){
  if(!votes||typeof votes!=='object'||Array.isArray(votes))throw fail('Escolha pelo menos um indicado.');
  const entries=Object.entries(votes);
  if(!entries.length||entries.length>30)throw fail('Escolha pelo menos um indicado.');
  for(const [categoryId,nomineeId] of entries){
   const category=config.categories.find(c=>c.id===categoryId);
   if(!category||kind==='jury'&&category.publicOnly||!nomineesOf(category).some(n=>n.id===nomineeId))
    throw fail('Os indicados mudaram. Recarregue a página e confira suas escolhas.',409);
  }
  return entries;
 }
 function assertOpen(state){
  const phase=phaseOf(state.config,!!state.results,now());
  if(phase==='hidden'||phase==='scheduled')throw fail('A votação ainda não começou.',409);
  if(phase!=='open')throw fail('A votação já foi encerrada.',409);
 }
 const upsert=(db,kind,voter,entries,at)=>entries.map(([category,nominee])=>db.prepare('INSERT INTO bala_votes(edition,kind,voter,category,nominee,updated_at) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(edition,kind,voter,category) DO UPDATE SET nominee=excluded.nominee,updated_at=excluded.updated_at')
  .bind(BALA_EDITION,kind,voter,category,nominee,at));

 async function show(request,env,summary){
  const state=await load(env.DB);
  // Resumo da home: só diz se a aba aparece, sem indicados nem cédula.
  if(summary){const {phase,opensAt,closesAt}=view(state);return {ok:true,phase,opensAt,closesAt};}
  const data=view(state);
  if(request.headers.get('Authorization')&&data.phase!=='hidden'){
   const voter=await voterOf(request,state.salt);
   data.votes=await ballot(env.DB,'public',voter.key);
  }
  return data;
 }
 async function vote(request,env,body){
  const state=await load(env.DB);assertOpen(state);
  const voter=await voterOf(request,state.salt),entries=choices(state.config,body?.votes,'public'),at=now();
  const ipHash=(await digest(state.salt+':ip:'+network(request.headers.get('CF-Connecting-IP')||'unknown'))).slice(0,24);
  const known=await one(env.DB,'SELECT 1 AS found FROM bala_voters WHERE edition=?1 AND voter_key=?2',BALA_EDITION,voter.key);
  if(!known){
   const recent=await one(env.DB,'SELECT COUNT(*) AS total FROM bala_voters WHERE edition=?1 AND ip_hash=?2 AND created_at>?3',BALA_EDITION,ipHash,at-DAY);
   if(Number(recent?.total)>=IP_NEW_VOTERS_PER_DAY)throw fail('Muitas contas votaram nesta mesma rede hoje. Tente por outra rede ou amanhã.',429);
  }
  await env.DB.batch([
   env.DB.prepare('INSERT INTO bala_voters(edition,voter_key,label,ip_hash,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?5) ON CONFLICT(edition,voter_key) DO UPDATE SET updated_at=excluded.updated_at')
    .bind(BALA_EDITION,voter.key,voter.label,ipHash,at),
   ...upsert(env.DB,'public',voter.key,entries,at)
  ]);
  return {ok:true,saved:true,votes:await ballot(env.DB,'public',voter.key)};
 }
 async function jurorOf(db,body){
  const token=String(body?.token||''),denied='Link ou código inválido. Confira com a Central Free Fire.';
  if(!/^[a-f0-9]{32}$/.test(token))throw fail(denied,403);
  const juror=await one(db,'SELECT id,name,code,active,failures,locked_until FROM bala_jurors WHERE token=?1 AND edition=?2',token,BALA_EDITION);
  if(!juror||!juror.active)throw fail(denied,403);
  if(juror.locked_until>now())throw fail('Muitas tentativas com código errado. Aguarde 15 minutos.',429);
  if(cleanCode(body?.code)!==juror.code){
   // O incremento e o bloqueio ficam no mesmo UPDATE para tentativas simultâneas também contarem.
   await db.prepare('UPDATE bala_jurors SET locked_until=CASE WHEN failures+1>=?2 THEN ?3 ELSE locked_until END,failures=CASE WHEN failures+1>=?2 THEN 0 ELSE failures+1 END WHERE id=?1')
    .bind(juror.id,MAX_FAILURES,now()+LOCK_MS).run();
   throw fail(denied,403);
  }
  if(juror.failures)await db.prepare('UPDATE bala_jurors SET failures=0 WHERE id=?1').bind(juror.id).run();
  return juror;
 }
 async function jury(env,body){
  const juror=await jurorOf(env.DB,body),state=await load(env.DB);
  if(body.votes!==undefined){
   assertOpen(state);
   const entries=choices(state.config,body.votes,'jury');
   await env.DB.batch(upsert(env.DB,'jury',juror.id,entries,now()));
  }
  const data=view(state);
  if(data.categories)data.categories=data.categories.filter(c=>!c.publicOnly);
  return {...data,juror:juror.name,votes:await ballot(env.DB,'jury',juror.id),...(body.votes!==undefined?{saved:true}:{})};
 }

 async function tallies(db){
  const rows=await all(db,`SELECT v.kind,v.category,v.nominee,COUNT(*) AS total FROM bala_votes v
   LEFT JOIN bala_voters p ON v.kind='public' AND p.edition=v.edition AND p.voter_key=v.voter
   LEFT JOIN bala_jurors j ON v.kind='jury' AND j.id=v.voter
   WHERE v.edition=?1 AND ((v.kind='public' AND p.voter_key IS NOT NULL AND p.voided_at IS NULL) OR (v.kind='jury' AND j.active=1))
   GROUP BY v.kind,v.category,v.nominee`,BALA_EDITION);
  const out={public:{},jury:{}};
  for(const r of rows)(out[r.kind][r.category]??={})[r.nominee]=Number(r.total);
  return out;
 }
 // Lista aberta tem mais de cem nomes: o painel recebe os 10 primeiros e quem estiver empatado na ponta.
 const trimmed=results=>results.map(c=>{const top=c.nominees[0];return c.open?{...c,nominees:c.nominees.filter((n,i)=>i<10||n.score===top.score&&n.juryVotes===top.juryVotes&&n.publicVotes===top.publicVotes)}:c;});
 async function adminView(db){
  const state=await load(db);
  const [counts,jurors,totals,voters,networks]=await Promise.all([
   tallies(db),
   all(db,"SELECT j.id,j.name,j.token,j.code,j.active,(SELECT COUNT(*) FROM bala_votes v WHERE v.edition=j.edition AND v.kind='jury' AND v.voter=j.id) AS votes FROM bala_jurors j WHERE j.edition=?1 ORDER BY j.created_at",BALA_EDITION),
   one(db,'SELECT COUNT(*) AS voters,COUNT(voided_at) AS voided FROM bala_voters WHERE edition=?1',BALA_EDITION),
   all(db,'SELECT voter_key AS id,label,substr(ip_hash,1,6) AS network,created_at AS createdAt,voided_at AS voidedAt FROM bala_voters WHERE edition=?1 ORDER BY created_at DESC LIMIT 200',BALA_EDITION),
   all(db,'SELECT ip_hash AS id,substr(ip_hash,1,6) AS network,COUNT(*) AS voters,COUNT(voided_at) AS voided,MIN(created_at) AS firstAt,MAX(created_at) AS lastAt FROM bala_voters WHERE edition=?1 GROUP BY ip_hash HAVING COUNT(*)>=4 ORDER BY COUNT(*) DESC LIMIT 50',BALA_EDITION)
  ]);
  return {ok:true,edition:BALA_EDITION,config:state.config,revision:state.revision,phase:phaseOf(state.config,!!state.results,now()),
   published:!!state.results,results:trimmed(state.results||computeResults(state.config,counts)),
   jurors:jurors.map(j=>({...j,active:!!j.active})),totals:{voters:Number(totals?.voters)||0,voided:Number(totals?.voided)||0},voters,networks};
 }
 const nextRevision=async(db,revision,sql,...args)=>{
  const saved=await db.prepare(sql).bind(...args,now(),BALA_EDITION,revision).run();
  if(!saved.meta?.changes)throw fail('Outra janela alterou o Bala de Ouro. Recarregue antes de salvar.',409);
 };
 const unpublished=state=>{if(state.results)throw fail('O resultado já foi divulgado. Retire a divulgação antes de alterar.',409);};
 const operations={
  async save(db,body){
   const state=await load(db);unpublished(state);
   if(body.revision!==state.revision)throw fail('Outra janela alterou o Bala de Ouro. Recarregue antes de salvar.',409);
   const config=cleanConfig(body.config);
   const kept=new Set(config.categories.flatMap(c=>nomineesOf(c).map(n=>c.id+'/'+n.id)));
   const used=await all(db,'SELECT DISTINCT category,nominee FROM bala_votes WHERE edition=?1',BALA_EDITION);
   if(used.some(v=>!kept.has(v.category+'/'+v.nominee)))throw fail('Um indicado que já recebeu votos não pode ser removido.',409);
   if(!state.revision){
    const made=await db.prepare('INSERT OR IGNORE INTO bala_config(edition,payload,salt,revision,updated_at) VALUES(?1,?2,?3,1,?4)').bind(BALA_EDITION,JSON.stringify(config),randomHex(24),now()).run();
    if(!made.meta?.changes)throw fail('Outra janela alterou o Bala de Ouro. Recarregue antes de salvar.',409);
   }else await nextRevision(db,state.revision,'UPDATE bala_config SET payload=?1,revision=revision+1,updated_at=?2 WHERE edition=?3 AND revision=?4',JSON.stringify(config));
  },
  async jurorAdd(db,body){
   unpublished(await load(db));
   const name=text(body.name,60);if(!name)throw fail('Informe o nome do jurado.');
   const total=await one(db,'SELECT COUNT(*) AS total FROM bala_jurors WHERE edition=?1',BALA_EDITION);
   if(Number(total?.total)>=100)throw fail('Limite de 100 jurados.');
   await db.prepare('INSERT INTO bala_jurors(id,edition,name,token,code,created_at) VALUES(?1,?2,?3,?4,?5,?6)').bind(randomHex(12),BALA_EDITION,name,randomHex(16),randomCode(),now()).run();
  },
  async jurorRenew(db,body){
   // Troca link e código sem apagar os votos já dados pelo jurado.
   const r=await db.prepare('UPDATE bala_jurors SET token=?2,code=?3,failures=0,locked_until=0 WHERE id=?1 AND edition=?4').bind(String(body.id||''),randomHex(16),randomCode(),BALA_EDITION).run();
   if(!r.meta?.changes)throw fail('Jurado não encontrado.',404);
  },
  async jurorActive(db,body){
   unpublished(await load(db));
   const r=await db.prepare('UPDATE bala_jurors SET active=?2 WHERE id=?1 AND edition=?3').bind(String(body.id||''),body.active===true?1:0,BALA_EDITION).run();
   if(!r.meta?.changes)throw fail('Jurado não encontrado.',404);
  },
  async void(db,body){
   unpublished(await load(db));
   const column={voter:'voter_key',network:'ip_hash'}[body.scope];
   if(!column||typeof body.id!=='string'||!body.id)throw fail('Seleção inválida.');
   const r=await db.prepare('UPDATE bala_voters SET voided_at=?3 WHERE edition=?1 AND '+column+'=?2').bind(BALA_EDITION,body.id,body.voided===true?now():null).run();
   if(!r.meta?.changes)throw fail('Voto não encontrado.',404);
  },
  async publish(db,body){
   const state=await load(db);unpublished(state);
   if(phaseOf(state.config,false,now())!=='closed')throw fail('O resultado só pode ser divulgado depois do encerramento.',409);
   const results=computeResults(state.config,await tallies(db)),winners=body.winners||{};
   for(const category of results)if(!category.winner){
    // Empate total (ou categoria sem votos): a decisão é do admin, nunca automática.
    const top=category.nominees[0],tied=category.nominees.filter(n=>n.score===top?.score&&n.juryVotes===top.juryVotes&&n.publicVotes===top.publicVotes);
    if(!tied.some(n=>n.id===winners[category.id]))throw fail('Empate em '+category.name+'. Escolha quem vence antes de divulgar.',409);
    category.winner=winners[category.id];
   }
   await nextRevision(db,state.revision,'UPDATE bala_config SET results=?1,revision=revision+1,updated_at=?2 WHERE edition=?3 AND revision=?4',JSON.stringify(results));
  },
  async unpublish(db){
   const state=await load(db);if(!state.results)throw fail('O resultado ainda não foi divulgado.',409);
   await nextRevision(db,state.revision,'UPDATE bala_config SET results=?1,revision=revision+1,updated_at=?2 WHERE edition=?3 AND revision=?4',null);
  }
 };
 async function admin(request,env,body){
  if(!await verifyAdmin(request,env))throw fail('Acesso administrativo inválido.',401);
  if(request.method==='POST'){
   if(!Object.hasOwn(operations,body?.operation||''))throw fail('Operação inválida.');
   await operations[body.operation](env.DB,body);
  }
  return adminView(env.DB);
 }
 return async function handle(request,env,url){
  try{
   const route=request.method+' '+url.pathname;let body={};
   if(request.method==='POST'){
    const raw=await request.text();
    if(raw.length>200_000)throw fail('Pedido grande demais.',413);
    try{body=JSON.parse(raw);}catch{throw fail('Pedido inválido.');}
    if(!body||typeof body!=='object')throw fail('Pedido inválido.');
   }
   if(route==='GET /api/bala-de-ouro')return json(await show(request,env,url.searchParams.has('resumo')),200,request);
   if(route==='POST /api/bala-de-ouro/vote')return json(await vote(request,env,body),200,request);
   if(route==='POST /api/bala-de-ouro/jury')return json(await jury(env,body),200,request);
   if(route==='GET /api/admin/bala-de-ouro'||route==='POST /api/admin/bala-de-ouro')return json(await admin(request,env,body),200,request);
   return json({ok:false,error:'Not found'},404,request);
  }catch(error){
   if(!error.status)console.error('Bala de Ouro',error);
   return json({ok:false,error:error.status?error.message:'Não foi possível concluir agora. Tente novamente.'},error.status||503,request);
  }
 };
}
