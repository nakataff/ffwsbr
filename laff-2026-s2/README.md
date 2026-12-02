# LAFF 2026 S2 — preparação

Não integrar à main até autorização. Repositório público: não inserir planilha original, dados pessoais, jogadores ou datas sob embargo em nenhuma branch.

## Antes de publicar
1. Confirmar TEN EGGS TROOPS (lista pública) versus TEAM CL7 (TOP 12) e nomenclaturas das equipes. 
2. Inserir logo oficial e escudos em /laff-2026-s2/assets/ e preencher logo em dados.json.
3. Após autorização, preencher exclusivamente dados públicos e ativar as flags release correspondentes. As três etapas são estrutura herdada da S1; confirmar formato e regras oficiais, incluindo desempates e fórmula do MVP (atualmente ranking inicial por abates).
4. Revisar com dados reais, testar visualmente, atualizar versões de cache e integrar branch. O menu da Central já está preparado nesta branch.

## Esquema
- players: [{id,teamId,name,role,photo}]
- dates: [{phase,label,datetime}]
- matches: [{id,phase,day,drop,map,teams:[{teamId,points,kills,position}],players:[{playerId,kills,damage,assists}]}]
- selections: [{label,players:[{playerId,role}]}]
- phases: [{id,name}]; format: texto autorizado.

Ausências são representadas por travessões ou mensagem de aguardo. A S1 permanece independente.
