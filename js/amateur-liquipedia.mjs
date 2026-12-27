// Reads the source of a Liquipedia tournament page; loaded only when one is pasted in admin-amadores.
const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
// Team codes used by the Free Fire wiki, with the name that the site knows.
const CODES={ast:'Antisocial Team',futd:'Fury United',fx:'Fluxo W7M','fx w7m':'Fluxo W7M',a7:'Alpha7',ts:'Team Solid',inf:'Influence Rage',cvs:'Civis',six8:'Six Eight',tc7:'Team Cauan7',lps:'LOOPS',rsh:'RUSH Gaming','rsh m':'RUSH Gaming',rise:'Rise Gaming',foc:'Faz o C','faz o c':'Faz o C'};

// Splits "{{Name|a|b=c}}" at its own level only; nested templates stay as text inside the arguments.
function templates(text){
 const found=[];
 for(let i=text.indexOf('{{');i>=0;i=text.indexOf('{{',i)){
  let depth=0,links=0,start=i+2;const parts=[];
  for(;i<text.length;i++){
   const pair=text.substr(i,2);
   if(pair==='{{'){depth++;i++;}
   else if(pair==='}}'){i++;if(!--depth){i++;break;}}
   else if(pair==='[['){links++;i++;}
   else if(pair===']]'){links=Math.max(0,links-1);i++;}
   else if(text[i]==='|'&&depth===1&&!links){parts.push(text.slice(start,i));start=i+1;}
  }
  parts.push(text.slice(start,depth?i:i-2));
  const node={name:parts.shift().trim().toLowerCase().replace(/[_\s]+/g,' '),args:{},list:[]};
  for(const part of parts){const named=part.match(/^\s*([\w\s-]+?)\s*=([\s\S]*)$/);if(named)node.args[named[1].toLowerCase()]=named[2].trim();else node.list.push(part.trim());}
  node.children=[...node.list,...Object.values(node.args)].filter(v=>v.includes('{{')).flatMap(templates);
  found.push(node);
 }
 return found;
}
const all=(nodes,name,skip)=>nodes.flatMap(n=>skip?.test(n.name)?[]:[...(name.test(n.name)?[n]:[]),...all(n.children,name,skip)]);
const plain=v=>String(v||'').replace(/\{\{[\s\S]*\}\}/g,'').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g,'$1').replace(/\[https?:\S+\s*([^\]]*)\]/g,'$1').replace(/<[^>]*>/g,' ').replace(/'{2,}/g,'').replace(/\s+/g,' ').trim();
const label=n=>plain(n.list.find(v=>v&&!v.includes('{{'))||n.args.template||n.args.name);
const vague=v=>!key(v)||/^(tbd|tba|bye|\?+)$/i.test(v);
const fullName=name=>CODES[name.toLowerCase()]||name.replace(/\s*\([^)]*\)\s*$/,'').trim();
const bare=name=>key(fullName(name).replace(/\b(e-?sports?|gaming|team|gg)\b/ig,''))||key(name);

