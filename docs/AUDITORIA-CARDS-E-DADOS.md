# Auditoria de cards, rankings e perfis — Central Free Fire

Revisão inicial: 14/12/2026. Ler antes de alterar dados ou cards do Hall da Fama, gerador de cards, páginas de jogador e equipe. Complementa [MAPA-DADOS.md](MAPA-DADOS.md) e [cards-compartilhaveis.md](cards-compartilhaveis.md).

## Fontes e prioridade

| Informação | Fonte | Regra |
|---|---|---|
| Abates/quedas nacionais anteriores à S2 | `lbffData.json` | Uma edição por jogador, não somar LAFF, Copa, EWC ou Mundial ao Hall nacional. |
| WB 2026 S2 | `ffws-br-2026-s2/hall-player-stats.json` (Hall); `player-stats.json` (perfis) | Conferir sincronização; não contar duas vezes. |
| Equipe por edição | `player-data/edition-teams.json` e equipe explícita na fonte | Completar lacunas somente por elenco oficial em `novos-torneios/` e identidade confirmada. |
| Identidade do jogador | `player-data/aliases.json`, `player-data/routes.json` | ID, depois alias único; não escolher primeiro homônimo. |
| Passagens de carreira | `player-data/passagens.json`, `player-data/card-team-history.json`, cadastro de carreiras | Distinguir jogador e comissão; equipes e edições são contagens diferentes. |
| Histórico nacional LAFF | `player-data/laff-national-history.json` | Regerar após alterar vínculos; manter LAFF separada. |
| Colocação coletiva | `ranking-data/hall-edition-placements.json`, `novos-torneios/`, `ffws-br-2026-s1/stages.json`, `ffws-br-2026-s2/career-summary.json` | Distinguir final, classificatória, segunda fase, classificação atual. |
| Ranking por organização | `team-data/player-team-career.json` | Somar partidas pela organização, não a carreira inteira. |
| Temporada 2026 por equipe | `team-data/annual-player-stats-2026.json` e fontes dos torneios | Preservar ID, competição, equipe e métricas ausentes. |
| Perfis/ano | `player-data/s2/`, `player-data/historical.json`, perfis básicos e bridges LAFF/Copa/Mundial/EWC | Mesclar cópias da mesma edição sem somar duas vezes. |

## Identidade, equipes e splits

- Preferir ID explícito; normalização de acentos, espaços e pontuação é para busca. Não aproximar por prefixo, retirar números do nick ou trocar 0 por O como regra de identidade. Alias ambíguo exige confirmação pelo elenco e edição; nunca escolher o primeiro resultado.
- Não usar o time atual para completar equipe histórica. Manter nome/escudo da época. Fluxo e Fluxo W7M são uma identidade com mudança de nome; W7M Esports é outra organização.
- Dois times no mesmo campo (Corinthians / Team One) não autorizam distribuir o total a ambos. Sem dados por passagem, preservar o composto e deixar colocação desconhecida.
- LBFF 1 a 9, WB 2024 F1/F2 e WB 2025/2026 S1/S2 são chaves distintas. FFWS Brasil e WB podem ser equivalentes na mesma edição.
- WB 2024 F1 usa classificação da Fase 1; F2 usa exclusivamente a Grande Final de 12 equipes. Nunca herdar a classificação de grupos na F2.
- WB 2026 S1/S2 usam posição oficial da final. Não finalistas têm posição de classificatória com rótulo em `stageByEdition`. Na S2 respeitar Champion Rush, não ordenar por pontos brutos.
- `aliasesByEdition` permite equivalências históricas locais (SANREAL/Santos Real; REALES/Real E-sports; ANGELS OUTPLAY/Angels na LBFF 8; Miners etc.). Não promover equivalências locais a fusões globais.

## Estatísticas e ranking

