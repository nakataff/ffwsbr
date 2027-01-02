// Transfer Row da Liquipedia: leitura do wikitexto, elencos calculados e geração do código.
// Sem DOM: usado por admin-transfer-row.html, scripts/build-transfer-row-base.mjs e pelos testes.
export const LANES=[['player','Jogadores',''],['coach','Coach','Coach'],['analyst','Analista','Analyst'],['other','Outros cargos','Manager']];
export const MOVES=[['arrive','Chega ao time'],['leave','Sai do time'],['role','Troca de função'],['loan','Chega emprestado'],['loanOut','Emprestado a outro time'],['loanEnd','Volta de empréstimo'],['inactive','Vai para inativo'],['active','Volta de inativo'],['retire','Se aposenta'],['custom','Manual (todos os campos)']];
export const ROLES=['Coach','Analyst','Manager','Assistant Coach','Head Coach','Coach & Manager','Streamer','Content Creator','Influencer','Stand-in','Head of Esports','CEO','Inactive','Loan','Retired'];
export const FIELDS=['team1','role1','team1_2','role1_2','team2','role2','team2_2','role2_2'];
const ROW_KEYS=['team1','team2','role1','role2','team1_2','team2_2','role1_2','role2_2'];

export const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/_/g,' ').replace(/\s+/g,' ').trim();
const low=s=>String(s||'').replace(/_/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
export const pageName=s=>{const t=String(s||'').replace(/_/g,' ').replace(/\s+/g,' ').trim();return t.slice(0,1).toUpperCase()+t.slice(1);};
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
/* Uma barra ou colchete solto no título quebraria a predefinição ou o link da fonte. */
export const wikiText=s=>clean(s).replace(/\{\{!\}\}/g,'|').replace(/\|/g,'{{!}}').replace(/\[/g,'&#91;').replace(/\]/g,'&#93;');
const unwiki=s=>clean(s).replace(/\{\{!\}\}/g,'|').replace(/&#91;/g,'[').replace(/&#93;/g,']');
const plain=s=>clean(s).replace(/[|{}[\]]/g,'');
export const laneOf=role=>{const r=norm(role);if(!r||/^(loan|inactive|player|stand-in|trial|inactivity|academy|banned|benched|loan return)$/.test(r))return 'player';if(/coach/.test(r))return 'coach';if(/analyst/.test(r))return 'analyst';return 'other';};

/* ---------- leitura do wikitexto ---------- */
export function matchTemplate(text,start){
 let depth=0;
 for(let i=start;i<text.length-1;i++){const two=text.slice(i,i+2);if(two==='{{'){depth++;i++;}else if(two==='}}'){depth--;i++;if(!depth)return text.slice(start,i+1);}}
 return '';
}
function templateParts(template){
 const t=template.trim().slice(2,-2),parts=[];let cur='',depth=0;
 for(let i=0;i<t.length;i++){const two=t.slice(i,i+2);
  if(two==='{{'||two==='[['){depth++;cur+=two;i++;}else if(two==='}}'||two===']]'){depth--;cur+=two;i++;}
  else if(t[i]==='|'&&depth<=0){parts.push(cur);cur='';}else cur+=t[i];}
 return [...parts,cur];
}
export function parseTemplate(template){
 const [name,...rest]=templateParts(template),params={};
 for(const part of rest){const eq=part.indexOf('=');if(eq>0)params[part.slice(0,eq).trim()]=part.slice(eq+1).trim();}
 return {name:name.trim(),params};
}
function templates(text,pattern){
 const out=[],re=new RegExp('\\{\\{\\s*(?:'+pattern+')\\s*(?=[|}])','gi');let m;
 while((m=re.exec(text))){const t=matchTemplate(text,m.index);if(!t)continue;out.push(t);re.lastIndex=m.index+t.length;}
 return out;
}
export function parseRefs(text){
 return templates(text||'','TRef|TransferRef').map(t=>{const p=parseTemplate(t).params,type=norm(p.type||p.Type)||'web source';
  return {type:type.startsWith('tournament')?'tournament':type.startsWith('inside')?'inside':type.startsWith('contract')?'contract':'web',url:p.url||'',title:unwiki(p.title),trans_title:unwiki(p.trans_title),language:p.language||'',author:unquote(p.author),publisher:unquote(p.publisher)};});
}
const unquote=s=>unwiki(s).replace(/^'{2,5}|'{2,5}$/g,'').trim();
/* Linhas na ordem da página, que é da mais nova para a mais antiga. */
export function parseRows(text){
 return templates(String(text||'').replace(/<!--[\s\S]*?-->/g,''),'Transfer[ _]Row').map(t=>{
  const p=parseTemplate(t).params,row={date:p.date||'',people:[],refs:parseRefs(p.ref),wholeteam:/^(true|1|yes)$/i.test(p.wholeteam||'')};
  if(p.date_est)row.date_est=p.date_est;
  for(const k of ROW_KEYS)row[k]=p[k]||'';
  const known=/^(date|date_est|ref|wholeteam|name\d*|flag\d*|link\d*)$/;row.unknown=Object.keys(p).filter(k=>!known.test(k)&&!ROW_KEYS.includes(k));
  const seen=Object.keys(p).filter(k=>/^name\d*$/.test(k)&&p[k]).sort((a,b)=>(+a.slice(4)||1)-(+b.slice(4)||1));
  for(const k of seen){const n=k.slice(4);row.people.push({name:p[k],link:p['link'+n]||'',flag:(p['flag'+n]||'').toLowerCase()});}
  return row;
 }).filter(r=>r.people.length);
}

/* ---------- base de transferências ---------- */
/* pages: {'2026/4': [linhas]} ; names: {teams:{apelido:página}, emit:{página:nome}, players:{redirecionamento:página}, extra:[páginas]} */
export function createBase(pages,names={}){
 const teamMap=new Map(Object.entries(names.teams||{})),emit=names.emit||{},redirects=new Map(Object.entries(names.players||{}));
 const teams=new Map(),players=new Map(),byAlias=new Map(),moves=[];
 const teamPage=n=>{const k=low(n);return k?teamMap.get(k)||teams.get(k)?.page||pageName(n):'';};
 const team=n=>{const page=teamPage(n);if(!page)return null;let t=teams.get(low(page));if(!t){t={page,emit:emit[page]||page,aliases:new Set([norm(page)]),roster:new Map(),moves:[],last:''};teams.set(low(page),t);}t.aliases.add(norm(n));return t;};
 const playerPage=(name,link)=>{const p=pageName(link||name);return redirects.get(p)||p;};
 const alias=(name,p)=>{const k=norm(name);if(!byAlias.has(k))byAlias.set(k,new Set());byAlias.get(k).add(p);};
 const player=(name,link,flag)=>{const page=playerPage(name,link);let p=players.get(page);if(!p){p={page,name,flag:'',names:new Set(),teams:new Map(),moves:[],last:''};players.set(page,p);alias(page.replace(/ \(.*\)$/,''),p);}if(name){p.name=name;if(!p.names.has(name)){p.names.add(name);alias(name,p);}}if(flag)p.flag=flag==='gb'?'uk':flag;return p;};
 for(const k of teamMap.keys())team(k);
 for(const n of names.extra||[])player(n.replace(/ \(.*\)$/,''),n,'');
 const rows=[];for(const key of Object.keys(pages).sort())for(const r of [...pages[key]].reverse())rows.push(r);
 const when=r=>/^\d{4}-\d\d-\d\d$/.test(r.date_est||r.date)?r.date_est||r.date:'';
 rows.sort((a,b)=>when(a)<when(b)?-1:when(a)>when(b)?1:0);
 for(const r of rows){
  const t1=team(r.team1),t2=team(r.team2),t1b=team(r.team1_2),t2b=team(r.team2_2),date=when(r);
  for(const who of r.people){
   const p=player(who.name,who.link,who.flag),m={date,person:p,name:who.name,from:t1,to:t2,from2:t1b,to2:t2b,role1:r.role1,role2:r.role2,refs:r.refs||[],pending:r.pending||''};
   moves.push(m);p.moves.push(m);p.last=date;
   for(const t of new Set([t1,t2,t1b,t2b]))if(t){t.moves.push(m);if(date>t.last)t.last=date;}
   const since=t=>p.teams.get(t)?.since;
   const keep=new Map([t1,t2,t1b,t2b].filter(Boolean).map(t=>[t,since(t)]));
   for(const t of [t1,t1b])if(t){p.teams.delete(t);t.roster.delete(p);}
   if(/retired|passed away/i.test(r.role2))for(const t of [...p.teams.keys()]){p.teams.delete(t);t.roster.delete(p);}
   for(const [t,role] of [[t2,r.role2],[t2b,r.role2_2]])if(t){const bare=/^(inactive|loan|inactivity)$/i.test(role||'');if(!bare)p.lane=laneOf(role);else if(r.role1&&!/^(inactive|loan|inactivity)$/i.test(r.role1))p.lane=laneOf(r.role1);
    const e={person:p,team:t,role:role||'',lane:p.lane||'player',since:keep.get(t)||date,date,pending:r.pending||''};p.teams.set(t,e);t.roster.set(p,e);}
  }
 }
 const today=new Date().toISOString().slice(0,10),old=String(+today.slice(0,4)-4)+today.slice(4);
 const idle=e=>/inactive|loan/i.test(e.role);
 /* Motivo para desconfiar de um nome que ainda consta no elenco. */
 /* Uma saída sem novo time depois da entrada costuma encerrar também os elencos que ninguém fechou. */
 const leftAfter=e=>{const m=e.person.moves.at(-1);return m&&m.from&&!m.to&&m.date>e.date&&m.from!==e.team&&!idle(e)?m:null;};
 function doubt(e){
  const left=leftAfter(e);if(left)return 'saiu de '+left.from.page+' depois, em '+left.date;
  for(const o of e.person.teams.values())if(o.team!==e.team&&o.date>e.date&&!idle(e)&&!idle(o)&&e.lane===o.lane)return 'também consta em '+o.team.page+' desde '+o.since;
  return e.lane==='player'&&e.date&&e.date<old?'sem movimentação desde '+e.date:'';
 }
 function current(p){const list=[...p.teams.values()].filter(e=>!leftAfter(e)).sort((a,b)=>b.date.localeCompare(a.date));return list.find(e=>!/inactive/i.test(e.role))||list[0]||null;}
 function findPlayer(name,link,flag){
  if(link)return players.get(playerPage('',link))||null;
  const exact=players.get(playerPage(name,'')),same=[...byAlias.get(norm(name))||[]];
  if(flag){const f=same.filter(p=>p.flag===flag);if(exact&&exact.flag===flag)return exact;if(f.length)return f.sort((a,b)=>b.last.localeCompare(a.last))[0];}
  return exact||(same.length===1?same[0]:null);
 }
 /* Função mais recente, mesmo de quem já saiu. */
 const lastLane=p=>{const e=current(p),m=p.moves.at(-1);if(e||!m)return e?.lane||'player';const role=m.role2&&!/retired/i.test(m.role2)?m.role2:m.role1;return /^(inactive|loan|inactivity)$/i.test(role||'')?p.lane||'player':laneOf(role);};
 return {teams,players,moves,playerPage,lastLane,
  findTeam:n=>{const k=low(n);if(!k)return null;const page=teamMap.get(k);return teams.get(low(page||n))||[...teams.values()].find(t=>t.aliases.has(norm(n)))||null;},
  findPlayer,current,doubt,namesakes:name=>[...byAlias.get(norm(name))||[]],
  /* Só precisa de link quando o nome sozinho abriria outra página. */
  linkFor:(name,p)=>playerPage(name,'')===p.page?'':p.page,
  roster(t){const rows=[...t.roster.values()].map(e=>({...e,doubt:doubt(e),inactive:/inactive/i.test(e.role)}));return rows.sort((a,b)=>a.date===b.date?a.person.name.localeCompare(b.person.name):b.date.localeCompare(a.date));},
  searchTeams(q,limit=9){const n=norm(q);if(!n)return [];const out=[];for(const t of teams.values()){let s=9;for(const a of t.aliases){s=Math.min(s,a===n?0:a.startsWith(n)?1:a.includes(' '+n)?2:a.includes(n)?3:9);if(!s)break;}if(s<9)out.push([s,t]);}
   return out.sort((a,b)=>(a[0]===0?0:1)-(b[0]===0?0:1)||Math.min(a[0],2)-Math.min(b[0],2)||b[1].last.localeCompare(a[1].last)).slice(0,limit).map(x=>x[1]);},
  searchPlayers(q,limit=9,flag=''){const n=norm(q);if(!n)return [];const best=new Map();for(const [a,set] of byAlias){const s=a===n?0:a.startsWith(n)?1:a.includes(n)?2:9;if(s<9)for(const p of set)if(!best.has(p)||best.get(p)>s)best.set(p,s);}
   return [...best].sort((a,b)=>(flag?(b[0].flag===flag)-(a[0].flag===flag):0)||a[1]-b[1]||b[0].last.localeCompare(a[0].last)).slice(0,limit).map(x=>x[0]);}};
}

/* ---------- geração ---------- */
const staff=(p)=>p.lane==='player'?'':plain(p.role)||LANES.find(l=>l[0]===p.lane)[2];
/* Transforma uma pessoa + o time do anúncio nos campos da linha. */
export function personFields(p,team){
 const f=Object.fromEntries(FIELDS.map(k=>[k,''])),t=plain(team),o=plain(p.other),now=staff(p),before=plain(p.prevRole);
 switch(p.move){
  case 'leave':f.team1=t;f.role1=before||now;f.team2=o;if(o)f.role2=now;break;
  case 'role':f.team1=t;f.role1=before;f.team2=t;f.role2=now;break;
  case 'loan':f.team1=o;f.role1=before;f.team2=t;f.role2='Loan';if(o){f.team2_2=o;f.role2_2='Inactive';}break;
  case 'loanOut':f.team1=t;f.role1=before||now;f.team2=t;f.role2='Inactive';f.team2_2=o;f.role2_2=o?'Loan':'';break;
  case 'loanEnd':f.team1=o;f.role1='Loan';f.team1_2=t;f.role1_2='Inactive';f.team2=t;f.role2=now;break;
  case 'inactive':f.team1=t;f.role1=before||now;f.team2=t;f.role2='Inactive';break;
  case 'active':f.team1=t;f.role1='Inactive';f.team2=t;f.role2=now;break;
  case 'retire':f.team1=t;f.role1=before||now;f.role2='Retired';break;
  case 'custom':for(const k of FIELDS)f[k]=plain(p.fields?.[k]);break;
  default:f.team1=o;f.role1=before;f.team2=t;f.role2=now;
 }
 return f;
}
export function refCode(r,team=''){
 if(r.type==='inside')return '{{TRef|type=inside source}}';
 const url=clean(r.url).replace(/\|/g,'%7C').replace(/\s/g,'%20');if(!url)return '';
 if(r.type==='tournament')return `{{TRef|type=tournament source|url=${url.replace(/^https?:\/\/liquipedia\.net\/freefire\//i,'').replace(/%20/g,'_')}}}`;
 if(r.type==='contract')return `{{TRef|type=contract database|url=${url}}}`;
 const who=wikiText(r.author||team),key=r.credit==='publisher'?'publisher':'author';let s='{{TRef|url='+url;
 if(clean(r.title))s+='|title='+wikiText(r.title);
 if(clean(r.trans_title))s+='|trans_title='+wikiText(r.trans_title);
 if(clean(r.language))s+='|language='+clean(r.language);
 if(who)s+=`|${key}='''${who}'''`;
 return s+'}}';
}
/* Uma Transfer Row por combinação de times e funções: coach e analista nunca dividem linha com jogador. */
export function groupRows(state){
 const groups=new Map();
 for(const [lane] of LANES)for(const p of state.people){
  if(p.lane!==lane||!clean(p.name))continue;
  const f=personFields(p,state.team),key=lane+'|'+FIELDS.map(k=>norm(f[k])).join('|');
  if(!groups.has(key))groups.set(key,{lane,fields:f,people:[]});groups.get(key).people.push(p);
 }
 return [...groups.values()];
}
export function generate(state){
 const ref=(state.refs||[]).map(r=>refCode(r,state.author||state.team)).filter(Boolean).join('');
 return groupRows(state).map(g=>{
  let s='{{Transfer Row|date='+plain(state.date);
  if(clean(state.date_est))s+='|date_est='+plain(state.date_est);
  if(state.wholeteam&&g.lane==='player')s+='|wholeteam=true';
  g.people.forEach((p,i)=>{const n=i?i+1:'';s+=`|name${n}=${plain(p.name)}`;if(clean(p.link))s+=`|link${n}=${plain(p.link)}`;s+=`|flag${n}=${state.noFlags?'':plain(p.flag).toLowerCase()}`;});
  const f=g.fields;s+='|team1='+f.team1;
  for(const k of ['role1','team1_2','role1_2'])if(f[k])s+=`|${k}=${f[k]}`;
  s+='|team2='+f.team2;
  for(const k of ['role2','team2_2','role2_2'])if(f[k])s+=`|${k}=${f[k]}`;
  return s+`|ref=${ref} }}`;
 }).join('\n');
}

/* ---------- importar código pronto ---------- */
export function importRows(text){
 const all=parseRows(text);if(!all.length)return null;
 const first=all[0],sign=r=>r.date+'|'+(r.date_est||'')+'|'+JSON.stringify(r.refs),rows=all.filter(r=>sign(r)===sign(first)),count=new Map();
 const add=(n,w)=>{if(n)count.set(low(n),[(count.get(low(n))?.[0]||0)+w,count.get(low(n))?.[1]||n]);};
 for(const r of rows){add(r.team2,r.people.length+.5);add(r.team1,r.people.length);}
 const team=[...count.values()].sort((a,b)=>b[0]-a[0])[0]?.[1]||'',same=(a,b)=>low(a)===low(b),people=[];
 for(const r of rows)for(const who of r.people){
  const lane=[r.role2,r.role1,r.role2_2].map(x=>laneOf(String(x||'').replace(/^(inactive|loan)\s+/i,''))).find(l=>l!=='player')||'player',role=String((lane!=='player'&&(laneOf(r.role2)===lane?r.role2:r.role1))||'').replace(/^(inactive|loan)\s+/i,'');
  const target=Object.fromEntries(FIELDS.map(k=>[k,plain(r[k])])),base={...who,lane,role,prevRole:'',other:''};let fit=null;
  for(const move of same(r.team1,r.team2)&&!r.team1_2&&!r.team2_2?['role','inactive','active']:['arrive','leave','loan','loanOut','loanEnd','retire']){
   const other=['arrive','loan','loanEnd'].includes(move)?r.team1:move==='leave'?r.team2:move==='loanOut'?r.team2_2:'';
   for(const prevRole of ['',r.role1]){for(const l of [lane,'player']){const p={...base,lane:l,role:l==='player'?'':role,move,other,prevRole},f=personFields(p,team);if(FIELDS.every(k=>low(f[k])===low(target[k]))){fit=p;break;}}if(fit)break;}
   if(fit)break;}
  people.push(fit||{...base,move:'custom',fields:target});
 }
 return {state:{date:first.date,date_est:first.date_est||'',wholeteam:rows.some(r=>r.wholeteam),team,people,refs:first.refs.map(r=>({...r,author:r.author||r.publisher,credit:r.publisher&&!r.author?'publisher':'author'}))},used:rows.length,skipped:all.length-rows.length,unknown:[...new Set(rows.flatMap(r=>r.unknown))],same};
}

/* ---------- posts ---------- */
export function postInfo(url){
 const s=String(url||'').trim();let m=s.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([^/?#]+)\/status\/(\d{6,20})/i);
 if(m){const ms=Number((BigInt(m[2])>>22n)+1288834974657n);return {site:'x',id:m[2],user:m[1],date:new Date(ms),url:`https://x.com/${m[1]}/status/${m[2]}`};}
 m=s.match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:([\w.]+)\/)?(p|reel|reels|tv)\/([\w-]{8,})/i);
 if(m){let id=0n;for(const c of m[3].slice(0,11))id=id*64n+BigInt('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(c));
  const date=new Date(Number((id>>23n)+1314220021721n));return {site:'instagram',id:m[3],user:m[1]||'',date:date.getFullYear()>2010&&date.getFullYear()<2100?date:null,url:`https://www.instagram.com/${m[2]==='reels'?'reel':m[2]}/${m[3]}/`};}
 return null;
}
const EDGE=/^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3\s]+|[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3\s]+$/gu;
/* Primeira frase do post, sem os emojis das pontas. */
export const postTitle=text=>String(text||'').split(/\n/).map(l=>l.replace(EDGE,'').trim()).find(Boolean)||'';
export const LANGUAGES=[['','Sem idioma (inglês)'],['{{flag|br}} Portuguese','Português'],['{{flag|esmx}} Spanish','Espanhol'],['{{flag|id}} Indonesian','Indonésio'],['{{flag|th}} Thai','Tailandês'],['{{flag|vn}} Vietnamese','Vietnamita'],['{{flag|my}} Malay','Malaio'],['{{flag|bd}} Bengali','Bengali'],['{{flag|pk}} Urdu','Urdu'],['{{flag|in}} Hindi','Hindi'],['{{flag|np}} Nepali','Nepalês'],['{{flag|fr}} French','Francês'],['Arabic','Árabe']];
const CODES={pt:1,es:2,in:3,id:3,th:4,vi:5,ms:6,bn:7,ur:8,hi:9,ne:10,fr:11,ar:12};
export const languageFor=code=>LANGUAGES[CODES[code]||0][0];
/* Linhas do tipo "🇦🇷 Benja" viram sugestões de pessoas. */
export function peopleInText(text){
 const out=[];
 for(const line of String(text||'').split(/\n/)){
  const m=line.match(/(\p{Regional_Indicator}{2})/u);if(!m)continue;
  let flag=[...m[1]].map(c=>String.fromCharCode(c.codePointAt(0)-0x1f1e6+97)).join('');if(flag==='gb')flag='uk';
  const rest=(line.slice(0,m.index).replace(EDGE,'')+' '+line.slice(m.index+m[1].length)),lane=/\b(head coach|coach|t[eé]cnico|entrenador)\b/i.test(rest)?'coach':/\b(analyst|analista)\b/i.test(rest)?'analyst':/\bmanager\b/i.test(rest)?'other':'';
  const name=rest.replace(/\b(head coach|coach|t[eé]cnico|entrenador|analyst|analista|manager|player|jogador|jugador)\b/gi,'').replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0f]/gu,'').replace(/^[\s@:|()•·–-]+|[\s:|()•·–-]+$/g,'').trim();
  if(name&&name.length<=30&&name.split(' ').length<=4)out.push({name,flag,lane});
 }
 return out;
}
/* A Liquipedia dividiu as transferências por trimestre até 2026 e por mês a partir de 2027. */
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export const transferPage=date=>{const [y,month]=String(date).split('-').map(Number),m=month||1;if(y>=2027)return {key:`${y}/${String(m).padStart(2,'0')}`,title:`Player Transfers/${y}/${MONTHS[m-1]}`};const q=Math.ceil(m/3);return {key:`${y}/${q}`,title:`Player Transfers/${y}/${['1st','2nd','3rd','4th'][q-1]} Quarter`};};
/* Todas as páginas de uma chave ("2026/3" é trimestre, "2027/03" é mês) até a data. */
export function transferPages(from,until){
 const out=[],last=String(until).slice(0,7);let [y,m]=from.split('/').map(Number);if(y<2027)m=m*3-2;
 for(let d;(d=`${y}-${String(m).padStart(2,'0')}`)<=last;++m>12&&(y++,m=1)){const p=transferPage(d);if(out.at(-1)?.key!==p.key)out.push(p);}
 return out;
}
export const wikiUrl=(title,query='')=>'https://liquipedia.net/freefire/'+encodeURIComponent(title.replace(/ /g,'_')).replace(/%2F/g,'/').replace(/%3A/g,':')+query;