// Results use codes and rosters use names: exact match first, then initials, beginning and letters in order.
function matcher(teams){
 const names=teams.flatMap(t=>[t.name,...t.other||[]]),owner=teams.flatMap((t,i)=>[t.name,...t.other||[]].map(()=>i)),cache=new Map(),tests=[
  (c,n)=>key(c)===key(n)||key(fullName(c))===key(fullName(n)),(c,n)=>bare(c)===bare(n),
  (c,n)=>key(c)===fullName(n).split(/\s+/).map(w=>key(w)[0]||'').join('').toLowerCase()+(n.match(/\d+$/)?.[0]||''),
  (c,n)=>key(c).length>1&&(key(n).startsWith(key(c))||bare(n).startsWith(key(c))),
  (c,n)=>{const word=key(c),whole=key(n);if(word.length<2||word[0]!==whole[0])return false;let at=0;for(const letter of whole)if(letter===word[at])at++;return at===word.length;}
 ];
 return code=>{
  if(!cache.has(code)){let hit=-1;for(const test of tests){const hits=[...new Set(names.flatMap((n,i)=>test(code,n)?[owner[i]]:[]))];if(hits.length===1){hit=hits[0];break;}if(hits.length)break;}cache.set(code,hit);}
  return cache.get(code);
 };
}
// "GYOMEI|link=Trap" is Trap under another nick, so the linked page names the player.
// "Prozin|link=Prozin (Brazilian Player)" is the same nick, and the wiki knows someone else who uses it.
function identity(played,link){
 const page=plain(link).replace(/_/g,' ').split('/').pop().trim(),name=page.replace(/\s*\([^)]*\)\s*$/,'').trim();
 return {played,name:key(name)&&key(name)!==key(played)?name:played,shared:/\(.+\)/.test(page)};
}
function rosters(tree){
 const nick=p=>plain(p.list[0]||p.args.name||p.args.id),plays=p=>!/staff|former/i.test(p.args.type||'')&&!/coach|analyst|manager/i.test(p.args.role||'');
 const teams=all(tree,/^(team)?opponent$/).filter(o=>o.args.players).map(o=>({name:label(o),players:all(o.children,/^person$/).filter(plays).map(p=>identity(nick(p),p.args.link))}));
 for(const card of all(tree,/^team ?card$/))teams.push({name:plain(card.args.team),other:[plain(card.args.link)].filter(v=>key(v)),players:Object.keys(card.args).filter(k=>/^p\d+$/.test(k)).map(k=>identity(plain(card.args[k]),card.args[k+'link']))});
 return teams.filter(t=>!vague(t.name)).map(t=>{const list=t.players.filter(p=>!vague(p.played));return {...t,people:list,players:[...new Set(list.map(p=>p.name.slice(0,60)))].slice(0,15),shared:list.filter(p=>p.shared).map(p=>p.name)};});
}
const AWARD=/award/,SLOT=/^(slot|.*prize ?pool ?slot.*)$/,OPPONENT=/^(team|solo)?opponent$/;
function prizePlaces(tree){
 const places=[];let next=1;
 for(const slot of all(all(tree,/prize ?pool/,AWARD).filter(n=>!SLOT.test(n.name)&&!/start|end/.test(n.name)).flatMap(n=>n.children).concat(tree),SLOT,/award|teamparticipants/)){
  if(slot.args.award||places.some(p=>p.slot===slot))continue;
  const place=Number(slot.args.place?.match(/\d+/)?.[0])||next,names=slot.children.filter(n=>OPPONENT.test(n.name)).map(label),old=names.length?names:slot.list.filter(v=>v&&!v.includes('{{')).map(plain);
  for(const name of old)places.push({slot,name,place});
  next=place+Math.max(1,Number(slot.args.count)||old.length);
 }
 return places.filter(p=>!vague(p.name));
}
// Without a filled prize table, the last scored stage of the page gives the ranking.
function scoredPlaces(tree){
 const number=v=>Number(String(v??'').replace(',','.'))||0;
 for(const stage of all(tree,/^(bracket|matchlist|match|ffastandings)$/,/^teamparticipants$/).reverse()){
  const total=new Map();let scored=false;
  for(const table of stage.name==='ffastandings'||stage.name==='match'?[stage]:all(stage.children,/^match$/)){
   for(const o of all(table.children,/^teamopponent$/)){
    const name=label(o);if(vague(name))continue;let points=number(o.args.startingpoints);
    for(const [k,v] of Object.entries(o.args)){
     if(/^r\d+$/.test(k)&&v){points+=number(v);scored=true;}
     if(/^m\d+$/.test(k))for(const score of templates(v)){
      if(score.args.p){points+=number(score.args.p);scored=true;}
      else if(score.list[0]){points+=number(table.args['p'+score.list[0]])+number(score.list[1])*(table.args.p_kill===undefined?1:number(table.args.p_kill));scored=true;}
     }
    }
    total.set(name,(total.get(name)||0)+points);
   }
  }
  // A loose match belongs to a bigger stage, which is the one that counts.
  if(stage.name!=='match'&&scored&&total.size>1)return [...total].sort((a,b)=>b[1]-a[1]).map(([name],i)=>({name,place:i+1}));
 }
 return [];
}
function address(box){
 const site=box.web||box.website||'';if(/^https?:\/\//.test(site))return site.split(/\s/)[0].replace(/^http:/,'https:');
 const yt=box.youtube;if(yt)return 'https://www.youtube.com/'+(/^(channel|c|user)\/|^@/.test(yt)?yt:'@'+yt);
 return box.twitch?'https://www.twitch.tv/'+box.twitch:box.instagram?'https://www.instagram.com/'+box.instagram+'/':'';
}

export function parseLiquipedia(source){
 if((String(source).match(/\{\{\s*infobox[ _]league/ig)||[]).length>1)throw Error('Há mais de um torneio no texto. Cole uma página de cada vez.');
 const text=String(source).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/<!--[\s\S]*?(-->|$)/g,'').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/gi,'').replace(/<\/?(nowiki|noinclude|includeonly)[^>]*>/gi,'');
 const tree=templates(text),box=all(tree,/^infobox league$/)[0]?.args||{},day=v=>v?.match(/^\d{4}(-\d{2})?(-\d{2})?/)?.[0]||'';
 const teams=rosters(tree),find=matcher([...teams]),listed=prizePlaces(tree),// In Champion Rush the title does not go to the highest score, so points alone say nothing.
  scored=listed.length||/champion ?rush/i.test(text)?[]:scoredPlaces(tree);
 for(const {name,place} of listed.length?listed:scored){
  const at=find(name),team=at>=0?teams[at]:teams.find(t=>key(t.name)===key(name));
  if(!team)teams.push({name,players:[],place});else{team.place??=place;if(!/[A-Z]/.test(team.name)&&key(team.name)===key(name))team.name=name;}
 }
 for(const t of teams)if(!/[A-Z]/.test(t.name)&&!CODES[t.name.toLowerCase()])t.name=t.name.toUpperCase();
 const award=all(tree,SLOT).find(s=>/\bmvp\b|most valuable/i.test(s.args.award||'')),winner=award&&(award.children.find(n=>OPPONENT.test(n.name))||award),played=winner&&label(winner);
 const nick=played&&(winner.args.link?identity(played,winner.args.link).name:teams.flatMap(t=>t.people||[]).find(p=>key(p.played)===key(played))?.name||played);
 const logos=[];
 for(const k of ['icondark','icon','imagedark','image']){
  const file=plain(box[k]).replace(/^file:/i,'').replace(/ /g,'_');if(!/\.(png|jpe?g|webp|svg)$/i.test(file)||logos.some(l=>l.file===file))continue;
  const mode=/dark/i.test(file)||/dark$/.test(k)?'darkmode':/light/i.test(file)||box[k+'dark']?'lightmode':'';
  logos.push({file,label:(k.startsWith('icon')?'Ícone':'Logo')+(mode?' '+mode:'')});
 }
 return {
  name:(plain(box.name)||plain(text.match(/\{\{DISPLAYTITLE:([^}]*)\}\}/i)?.[1])).slice(0,100),date:day(box.edate)||day(box.date)||day(box.sdate),
  organizer:['organizer','organizer1','organizer2','organizer3'].map(k=>plain(box[k])).filter(Boolean).join(' / ').slice(0,80),link:address(box),
  logos,mvp:nick&&!vague(nick)?nick.slice(0,60):'',scored:!!scored.length,
  teams:teams.map(t=>({name:(fullName(t.name)||t.name).slice(0,100),names:[...new Set([t.name,...t.other||[],fullName(t.name),fullName(t.name).replace(/\b(e-?sports?|gaming|team|gg)\b/ig,'').trim()])].filter(n=>key(n)).map(n=>n.slice(0,100)),place:t.place??null,players:t.players,shared:t.shared||[]})).sort((a,b)=>(a.place??100)-(b.place??100)).slice(0,48)
 };
}