- Ranking individual: comparar todos os registros elegíveis antes de busca, paginação e filtros de exibição. Nos indicadores opcionais, empates recebem a mesma posição (1 + valores estritamente maiores); rankings ordenáveis existentes mantêm seus desempates.
- Média = soma de abates / soma de quedas; nunca média das médias. Zero abates com quedas registradas é zero real; ausência é “—”, não zero.
- Mínimo de quedas é filtro de elegibilidade explícito. A média sem mínimo pode favorecer jogadores de poucas quedas; informar o escopo.
- Primeiras N quedas de um comparador não equivalem ao ranking de uma edição inteira. Colocação coletiva nunca é individual. Não criar ranking de LAFF/Mundial/EWC com a base nacional.
- Os indicadores opcionais ficam desmarcados por padrão. Card de jogador usa uma única edição para posições individuais; card coletivo usa fonte própria. Dados da página e da imagem devem coincidir. Manter centralfreefire.com.br visível e margens adequadas ao mobile.

## Arquivos consumidores

- Hall e comparadores: `js/hall-fame-lite.min.js`; evolução/exportação: `js/hall-evolution-export.js`; editor: `js/hall-card-studio.js`.
- Jogador e gerador: `js/player-page.min.js`, `js/player-year-history.js`, `js/player-profile-insights.js`.
- Equipe: `js/team-page-fast.min.js`, `js/team-profile-model.js`, `js/historical-teams.min.js`.
- Bridges complementares: `js/laff-career-bridge.js`, `js/laff-team-profile-bridge.js`, bridges Copa e Mundial.

## Checklist antes de publicar

1. Executar `node scripts/audit-card-data.cjs --check`; usar `--json` para listar cada pendência. A auditoria é somente leitura. Avisos históricos não devem ser ocultados para obter aprovação.
2. Conferir TATU13 (7 edições nacionais, 589 abates, 580 quedas, 12º em abates na LBFF 8), Fac/F4K, Noda, Lost, Gus, Goabe7, GØDKILL, homônimos, ex-jogadores e LAFF sem registro nacional.
3. Conferir LBFF 5/6/7/8, WB 2024 F1/F2, WB 2026 S1/S2, não finalista, campeão, vice, troca de nome e ausência de escudo.
4. Testar busca versus ranking inteiro, recortes de uma/várias edições, dois jogadores no comparador, mínimo de quedas, empates e métricas ausentes.
5. Comparar perfil do jogador, equipe, Hall e PNG exportado no mesmo recorte. Testar mobile e desktop.
6. Verificar versões de cache em index.html, site-shell-fast.min.js, jogador.html, gerador-de-card.html, equipe.html, equipe-historica.html e URLs de dados. Regerar índices derivados quando necessário.
7. Rodar testes e conferir logs de Actions e publicação Cloudflare; workflow com falha não confirma deploy.

Comandos locais (dependências conforme workflows existentes):

```sh
node scripts/audit-card-data.cjs --check
node scripts/audit-card-data.cjs --json > /tmp/auditoria-cff.json
node scripts/build-laff-national-history.cjs
node scripts/build-card-team-history.cjs
node --test test/hall-edition-teams.test.cjs test/hall-card-studio.test.cjs test/hall-evolution-export.test.cjs test/player-year-history.test.cjs test/player-archive-participations.test.cjs test/team-profile.test.cjs
```

Revisar diffs dos geradores antes de commit. O script de auditoria não escreve arquivos: aponta lacunas, aliases ambíguos, conflitos e diferenças entre índices. O workflow Audit card and profile data executa a auditoria em mudanças relevantes.

## Revisão de 14/12/2026

- Revisão anterior recuperou 128 vínculos por edição, incluindo as sete edições do Tatu. Esta revisão reconciliou 44 novos registros e 1 existente no ranking por organização; quatro conflitos/reduções potenciais foram preservados para conferência.
- WB 2026 S2 ampliada de 1 para 14 colocações; S1 de 12 para 16, distinguindo classificatória para não finalistas. Aliases locais resolvem posições anteriormente ausentes.
- Hall: busca preserva posição no ranking; cards oferecem colocação individual e coletiva opcional, conforme recorte.
- Jogador: registro duplicado completa equipe ausente; 2024 F1/F2 permanecem separados. Correspondências ambíguas não escolhem outro perfil automaticamente. Indicadores opcionais por edição no gerador.
- Time: vínculo por ID/alias único, sem remoção de números; métricas ausentes não viram zero em cards de elenco/fase; opção de posições da WB S2 compara toda a base. Páginas históricas rotulam números gerais da carreira como tais.
- Limites: não foram inventados resultados sem fonte, nem solucionados todos os homônimos e registros compostos. A reconciliação conservadora não substitui regeneração integral dos índices com identidade validada. Auditoria não garante que toda edição tenha posição individual ou coletiva disponível.
- A execução anterior de Actions registrou falhas de catálogos/arquivos gerados e testes de assets/LAFF. Resolver separadamente e confirmar publicação.