/* ---------- anúncios montados aqui que a Liquipedia ainda não tem ---------- */
/* A mesma movimentação: mesmos times e função, com até 45 dias de diferença. */
export function sameMove(base,m,f,date){
 const t=n=>n?base.findTeam(n)?.page||pageName(n):'',gap=Math.abs(new Date(m.date)-new Date(date));
 const to=t(f.team2),from=t(f.team1);if(!(gap<=45*864e5))return false;
 return (to?m.to?.page===to&&(m.to2?.page||'')===t(f.team2_2):!m.to&&!!from&&m.from?.page===from)&&norm(m.role2)===norm(f.role2);
}
/* Separa o que já chegou à Liquipedia do que só existe no gerador. */
export function pendingRows(base,entry){
 const all=parseRows(entry.code),rows=all.map(r=>({...r,pending:entry.id,people:r.people.filter(p=>!base.findPlayer(p.name,p.link,p.link?'':p.flag)?.moves.some(m=>sameMove(base,m,r,r.date_est||r.date)))})).filter(r=>r.people.length);
 const count=x=>x.reduce((n,r)=>n+r.people.length,0);return {rows,total:count(all),left:count(rows)};
}

/* ---------- Mercado da Bala ---------- */
/* Nomes do site que a Liquipedia registra de outro jeito. */
const SITE_TEAMS={'loud snickers':'LOUD','alpha7':'Alpha7 Esports','rush gaming':'RUSH Gaming (Mobile)','afrogames':'AFG E-Sports','axs fusion':'AXS','virtus pro':'Virtus.pro','vikings e-sports':'Vikings','movistar koi':'KOI'};
/* Nomes com que o site pode conhecer um time da Liquipedia, para achar o escudo. */
export const siteNames=t=>[...Object.entries(SITE_TEAMS).filter(([,v])=>norm(v)===norm(t.page)||norm(v)===norm(t.emit)||t.aliases.has(norm(v))).map(([k])=>k),norm(t.page),norm(t.emit),...t.aliases];
const noTeam=s=>/^(|sem (clube|equipe|time)( ?\/ ?f\/?a)?|f\/?a|free agent)$/.test(norm(s)),many=s=>/^varias origens$/.test(norm(s));
const letters=s=>norm(s).replace(/[^a-z0-9]/g,''),LEET={0:'o',1:'i',3:'e',4:'a',5:'s'},loose=s=>letters(s).replace(/(?<=[a-z])[01345](?=[a-z])/g,d=>LEET[d]).replace(/\d+/g,'').replace(/(.)\1+/g,'$1');
/* Nome do time no código: o que foi digitado vale quando é um apelido de outra fase da organização (SX GG, hoje SX Elite). */
export function teamText(t,typed){const a=norm(typed),b=norm(t.emit);return a.length>4&&a!==b&&!a.includes(b.split(' ')[0])&&t.aliases.has(a)?String(typed).trim():t.emit;}
export function siteTeam(base,name){if(noTeam(name)||many(name))return null;const known=SITE_TEAMS[norm(name)],t=base.findTeam(known||name);return {site:String(name).trim(),team:t,text:t?known?t.emit:teamText(t,name):String(name).trim()};}
/* Procura a pessoa pelo nome do site; grafias parecidas só valem para quem já passou pelo mesmo time. */
function sitePlayer(base,name,teams){
 const near=new Map();for(const t of teams)for(const m of t.moves)near.set(m.person,m.date);
 const recent=[...near].sort((a,b)=>b[1].localeCompare(a[1])).map(x=>x[0]),test=f=>{const k=f(name);return k.length>2&&recent.find(p=>[...p.names].some(n=>f(n)===k));};
 const known=test(letters)||test(loose);if(known)return known;
 const twins=base.namesakes(name).filter(p=>!p.flag||p.flag==='br').sort((a,b)=>b.last.localeCompare(a.last));
 return twins[0]||(base.namesakes(name).length===1?base.namesakes(name)[0]:null);
}
const isoDate=d=>{const m=String(d||'').match(/^(\d\d)\/(\d\d)\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:/^\d{4}-\d\d-\d\d$/.test(d||'')?d:'';};
const lanes=role=>{const r=norm(role);return /coach/.test(r)?'coach':/analista|analyst/.test(r)?'analyst':/manager|ceo|streamer/.test(r)?'other':'';};
/* Cada card do Mercado com o que já está e o que falta na Liquipedia. */
export function marketItems(base,entries){
 return (entries||[]).map(e=>{
  const from=siteTeam(base,e.timeOrigem),to=siteTeam(base,e.timeDestino),date=isoDate(e.atualizacao),limit=date?new Date(new Date(date)-60*864e5).toISOString().slice(0,10):'',mixed=many(e.timeOrigem),teams=[from?.team,to?.team].filter(Boolean);
  const people=String(e.jogador||'').split(/,\s*/).filter(Boolean).map(name=>{
   const player=sitePlayer(base,name,teams),on=(t,k)=>!!player&&!!t&&player.moves.some(m=>m.date>=limit&&k.some(x=>m[x]===t));let done=false,note='';
   if(!player)note='sem registro na Liquipedia';
   else if(to)done=!!to.team&&(player.teams.has(to.team)||on(to.team,['to','to2']));
   else if(from){const here=!!from.team&&player.teams.has(from.team);done=!here&&!!from.team&&player.moves.some(m=>m.from===from.team&&m.date>=limit||m.from===from.team&&m.to!==from.team);if(!here&&!done)note='não consta no '+from.text;}
   return {name,player,done,note,lane:lanes(e.role)};
  });
  const sure=norm(e.status)==='fechado';
  return {id:e.id,date,from,to,mixed,sure,status:e.status||'',role:e.role||'',sourceUrl:e.sourceUrl||'',people,missing:sure?people.filter(p=>!p.done).length:0};
 }).filter(x=>x.people.length&&(x.from||x.to));
}
/* Função e fonte de cada pessoa, tiradas das passagens do cadastro do site. */
export function tenureInfo(item,name,entries,leaving){
 const k=norm(name),mine=(entries||[]).filter(t=>norm(t.name)===k),hit=mine.find(t=>(leaving?t.end:t.start)?.date===item.date)||(mine.length===1?mine[0]:null);if(!hit)return {lane:'',url:''};
 const url=(leaving?hit.end:hit.start)?.date===item.date?(leaving?hit.departure?.sourceUrl:hit.sourceUrl)||'':'';
 return {lane:{player:'player',coach:'coach',analyst:'analyst',manager:'other'}[hit.role]||'',url:/^https?:\/\//.test(url)&&!/centralfreefire\.com\.br/.test(url)?url:''};
}

/* ---------- formato compacto do arquivo data/transfer-row-base.json ---------- */
export function packPages(pages){
 const table=[''],index=new Map([['',0]]),id=s=>{if(!index.has(s)){index.set(s,table.length);table.push(s);}return index.get(s);},out={};
 for(const [key,rows] of Object.entries(pages))out[key]=rows.map(r=>{const v=ROW_KEYS.map(k=>id(r[k]||''));while(v.length&&!v.at(-1))v.pop();return [r.date_est||r.date,r.people.map(p=>[p.name,p.flag,p.link].join('|').replace(/\|+$/,'')),...v];});
 return {table,pages:out};
}
export function unpackPages({table,pages}){
 const out={};for(const [key,rows] of Object.entries(pages))out[key]=rows.map(([date,people,...v])=>{const r={date,refs:[],people:people.map(s=>{const [name,flag='',link='']=s.split('|');return {name,flag,link};})};ROW_KEYS.forEach((k,i)=>r[k]=table[v[i]||0]);return r;});
 return out;
}
