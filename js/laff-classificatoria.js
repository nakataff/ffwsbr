/* Both splits play 18 matches per team and use the same qualification cutoffs. */
(()=>{
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const zones=[
  {last:6,label:'Final',color:'green',rule:'1º ao 6º · Direto para a final'},
  {last:18,label:'Repescagem',color:'yellow',rule:'7º ao 18º · Repescagem'},
  {last:Infinity,label:'Eliminado',color:'red',rule:'19º ao 24º · Eliminação'}
 ];
 window.renderLaffQualifier=function(rows,{group='',openTeam=false,extras='',periodLabel=''}={}){
  const partial=rows.some(r=>r.matches<18),extraStats=!periodLabel&&rows.some(r=>Number.isFinite(r.damage)||Number.isFinite(r.assists));
  const body=rows.flatMap((team,index)=>{
   if(group&&team.group!==group)return [];
   const pos=index+1,zone=periodLabel?null:zones.find(z=>pos<=z.last);
   const cell='<img loading="lazy" alt="" width="26" height="26" src="'+escape(team.logo||'/escudo.webp')+'" onerror="this.onerror=null;this.src=\'/escudo.webp\'"><span>'+escape(team.name)+'</span>';
   return ['<tr class="'+(zone?'laff-row-'+zone.color:'laff-row-period')+'"><td>'+pos+'</td><td class="laff-table-team">'+(openTeam?'<button class="qual-team" data-qual-team="'+escape(team.name)+'">'+cell+'</button>':'<span class="qual-team">'+cell+'</span>')+'</td>'+[team.group,team.points,team.booyahs,team.kills,team.matches,...(extraStats?[team.damage?.toLocaleString('pt-BR')??'—',team.assists?.toLocaleString('pt-BR')??'—']:[])].map((v,i)=>'<td'+(i===1?' class="season-points"':'')+'>'+escape(v)+'</td>').join('')+(zone?'<td><span class="laff-status-pill">'+zone.label+'</span></td>':'')+'</tr>'];
  }).join('');
  return '<div class="qual-head"><h2>'+escape(periodLabel||'Classificatória')+'</h2><strong>'+rows.length+' equipe(s)</strong></div><p class="qual-note">'+(periodLabel?'Resultados do recorte selecionado, ordenados por pontos, Booyahs e abates.':(partial?'Classificação parcial. As faixas indicam a situação atual.':'Classificação final.')+' Cada equipe disputa 18 quedas.')+'</p><div class="qual-scroll table-container"><table class="qual-table laff-table laff-classificacao-table"><thead><tr>'+['#','Equipe','GP','PTS','B!','K','Q',...(extraStats?['Dano','Assist.']:[]),...(periodLabel?[]:['Status'])].map(v=>'<th scope="col">'+v+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+(periodLabel?'':'<div class="qual-legend">'+zones.map(z=>'<span class="laff-row-'+z.color+'">'+z.rule+'</span>').join('')+'</div>')+extras;
 };
 document.addEventListener('click',event=>{const team=event.target.closest('[data-qual-team]');if(team)window.openLAFFTeamProfile?.(team.dataset.qualTeam)});
})();