## Comparação de desempenho entre épocas (14/12/2026)

- A seção Contexto histórico dos abates e o comparador usam as mesmas linhas de LBFF/WB já carregadas no Hall, sem novas consultas. A LBFF 2 não foi realizada; não é uma edição ausente do acervo e não deve ser criada ou estimada.
- Participação mínima padrão: ceil(50% × maior número de quedas observado entre jogadores daquela edição). Alternativas 0%, 75%, 100%; 0% ainda exige pelo menos uma queda. Não confundir o máximo registrado com o calendário oficial de todas as equipes.
- Mediana K/Q = valor central das taxas individuais dos elegíveis; média ponderada = soma(kills)/soma(quedas) dos elegíveis. Mediana de abates totais é separada da mediana K/Q. Abates registrados somam as linhas da base, não necessariamente todas as eliminações reais do torneio.
- Índice relativo = 100 × K/Q do jogador / referência da edição (mediana ou média ponderada). Média equivalente = índice/100 × referência da edição-alvo. É uma projeção de normalização de época, não um resultado real nem previsão. Abates esperados = referência × quedas do jogador; excedente = abates reais − esperados.
- Top 1 e último elegível são extremos da taxa K/Q, não dos abates brutos. Distância = top K/Q − jogador K/Q; vantagem = jogador K/Q − último K/Q. Faixa 0–100 = 100 × (taxa − mínimo)/(máximo − mínimo), indefinida se extremos iguais. Percentil = 100 × (número abaixo + metade dos empatados)/número elegível. Posição = 1 + número estritamente superior. Não exibir ranking elegível e distâncias para jogador abaixo do mínimo; índice e projeção podem aparecer com aviso de baixa amostra. Divisão por zero ou falta de dados retorna travessão.
- Colocação no split (abates, quedas, média sem mínimo, posição da equipe) continua separada da posição entre elegíveis. Em comparação equiparada por primeiras N quedas, não atribuir indicadores individuais do split completo ao recorte. Referências coletivas permanecem identificadas como da edição inteira.
- Predefinições do editor: tradicional, desempenho entre épocas, Top 1 x último elegível, ranking e percentil, abates esperados. Os indicadores também são selecionáveis individualmente. Posições e distância do topo usam menor como melhor; referências estatísticas e nomes são neutros. O card deve registrar mínimo, referência e edição-alvo.
- Testes: node --test test/hall-relative-analysis.test.cjs. Funções puras delimitadas em js/hall-fame-lite.min.js; cache por edição e mínimo, invalidado em build().

## Ranking MVP corrigido e carreira (14/12/2026)

- A seção principal lista jogadores, por padrão atuações individuais em todos os splits, 10 por página. Recortes: edição, ano, LBFF, WB e carreira nacional; busca preserva a posição original. Tabela de medianas permanece recolhida. MVP corrigido é indicador estatístico de abates, não premiação oficial.
- Agregação: índice = 100 × soma(kills da edição / referência K/Q da edição) / soma(quedas das edições elegíveis). Cada queda tem peso igual; não usar média simples dos índices. Média corrigida = índice/100 × referência da edição-alvo. Só entram participações que atingiram o mínimo da própria edição e têm referência positiva. Ranking mostra abates/quedas reais das participações elegíveis; card individual distingue totais reais completos e cobertura elegível.
- Card de ranking preserva página e posições; botão individual abre recorte independente (carreira nacional, LBFF, WB, ano ou split). Resumo do Hall também oferece presets de carreira corrigida e abates esperados, incluindo recortes personalizados por split. Não misturar LAFF ou Mundial com a base nacional.

