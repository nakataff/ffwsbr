'use strict';
// Explicit roster IDs first; fallback only to unique Brazilian nickname + matching recorded team.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
function build(aliases,passagens,teamAliases,archives,staffIds=[],laff=null){
 const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ø/g,'o').replace(/[^a-z0-9]/g,'');
 const club=new Map();for(const [name,list] of Object.entries(teamAliases))for(const v of [name,...list])club.set(key(v),key(name));
 const ck=s=>club.get(key(s))||key(s);
 const names=new Map(),ids=new Set(aliases.players.map(p=>p.id));for(const p of aliases.players){if(p.id==='n-a')continue;for(const n of [p.name,...(p.aliases||[])]){const k=key(n);if(!k)continue;if(!names.has(k))names.set(k,new Set());names.get(k).add(p.id)}}
 const staff=new Set(staffIds),out={schema:1,players:{}};
 for(const d of archives){
  if(d.status!=='OFICIAL'||!['MUNDIAL','COPA_FF','LBFF_SERIE_B'].includes(d.family))continue;
  const name=d.family==='COPA_FF'?'Copa FF '+d.year:d.name;
  // Fora da final, a Série B registra só a última fase que a equipe jogou.
  const stages=d.family==='LBFF_SERIE_B'?d.standings||[]:[];
  for(const t of d.teams?.items||[]){
   const team=t.n||t.o;const cols=d.final?.cols||[];const pos=cols.indexOf('pos'),teamCol=cols.indexOf('team'),original=cols.indexOf('teamOriginal');
   const ranking=pos>=0?(d.final?.rows||[]).filter(r=>[r[teamCol],r[original]].some(v=>v&&[t.n,t.o,t.id].some(n=>n&&ck(n)===ck(v)))):[];const rank=ranking.length===1&&Number.isInteger(ranking[0][pos])&&ranking[0][pos]>0?ranking[0][pos]:null;
   const last=stages.filter(s=>s.rows.some(r=>r[s.cols.indexOf('team')]===t.n)).at(-1)?.title.split(' · ')[0];
   for(const p of t.p||[]){
    if(p.r&&p.r!=='player'||p.t&&p.t!=='player')continue;
    let id=p.personId;if(!id&&d.confirmedLinksOnly)continue;
    if(id&&!ids.has(id)&&!staff.has(id))continue;
    if(!id){if(String(p.f||'').toLowerCase()!=='br')continue;const matches=names.get(key(p.n));if(matches?.size!==1)continue;id=[...matches][0];const hist=passagens.players[id];if(!hist||![hist.currentTeam,...(hist.history||[]).map(x=>x.team)].some(v=>v&&ck(v)===ck(team)))continue;}
    const rows=out.players[id]||(out.players[id]=[]);if(rows.some(x=>x.eventId===d.id))continue;
    rows.push({eventId:d.id,edition:name,year:d.year,team,...(rank?{result:rank+'º lugar da equipe'}:last?{result:'Parou na '+last}:{}),status:'Elenco registrado',kills:null,matches:null,damage:null,assists:null});
   }
   // Comissão só com ligação confirmada; `role` diz que não foi como jogador.
   for(const p of d.confirmedLinksOnly?t.s||[]:[]){
    const id=p.personId,role=p.r||'coach';if(!id||!(ids.has(id)||staff.has(id)))continue;
    const rows=out.players[id]||(out.players[id]=[]);if(rows.some(x=>x.eventId===d.id&&x.role===role))continue;
    rows.push({eventId:d.id,edition:name,year:d.year,team,role,...(rank?{result:rank+'º lugar da equipe'}:last?{result:'Parou na '+last}:{}),status:'Comissão registrada',kills:null,matches:null,damage:null,assists:null});
   }
  }
 }
 // LAFF 2025 S1: só entra quem tem `personId` confirmado na planilha da edição.
 const groups=[...laff?.stages?.groups?.teams||[]].sort((a,b)=>b.points-a.points);
 for(const p of (laff?.players||[]).filter(p=>p.personId&&ids.has(p.personId))){
  const rank=groups.findIndex(t=>ck(t.team)===ck(p.team))+1,final=(laff.teams||[]).findIndex(t=>ck(t.team)===ck(p.team))+1;
  (out.players[p.personId]||(out.players[p.personId]=[])).push({eventId:'laff-2025-s1',edition:laff.competition,year:2025,team:p.team,...(final||rank?{result:(final||rank)+'º lugar da equipe'}:{}),status:'Elenco registrado',kills:p.kills,matches:p.matches,damage:null,assists:null});
 }
 return out;
}
const archives=fs.readdirSync(path.join(root,'novos-torneios')).filter(n=>/^(ffws-|copa-ff-|lbff-serie-b-|lbff-acesso-).*\.json$/.test(n)&&n!=='copa-ff-2026.json').sort().map(n=>read('novos-torneios/'+n));
const data=build(read('player-data/aliases.json'),read('player-data/passagens.json'),read('team-aliases.json'),archives,read('functions/career-staff-history.json').people.map(p=>p.id),read('laff-2025-s1-finals.json'));
const output=JSON.stringify(data)+'\n',target=path.join(root,'player-data/archive-participations.json');
if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==output)throw Error('Regenerate archive participations');}else fs.writeFileSync(target,output);
