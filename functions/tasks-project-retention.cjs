(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFF_TASKS_PROJECT_DELIVERIES=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const TTL=7*24*60*60*1000;
const expired=(r,now)=>!!r.deletedAt&&Number.isFinite(Date.parse(r.deletedAt))&&Date.parse(r.deletedAt)+TTL<=now;
const activeProject=(s,id)=>s.projects?.some(p=>p.id===id&&!p.deletedAt);
const activeCompany=(s,id)=>s.projectCompanies?.some(c=>c.id===id&&!c.deletedAt&&activeProject(s,c.projectId));
function purge(s,now=Date.now()){
 const tombstones=s.projectPurged|| (s.projectPurged=[]),ids=new Set(tombstones.map(r=>r.id)),add=(kind,id)=>{const key=kind+':'+id;if(!ids.has(key)){ids.add(key);tombstones.push({id:key});}};
 for(const p of s.projects||[])if(expired(p,now))add('project',p.id);
 for(const c of s.projectCompanies||[])if(expired(c,now)||ids.has('project:'+c.projectId))add('company',c.id);
 const before=JSON.stringify([s.projects,s.projectCompanies,s.projectNetworks,s.projectFields,s.projectPosts,s.projectGoals,s.tasks?.map(t=>[t.projectId,t.companyId]),s.templates?.map(t=>[t.projectId,t.companyId])]);
 s.projects=(s.projects||[]).filter(p=>!ids.has('project:'+p.id));
 s.projectCompanies=(s.projectCompanies||[]).filter(c=>!ids.has('company:'+c.id)&&!ids.has('project:'+c.projectId));
 const companies=new Set(s.projectCompanies.map(c=>c.id));
 s.projectNetworks=(s.projectNetworks||[]).filter(n=>companies.has(n.companyId));
 const networks=new Set(s.projectNetworks.map(n=>n.id));
 s.projectFields=(s.projectFields||[]).filter(f=>networks.has(f.networkId));
 s.projectPosts=(s.projectPosts||[]).filter(p=>companies.has(p.companyId));
 s.projectGoals=(s.projectGoals||[]).filter(p=>companies.has(p.companyId));
 for(const t of [...(s.tasks||[]),...(s.templates||[])]){if(ids.has('project:'+t.projectId)){t.projectId='';t.companyId='';}else if(ids.has('company:'+t.companyId))t.companyId='';}
 return before!==JSON.stringify([s.projects,s.projectCompanies,s.projectNetworks,s.projectFields,s.projectPosts,s.projectGoals,s.tasks?.map(t=>[t.projectId,t.companyId]),s.templates?.map(t=>[t.projectId,t.companyId])]);
}
function totals(rows){const planned=rows.reduce((n,r)=>n+r.planned,0),done=rows.reduce((n,r)=>n+r.done,0);return {planned,done,pending:planned-done,percent:planned?Math.round(done/planned*100):0}}
function validDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v}
function validatePost(r){const title=String(r.title||'').trim(),account=String(r.account||'').trim().replace(/^@+/,'').toLowerCase(),date=String(r.date||''),planned=Number(r.planned),done=Number(r.done);if(!title||title.length>200||!account||!/^[a-z0-9._]{1,30}$/.test(account)||!validDate(date)||!Number.isInteger(planned)||planned<1||planned>10000||!Number.isInteger(done)||done<0||done>planned)throw Error('Informe data, post, @ do Instagram e quantidades válidas (concluídos até o previsto).');const format=String(r.format||'feed'),approval=String(r.approval||'none'),link=String(r.link||'').trim();if(!['feed','stories','reels','carrossel','outro'].includes(format)||!['none','pending','approved','changes'].includes(approval))throw Error('Formato ou aprovação inválidos');if(link){const u=new URL(link);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||link.length>2000)throw Error('Link de publicação inválido');}return {title,account,date,planned,done,format,approval,link};}
function validateGoal(r){const month=String(r.month||''),account=String(r.account||'').trim().replace(/^@+/,'').toLowerCase(),target=Number(r.target);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||account&&!/^[a-z0-9._]{1,30}$/.test(account)||!Number.isInteger(target)||target<1||target>100000)throw Error('Informe mês, perfil e meta válidos.');return {month,account,target};}
function calendar(month){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return [];const y=Number(month.slice(0,4)),m=Number(month.slice(5)),first=new Date(Date.UTC(y,m-1,1)),count=new Date(Date.UTC(y,m,0)).getUTCDate();return [...Array((first.getUTCDay()+6)%7).fill(null),...Array.from({length:count},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))];}
function trash(s,now=Date.now()){return [...(s.projects||[]).filter(p=>p.deletedAt).map(p=>({...p,kind:'project'})),...(s.projectCompanies||[]).filter(c=>c.deletedAt).map(c=>({...c,kind:'company',parent:s.projects.find(p=>p.id===c.projectId)?.name||''}))].filter(r=>!expired(r,now)).sort((a,b)=>Date.parse(b.deletedAt)-Date.parse(a.deletedAt));}
return {TTL,expired,activeProject,activeCompany,purge,totals,validatePost,validateGoal,calendar,trash};
});