- Ranking geral é a visualização inicial: uma linha por jogador reconhecido no Hall, agregando LBFF e WB. Botões gerais/por split e filtro opcional de 1, 2, 3, 5 ou 10 edições elegíveis. Reclassificar após o filtro de elegibilidade, antes da busca/paginação. Card acompanha o recorte e o mínimo selecionados. A identidade permanece vinculada ao cadastro do Hall; aliases históricos não confirmados não são unidos automaticamente.

## Premiações individuais (14/12/2026)

Fonte compartilhada: `player-data/titles-local.json`, com `playerId` e aliases confirmados nos novos registros. O carregador `js/individual-awards.js` normaliza nomes e deduplica fontes locais/remotas, exclui MVA da contagem de conquistas, preservando os registros brutos das rodadas. Jogador Revelação = Revelation Player; Seleção da WB = Favorite Roster; MVP Fase Regular e MVP da Grande Final permanecem prêmios distintos. LUUUKING aparece como Coach na seleção da WB; não conta como conquista de atleta no card. Prêmios de 2024 são da edição anual, não atribuídos artificialmente às fases F1/F2. Equipes históricas são as da premiação, inclusive Fluxo antes da mudança de marca. Não inventar datas de entrega. Perfis atuais e históricos e gerador individual usam a mesma fonte; os dados do Mundial permanecem separados. Bloco final fornecido sem cabeçalho associado à WB 2024 pelo registro anterior de Favorite Roster de LUUUKING. Confirmação do administrador: a LBFF 2 não foi realizada. A LBFF 9 e a WB 2024 não tiveram premiação de Jogador Revelação; essas ausências são intencionais, não pendências de dados. Não criar registros artificiais. Outras categorias não enviadas permanecem sem confirmação.

## Gerador de cards de equipes (15/12/2026)

- Entradas: perfil atual, histórico e gerador geral. `js/team-card-model.js` calcula snapshots; `js/team-card-generator.js` carrega sob demanda o índice e somente os torneios onde a organização aparece, além das bases de estatísticas compartilhadas. O editor Hall é reutilizado, com indicadores do time, escudo e fotos opcionais, temas e formatos.
- Recortes por edição, ano, LBFF, WB, LAFF, internacional, carreira e edições customizadas. As duas janelas de WB 2024 são separadas; o anual usa a campanha consolidada e evita duplicação no acumulado. Colocações são acompanhadas da fase; abates e quedas da equipe não são obtidos pela soma de quedas individuais. Abates individuais registrados e estatísticas de final são indicadores separados. Ausência = travessão.
- Elencos inscritos vêm dos torneios; vínculos históricos são resolvidos por ID/alias único e edição. Estreia nacional e pelo time são primeiros registros conhecidos, não estreia comprovada. Origem/destino são observações de passagens anteriores/posteriores no acervo nacional, não transferências confirmadas. Staff e jogadores sem quedas são opcionais. Nome e escudo do Fluxo antes de 2026 seguem a marca da época; outros escudos usam o acervo/resolvedor, sem inventar versões históricas.

- Predefinição de movimentações compara os elencos nacionais adjacentes registrados: permaneceu, novo no elenco ou ausente no atual. Não equivale a contratação/desligamento confirmado. O editor inclui grade de elenco, escudo personalizado e foto opcional. Os totais acumulados eliminam duplicação de WB 2024 mesmo em recortes customizados. Rankings de abates históricos usam todas as linhas estatísticas da edição, e não apenas os jogadores com time identificado.

- Estreia também consulta participações estatísticas nacionais sem time identificado; não marcar como estreante quem já possui registro. Catálogo incorpora equipes recentes da LAFF e Mundial. Apelidos LAFF específicos são aplicados só nas fontes LAFF. Nome exibido e indicadores coletivos podem ser ajustados manualmente no editor avançado, sem mudar a base de dados.

- Editor de equipe inline no gerador geral e perfis de equipe, reutiliza renderização Hall sem modal; o Hall da Fama mantém seus diálogos. Recorte e comissão técnica são aplicados no painel acima do editor. As colunas de estreia foram removidas do card; metadados de estreia continuam para o selo opcional ESTREANTE junto ao nome (primeiro registro nacional, não comprovação de estreia). O selo funciona na tabela e na grade de elenco.
