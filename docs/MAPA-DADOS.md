# Mapa dos dados da Central Free Fire

Guia para o Matheus e para qualquer chat que trabalhar no repositório
`nakataff/ffwsbr`. Caminhos relativos à raiz. Revisto em 20/10/2026.

**Antes de alterar cards, perfis e rankings:** consulte [Auditoria de cards e dados](AUDITORIA-CARDS-E-DADOS.md) e execute `node scripts/audit-card-data.cjs --check`.

## Comece aqui

1. Identifique a competição e a etapa antes de escolher a fonte.
2. Para exibir poucos números, procure primeiro um resumo já pronto.
3. Para recalcular algo, use os dados detalhados e gere o resumo fora do navegador.
4. Reaproveite o layout da mesma competição e carregue os dados só quando usados.
5. Confira `updatedAt`, o esquema e a cobertura. Um arquivo com nome “players” ou
   “summary” não necessariamente contém todas as etapas.

## WB / FFWS BR 2026 S2

Páginas públicas: `/ffws-br-s2/inicio`, `/classificatoria`, `/segunda-fase`,
`/final`, `/mvp`, `/equipes`, `/datas`, `/stats`, `/selecoes`, `/notas` e `/comparar`
(todos esses sufixos usam o mesmo prefixo `/ffws-br-s2`).

| Arquivo ou fonte | O que contém | Quando usar / cuidado |
| --- | --- | --- |
| `ffws-br-2026-s2/players.json` | Cadastro dos jogadores e estatísticas por jogador/queda da **classificatória** | Base detalhada de aproximadamente 1,42 MB. Sozinho não contém os dados individuais da segunda fase e final |
| Firebase `ffwsLive/2026-s2` | Quedas e jogadores lançados da segunda fase e final | Fonte pública usada nas páginas completas. Exportar uma vez para consolidar resumos, não buscar a cada visitante do Início |
| `js/ffws-live-provider.js` | Combina o arquivo estático com as quedas ao vivo, normaliza nomes e substitui quedas já existentes | É a regra usada pela página completa do MVP. A geração do Início reutiliza esse código para não contar uma queda duas vezes |
| `ffws-br-2026-s2/player-name-map.json` | Nomes da origem, nomes canônicos, equipe e aliases | Usar antes de somar jogadores. Evita duplicar variações de nickname |
| `ffws-br-2026-s2/player-stats.json` | Totais individuais e rankings resumidos da classificatória | Não confundir com o Geral completo. As páginas que usam o provider recebem as demais fases em memória |
| `ffws-br-2026-s2/stages.json` | Formato, classificação e resultados por queda das equipes | Dados coletivos. O provider também pode complementar os lançamentos ao vivo |
| `ffws-br-2026-s2/career-summary.json` | Classificações finais das três etapas, campeão e classificados, sem todas as quedas | Resumo estático usado nos perfis/carreiras; aproximadamente 6,3 KB |
| `ffws-br-2026-s2/teams.json` | 14 equipes, abreviações, logos e calendário básico | Não contém estatísticas individuais completas |
| `ffws-br-2026-s2/dates.json` | Datas, rodadas, horários e folgas | Fonte do calendário; alguns rótulos de status são antigos, então use `finished` dos resultados para o encerramento |
| `ffws-br-2026-s2/home-results.json` | Recorte destinado à página principal | Verificar cobertura antes de reutilizar em outro lugar |
| `ffws-br-2026-s2/radar-summary.json` | Resumo coletivo para radar/comparações | Não é uma base individual |
| `ffws-br-2026-s2/config.js` | Formato, bônus, diferenças da edição e integração dos dados | Configuração da temporada, não um arquivo de resultados |
| `ffws-br-2026-s2/s2.js` e `s2.css` | Renderização e estilo das páginas completas da edição | Reutilizar o padrão visual de Final, MVP e Equipes |
| `js/ffws-br-season-layout.min.js` e `css/ffws-br-season-layout.css` | Layout compartilhado de competições brasileiras | Evitar copiar uma página inteira para criar outra edição |

**O “individual completo” da S2 é a combinação de `players.json` com as quedas
individuais de `ffwsLive/2026-s2`, usando os aliases e o provider.** Não existe
um arquivo chamado `wb.json` que deva ser presumido como fonte de tudo.

### Resumos exclusivos do Início

| Arquivo | Conteúdo | Tamanho aproximado sem compressão |
| --- | --- | --- |
| `ffws-br-2026-s2/inicio-resumo.json` | Datas, logos, formato, campeão e tabelas das três etapas | 5,4 KB |
| `ffws-br-2026-s2/inicio-mvp-top10.json` | Apenas Top 10 de **Geral, Classificatória, Segunda fase e Final** | 5,9 KB |
| `ffws-br-2026-s2/inicio-elencos.json` | Jogadores por equipe, função, status, foto, quedas e `statsByStage` com totais coletivos para os cards | 21,9 KB |
| `ffws-br-2026-s2/inicio.js` e `inicio.css` | Interface do Início; usa os componentes de `s2.css` | Não carregar `s2.js` e seus dados completos somente para mostrar esse resumo |
| `scripts/build-s2-overview.cjs` | Gera os três arquivos anteriores usando as fontes existentes | Execução local, sem chamadas de rede |

O Início baixa somente `inicio-resumo.json` ao abrir. MVP e elencos são buscados
no primeiro acesso à respectiva aba, com cache em memória e cache HTTP normal.
Trocar a etapa do MVP não faz outra leitura: os quatro Top 10 estão no mesmo JSON.
Fotos e logos vêm dos arquivos já existentes, com carregamento preguiçoso. O Top 10 inclui caminhos de fotos, sem baixar as imagens para montar a tabela.
Não há polling nem consulta ao banco de dados neste módulo.

O ranking segue a mesma regra do MVP completo: **abates, depois dano, depois
assistências**, agregando por nome normalizado **e equipe**. Geral soma as três
etapas. Um jogador que trocou de equipe não deve ganhar dados da outra passagem.

### Como atualizar o Início depois de uma correção

1. Obtenha uma exportação JSON pública de `ffwsLive/2026-s2`, por exemplo com
   uma única leitura de `https://central-free-fire-default-rtdb.firebaseio.com/ffwsLive/2026-s2.json`.
   Salve fora do repositório. Não exporte a raiz do banco nem dados da comunidade.
2. Atualize a fonte corrigida. Se mudar resultados coletivos, atualize primeiro
   `career-summary.json` com `scripts/snapshot-career-s2.cjs` e a mesma exportação.
3. Na raiz do repositório, execute:

   ```sh
   node scripts/build-s2-overview.cjs /caminho/ffwsLive-2026-s2.json
   node scripts/build-s2-overview.cjs /caminho/ffwsLive-2026-s2.json --check
   ```

   O script reutiliza o provider existente em ambiente isolado, sem acessar a rede.
   Valida cobertura, duplicações por jogador/queda e soma de abates de cada equipe
   antes de gravar qualquer arquivo. Um export parcial falha em vez de substituir
   o Geral por números incompletos. Os resumos guardam as fontes e o hash do export.
4. Confira as quatro abas do MVP. Referência da consolidação atual:
   Yago 264 K na classificatória; Lyon 84 K na segunda fase; MT7 42 K na final;
   Yago 359 K no Geral. Isso é uma referência datada, não um valor fixo no código.
5. Atualize `VERSION` em `inicio.js`, as URLs de `inicio.js`/`inicio.css` em
   `js/site-shell-fast.min.js` e a versão desse shell em `index.html`.
6. Valide os testes da interface e os tamanhos. Não faça o navegador recalcular
   o torneio inteiro para substituir esses três pequenos arquivos.

## Outras competições e arquivos com nomes parecidos

### Equipes do Mundial 2026

Na Classificatória sem resultados, `global.js` mostra os Grupos A–D a partir de
`groups.json`. Esse JSON pequeno é carregado só ao abrir a Fase 1 e reutilizado
em memória. Os links abrem o perfil da equipe nesta edição; fases posteriores
não apresentam todos os 24 participantes como se já estivessem classificados.


Lista `/ffws-global-2026/equipes`: cards compactos com classificação, abas Elenco/
Comissão, recolhimento e bandeiras por pessoa (`players.json → country`, imagens
locais `flag/{código}.webp`), busca e filtro por grupo. Trocar abas não faz consultas. Cada time
abre uma página própria em `/ffws-global-2026/equipe?time=<id>`, com elenco,
comissão, estatísticas por fase, agenda e demais times do grupo. `equipes.js` carrega apenas
`equipes-resumo.json` (~42 KB estático, gerado pelo mesmo build do Início), uma vez.
Os cards da home, do Início e da lista apontam para essas páginas. Links antigos
`/equipes?time=<id>` continuam compatíveis por redirecionamento. Não
carrega o cadastro inteiro, resultados detalhados, Firebase ou Durable Objects.
Fonte única de pessoas: `ffws-global-2026/players.json`; não inferir elencos de
outros torneios nem misturar jogadores homônimos de equipes diferentes.
Guia de atualização/cobertura: [EQUIPES-MUNDIAL-2026.md](EQUIPES-MUNDIAL-2026.md).

### Jogadores do Mundial 2026

`ffws-global-2026/jogadores/index.html` e `jogador/index.html` são páginas completas
independentes. `players.json` é a fonte do torneio; IDs e vínculos de carreira
ficam em `player-identities.json`. `scripts/build-global-players.cjs` gera o índice,
120 resumos individuais, detalhes sob demanda e o manifesto de integração com
os perfis normais. Não somar resultados de homônimos. Guia:
[JOGADORES-MUNDIAL-2026.md](JOGADORES-MUNDIAL-2026.md).

Resultados oficiais dos dias 1 e 2 (06 e 07/11) vieram da planilha da Garena.
`players.json` guarda somente abates, assistências e dano por jogador e queda,
ligados por ID e equipe. O campo `drop` identifica a queda dentro do dia (1–12)
para combinar com a tabela ao vivo; `roundDrop` exibe Q1–Q6 dentro de cada rodada.
PRT é Pirate Esports; PE é P Esports. Confira os mapas e a soma dos abates por
equipe/queda contra os placares publicados antes de incorporar novos dados.
Para importar um dia, informe `--week` e `--day` com os números da aba
`Day N - Week N`. A prévia valida os confrontos, as 12 equipes e os quatro
jogadores por equipe em cada queda, os mapas e os abates. Rode sem `--write`
para conferir antes de gravar. Exemplo para o Dia 2 da Semana 2 (requer openpyxl):

```sh
python scripts/import-global-garena.py /caminho/planilha.xlsx --week 2 --day 2 --write
node scripts/prepare-competition-publication.cjs global --write
```

O preparo gera também `ffws-global-2026/home-resumo.json`, com até seis equipes
e seis jogadores por métrica. Publique os JSONs, mantendo o XLSX fora do site.
No encerramento da Fase 1, rode a preparação com `global --close-phase-one --write`.
O comando valida todas as quedas e confere os abates por equipe com os registros
individuais. A partir da tabela final, grava os pools para a home, o calendário
e o modelo do Camp ao Vivo.

Os individuais do Dia 1 da Fase 2 (19/11) estão em `players.json`: 288 participações em seis quedas, de 51 jogadores (incluindo substituições), conferidas equipe a equipe com `stages.json`. Use `scripts/import-global-phase-two.py arquivo.xlsx --day 1` para a prévia e acrescente `--write` para importar. O comando lê somente `PHASE 2 - DAY 1`, preserva as outras fases e não altera os placares coletivos. A aba recebida tem ID sem cabeçalho e não tem dano: o importador corrige esse layout exato e grava `damage: null`. MVP, seleções, perfis, gráficos e relatórios mantêm esse campo indisponível, sem criar zero nem nota CFF baseada em dano ausente. Os Dias 2 e 3 (20 e 21/11) também estão importados: 288 participações em cada dia, respectivamente de 50 e 48 jogadores, com abates, assistências e dano disponíveis e placares conferidos nas seis quedas. Execute o mesmo importador com `--day 2` ou `--day 3`; o cabeçalho da aba do Dia 3 inclui um ID adicional sem rótulo, e as métricas são lidas pelos nomes das colunas. O Dia 4 (22/11) foi importado da aba `PHASE 2 - DAY 4` da planilha recebida em 26/11: 288 participações, 50 jogadores e métricas completas. PERUVI aparece como `XP.PERUU` na planilha e tem alias explícito no importador; entrou na Q6 no lugar de Z4CK. Matrix também disputou uma queda pela Team INF. Essas participações são registradas sem atingir o mínimo de três quedas da seleção diária. Os resultados coletivos das seis quedas foram preservados e conferidos antes da importação. Depois execute o preparo global acima. O XLSX permanece fora do repositório.

Para MVP e Seleções, as posições da planilha `RUSHER`, `RIFLER` e `SUPPORT`
contam como Rush, `BOMBER` como Granadeiro e `SNIPER` como Suporte. Joker
(LYON), Joacozd, Bnlxxy e Stu têm a função corrigida para Sniper no cadastro
desta edição; o coach Joker da LOUD é outra pessoa.

Fotos oficiais do Mundial ficam em `ffws-global-2026/photos/160/` (listas e
elencos) e `photos/480/` (perfis e cards). Use `photo` e `photoLarge`
em `players.json`, com o ID da pessoa **e** a equipe desta edição.
Depois, regenere os perfis, o resumo das equipes e o modelo do Camp.
`photos/*/staff/` guarda fotos da comissão ainda sem cadastro e
`photos/*/pending/` guarda fotos sem correspondência confirmada no elenco.

### Rankings MVP e publicação de dados

- As rotas de MVP da WB 2026 S1, WB 2026 S2 e Mundial abrem o mesmo componente,
  `js/mvp-ranking.js`, e baixam apenas o `mvp-resumo.json` da edição. Filtros,
  ordenação e paginação ficam no navegador. Esses rankings não consultam Firebase.
- Os três resumos usam o mesmo esquema versionado. Jogador e equipe vêm do
  cadastro da edição. Mundial agrega por rodada, WB por dia; o maior abate em
  uma queda é preservado. A base detalhada continua disponível para relatórios,
  notas, comparações e histórico individual, fora da entrada do MVP.
- S1: fonte em `players.json` e `player-meta.json`. S2: fonte da classificatória
  combinada com uma exportação pública de `ffwsLive/2026-s2`; o export fica fora
  do Git. Mundial: fonte por queda em `players.json`, calendário em `dates.json`
  e placar verificado em `standings-day1.json`.
- Para atualizar a publicação, faça a prévia na raiz do repositório:

  ```sh
  node scripts/prepare-competition-publication.cjs global
  node scripts/prepare-competition-publication.cjs s1
  node scripts/prepare-competition-publication.cjs s2 --live=/caminho/export-publico.json
  ```

  A prévia não grava nada. Ela informa cobertura, arquivos que mudam e bytes
  brutos/gzip dos resumos. Acrescente `--write` para regenerar depois de validar
  todas as saídas, e `--check` para conferir que os arquivos publicados refletem
  as fontes. Revise e publique a fonte e os resumos no mesmo commit. Se for
  necessário reverter resultados estáticos, reverta o commit da publicação
  inteira para manter perfis, rankings e seleções na mesma versão.
- O envio ao vivo é separado: o Admin Camp salva a rodada e o resumo da home na
  mesma transação do Firebase. Na confirmação, compara o rascunho com a
  última revisão carregada quando ela está disponível. Isso não republica os
  arquivos estáticos por queda.
- Para separar custo de desempenho: a prévia mede o peso dos arquivos; o teste
  de MVP verifica quantas requisições ele faz; leituras faturadas do Firebase
  e do Cloudflare devem ser medidas nos respectivos painéis. Não use tamanho
  do JSON nem quantidade de requests como estimativa de `rows_read`.

### Páginas públicas do Mundial 2026

Estatísticas Gerais e Ranking MVP têm HTML próprio em
`ffws-global-2026/stats/index.html` e `ffws-global-2026/mvp/index.html`. A
navegação usa os mesmos filtros e preserva os parâmetros dos links antigos
de `index.html#ffws-global-2026-…`. Estatísticas carrega os dados detalhados
e o gráfico conforme o uso. MVP continua limitado ao resumo da edição.

O Raio-X em `/ffws-global-2026/stats/raio-x/` usa o resumo estático
`stats/raio-x/resumo.json`, gerado pelo preparo global a partir do calendário,
dos placares e dos registros individuais. Compara rodadas completas com o
mesmo número de quedas ou a média ponderada por queda. O resumo acompanha
os resultados cadastrados, sem consultar o Camp ao Vivo.
A aba **Projeções** busca `stats/raio-x/projecao.json` ao abrir.
`scripts/build-global-projection.cjs` usa as classificações oficiais, o calendário
e os recortes por queda para simular 20 mil lobbies de seis quedas por dia na Fase 2 e dez quedas na repescagem.
O próximo dia só abre com 12 equipes definidas. Apenas dias anteriores completos
entram no treino, e previsões já publicadas para o mesmo lobby são preservadas
após as primeiras quedas. O preparo global atualiza o arquivo no mesmo commit dos
resultados. Reconstituições sem previsão salva são identificadas como retrospectivas. O modelo 2 normaliza os pesos por equipe: a Fase 2 recebe 55%, 65% ou 75% após um, dois ou três dias completos da própria equipe, com decaimento de 25% por dia anterior. Estreantes usam apenas a Fase 1. O histórico de previsões iniciadas mantém a versão original; somente novas projeções recebem o modelo atualizado. A interface explicita os dois favoritos, o resultado de cada um e o total de vagas previstas, sem contar retrospectivas. A evolução compara chances pré-rodada, pontos projetados e placares reais; a mudança de lobby também afeta as probabilidades.

A projeção da **Repescagem · Top 4** abre somente após os quatro resultados completos da Fase 2. Reúne os dois participantes diretos do calendário e os dez não classificados do Dia 4; exclui os oito finalistas. Reutiliza o modelo 2, com quatro vagas e dez quedas começando do zero. Os dados completos dos quatro dias da Fase 2 recebem recência, e Horaa/Stellar mantêm a base da Fase 1. `lastChance` no mesmo JSON contém chances, pontos/intervalos, mediana do corte do quarto colocado, cobertura e resultados. A previsão é preservada após as primeiras quedas para conferir os quatro favoritos com os classificados reais; sem arquivo anterior, identifica retrospectiva. O próximo preparo global regenera as estimativas antes do início e consolida o resultado depois, sem novas consultas remotas. O link `?visao=projecao&etapa=lastChance` abre a repescagem; links antigos com `dia` continuam no histórico da Fase 2. Sem etapa/dia explícitos, Projeções abre na repescagem quando pronta. A interface informa a cobertura dos dados coletivos/individuais, o histórico real de acertos do modelo e que as probabilidades não têm calibração comprovada; não inventa dados individuais ausentes nem ajuste por rotação de mapas.

A aba **Entre fases** carrega `stats/raio-x/entre-fases.mjs` sob demanda e reutiliza `resumo.json`. Mostra pontos, abates e pontos de colocação por queda, Booyahs, amostras por mapa e posição média dos 11 adversários pela classificação oficial da Fase 1 (`phaseOneRanks`, incluindo penalidades). Usa somente rodadas coletivas completas; não cria um ranking acumulado da Fase 2 nem completa dados individuais ausentes. O filtro oferece a Fase 2 inteira ou apenas os dias completos que a equipe disputou; `dia` na URL preserva o recorte compartilhado. Todos os dados do painel seguem o mesmo filtro, incluindo a média das 12 equipes do dia, mapas e oponentes. Booyahs aparecem como total e taxa de vitória, com variação em pontos percentuais. “Ver detalhes” reúne primeiras três × últimas três quedas de cada dia selecionado, Top 3, quedas zeradas e média de pontos apenas nas partidas sem Booyah. Os cálculos e as trocas de filtro são locais, sem novas consultas.

A home recebe `pendingSessions` no resumo leve. Consulta somente `ffwsLive/global-2026/home.json`, com cache de cinco minutos, no dia e após o horário de uma sessão ainda não consolidada no Git. Preserva os rankings individuais estáticos ao receber só placares coletivos. A mesma publicação compacta atualiza os classificados e a próxima rodada; dados coletivos encerrados continuam servidos por JSON estático.

### Início do Mundial 2026

Entrada pública: `/ffws-global-2026/inicio` (também no atalho Mundial do menu).
Reutiliza `ffws-global-2026/global.css` para manter a identidade das outras páginas.
O módulo `ffws-global-2026/inicio.js` é independente de `global.js`: não baixa a
base completa. O cartão Seleções usa o resumo estático e, em dias novos, o placar público compacto para escolher o coach.
A vitrine de rodadas da home principal também usa `inicio-resumo.json`.
Ela mostra os times previstos no calendário e usa as tabelas de dias completos
da Fase 2 e da Repescagem para preencher os lobbies e as vagas da Grande Final.
O cabeçalho oferece atalhos nativos para equipes, quatro etapas e calendário, com
rankings, estatísticas, seleções, comparação, notas e formato em “Rankings, estatísticas e mais”.
Os atalhos não antecipam o carregamento das páginas; o formato continua sendo a
primeira seção depois do cabeçalho.

| Arquivo | Conteúdo / carregamento |
| --- | --- |
| `ffws-global-2026/inicio-resumo.json` | Formato, 24 equipes com logos/grupos, calendário e tabelas por fase/dia. Cerca de 10,4 KB antes dos resultados; único JSON inicial do módulo |
| `ffws-global-2026/inicio-mvp-top10.json` | Top 10 Geral, Fase 1, Fase 2, Repescagem e Final. Buscado só na aba MVP |
| `ffws-global-2026/inicio-elencos.json` | Jogadores/comissão cadastrados nesta edição, por ID de equipe. Buscado só na aba Equipes; nunca inferir elenco do Mundial a partir de outro torneio |
| `ffws-global-2026/selecoes-resumo.json` | Totais por jogador e dia, elencos e pontuação verificada por dia; compartilhado pela home, Início e Seleções |
| `scripts/build-global-overview.cjs` | Gera os resumos offline a partir de `stages.json`, `dates.json`, `teams.json`, `groups.json`, `players.json` e `standings-day1.json` |

Depois de cadastrar resultados ou elencos, execute `node scripts/build-global-overview.cjs`
e `node scripts/build-global-players.cjs`; confira ambos com `--check`. A CI verifica se os resumos
correspondem às fontes. Atualize `VERSION` em `inicio.js` e as referências de
`inicio.js`/`inicio.css` no shell, além da versão do shell em `index.html`.

**Fase 2 tem classificações independentes por dia; não gerar uma tabela acumulada.**
Ajustes disciplinares do Knockout ficam em `stages.classificatoria.penalties`.
Os pontos por queda preservam o placar da partida. As tabelas de rodadas completas,
o acumulado oficial e os pools da Fase 2 usam a pontuação com o desconto.
A Final preserva a ordem oficial de `stages.final.rows`, pois Champion Rush pode
ter um campeão com menos pontos que outra equipe. MVP soma por jogador **e equipe**,
ordenando por abates, dano e assistências. O cronômetro só faz cálculos locais;
as janelas estimadas das rodadas seguem a home e não comprovam transmissão ao vivo.
Parâmetros: `aba=tabela|mvp|equipes`, `etapa=classificatoria|segundaFase|lastChance|final|geral`,
`dia` para a tabela e `grupo=A|B|C|D` para equipes. Valores ausentes não inventam
resultados, rankings ou elencos.

## WB / FFWS BR 2026 S1

A temporada tem HTML próprio em `/ffws-br-s1.html`, com as nove abas no
menu. As URLs antigas da home (por exemplo, `/#tabela` e
`/index.html#notas-cff`) redirecionam para a mesma aba. O redirecionamento
fica em `js/root-page-redirects.js`; as entradas novas do menu apontam direto
para a temporada em `js/shared-navigation.js`.

A Classificatória e a Final usam `stages.json` compartilhado, com os filtros
e o resultado oficial do Champion Rush. Datas usa apenas `dates.json`.
Equipes e Comparar carregam resumos; o arquivo de jogadores por queda só
é carregado quando a seção ou o filtro precisa dele. O carregamento por
aba está em `js/site-shell-fast.min.js` e usa arquivos estáticos.

| Caminho | Finalidade / cuidados |
| --- | --- |
| `ffws-br-2026-s1/` | Fontes da S1: `players.json`, `stages.json`, `teams.json`, `dates.json`, `player-stats.json`, `home-results.json`, `stats-static.json`, `radar-summary.json` e `player-meta.json`. O `players.json` usa esquema compacto com `fields`, índices e arrays; não é igual ao da S2 |
| `players.json` na raiz | Arquivo legado de jogadores. Não é o arquivo da S2 por estar na raiz |
| `dados.json` na raiz | Dados legados `dbQuedas` e `dbJogadoresQuedas`; conferir a edição antes de reutilizar |
| `ffws-br-2025-s2/` | Dados e interface próprios da WB 2025 S2 |
| `GET /careers/amateurs` (Worker) | Torneios amadores registrados em `admin-amadores.html`; não entram em títulos nem rankings. Ver `docs/careers.md` |
| `novos-torneios/index.json` | Índice de “Outros torneios”; indica os arquivos de cada edição |
| `novos-torneios/lbff-*.json`, `wb-*.json` e `ffws-*.json` | Torneios históricos de LBFF/WB e Mundiais. Consultar o índice para os nomes exatos |
| `imports/liquipedia-worlds/` e `scripts/import-liquipedia-worlds.py` | Fontes e importador dos Mundiais, com documentação própria |
| `data/transfer-row-base.json` | Transferências, apelidos de times e páginas renomeadas da Liquipedia, usados só por `admin-transfer-row.html`. Gerado por `scripts/build-transfer-row-base.mjs`; não editar à mão. As páginas a partir de `liveFrom` são buscadas ao vivo (por trimestre até 2026, por mês a partir de 2027). O que é montado no gerador fica só no navegador e já conta nos elencos dele até a Liquipedia registrar. Não é fonte dos elencos do site. A mesma página lê `/careers/market` e `/careers/team` (só leitura) para mostrar o que o Mercado tem e a Liquipedia não; nomes de time diferentes ficam em `SITE_TEAMS`, no `js/transfer-row-core.mjs` |
| `data/planejador-elencos.json` | Pessoas, números por competição (total e final), times e elencos do cadastro usados só por `planejador-de-elencos.html` (`js/planejador*.mjs`). Gerado por `node scripts/build-planejador.mjs`; com `--elencos` busca também os elencos atuais no cadastro. Refaça depois de incluir resultados ou torneios e troque a versão em `js/planejador.mjs`. Correções de elenco confirmadas ficam em `FIXES` no script e chegam uma vez aos planos já salvos. Fotos trocadas no admin de carreiras chegam sozinhas por `/careers/photos`, tanto link quanto arquivo do repositório, com a thumb quando houver. Elencos e movimentações chegam sozinhos por `/careers/rosters` e `/careers/market`: `mergeAuto` compara com a última situação recebida (`plan.auto`) e aplica só a diferença, sem tocar no que a pessoa editou. `START` no script é a lista de times da FFWS Brasil da temporada e `SINCE` a data a partir da qual o mercado conta; troque os dois a cada split. Os planejamentos ficam só no aparelho de quem usa; o link curto (`#s=`) guarda uma cópia por 1 ano no mesmo serviço do Tier Constructor (`/api/tier-share`), e o link longo (`#p=`) leva o plano no endereço se o serviço falhar. `LBFF` e WB até 2025 não têm dano nem assistências |
| `historico/registro-detalhado/` | Arquivos compactos usados no registro detalhado. Não presumir atualização completa: a cópia da S2 registra data de agosto |
| `ffws-global-2026/` | Dados da edição Global 2026: formato, equipes, grupos, jogadores e datas; conferir cobertura de resultados antes do início do evento |
| `ewc 2026/` | EWC 2026: tabelas, abates, equipes, calendário e perfis. O diretório tem espaço no nome |
| `dados laff/` | Dados das competições LAFF; conferir a edição no próprio arquivo |

### Topo único das páginas de campeonato

`js/campeonato-topo.js` e `css/campeonato-topo.css` montam o mesmo topo em LAFF, WB,
FFWS Global Finals, EWC e nos arquivos de LBFF e Copa FF: edições, datas, pódio e abas
na mesma ordem. As abas e a ordem das edições ficam no início do JS; para uma edição
nova, inclua o id em `families` e as seções em `pages`. Datas e pódio vêm de
`js/campeonatos-dados.js`, gerado por `node scripts/build-campeonatos.cjs` a partir
dos resultados de cada torneio (roda também em `scripts/atualizar-resultados.sh`).
`shared-navigation.js` avisa a troca de página. Os títulos antigos de cada seção são
apenas compactados por CSS quando `body.camp-ativo` está presente.

### Uma página por torneio

Cada torneio encerrado tem página própria em `/{id}/` (`/lbff-9/`, `/wb-2025-s1/`, `/ffws-2024/`,
`/copa-ff-2026/`, `/ewc-2026/`...). Todas saem de um só modelo, no desenho da WB 2026 S1:
`node scripts/build-paginas-torneios.cjs [--check]` gera os HTMLs, `js/torneio.js` desenha as abas lendo
`novos-torneios/{id}.json` e `css/torneio.css` guarda o visual. Não edite os HTMLs à mão. Para um torneio
novo: cadastre o JSON e o índice, inclua o id em `families` de `js/campeonato-topo.js`, rode
`build-campeonatos.cjs` (que decide as abas pelo que o JSON informa) e depois `build-paginas-torneios.cjs`.
O Ranking MVP usa `js/mvp-ranking.js`, o mesmo das edições de 2026, e esconde colunas e filtros sem dados.
A WB 2025 S2 e a EWC 2026 acrescentam os próprios módulos (`ffws-br-2025-s2/`, `ewc 2026/`) à mesma página;
o ranking da WB 2025 S2 usa os abates da temporada inteira, porque o módulo só tem 36 quedas detalhadas.
Links antigos (`/index.html?torneio=ID&aba=...`, `#ewc-*`, `#ffws-br-2025-s2-*`) são levados à página nova por
`js/root-page-redirects.js`.

**Série B da LBFF:** `imports/lbff-serie-b/` guarda o código da Liquipedia de cada edição e o `manifest.json` com fases, vagas,
nomes de equipes e ligações de perfil já conferidas. `python3 scripts/build-lbff-serie-b.py [--check]` gera
`novos-torneios/lbff-serie-b-*.json` e a lista `serieBEntries` do índice, separada de `files` para não entrar no Radar, nos
títulos nem nos totais da LBFF. Rode depois `build-campeonatos.cjs` e `build-paginas-torneios.cjs`. Com `confirmedLinksOnly`,
nick sem `personId` aparece sem link e sem foto: não ligar por semelhança, perguntar ao administrador.
O Acesso (`lbff-acesso-*`, `qualifier: true` no manifesto) usa o mesmo construtor e a mesma lista: dá vaga na elite, sem campeão nem título. Em
`player-data/archive-participations.json`, `role` (`coach`, `analyst`) marca quem esteve na comissão; sem `role`, foi jogador. A LAFF 2025 S1 entra por `personId` confirmado em `laff-2025-s1-finals.json`.
O mesmo construtor grava em `player-data/titles-local.json` o título e o MVP de quem tem perfil confirmado (`playerIds`/`playerId`). Depois dele,
rode `node scripts/build-player-archive-participations.cjs`, que leva a colocação (ou a última fase) à tabela Carreira do perfil. Nome, link,
data e tier vêm de `js/perfil-competicoes.js`: inclua cada edição nova em `archive` e `order`, e em `leagueOrder` de `js/player-profile-insights.js`.

`js/campeonato-equipes.js` e `css/campeonato-equipes.css` montam o quadro de equipes (escudo, foto,
função, titular/reserva, abates e destaque) dos arquivos em Outros torneios, da LAFF e da EWC; o Mundial
2026 reaproveita as regras dentro dos próprios cartões. A foto vem da edição, depois do mapa por nick e,
para estrangeiros, de `player-data/fotos-mundial.json` (`node scripts/build-fotos-mundial.cjs [--check]`),
somente se país ou equipe conferem. Nicks repetidos na edição e os listados em `NOT_THIS_PERSON` ficam sem foto.

`novos-torneios/abates/{edição}.json` guarda o ranking de abates de cada WB/LBFF arquivada, já ligado ao elenco.
É gerado de `lbffData.json` com `node scripts/build-abates-edicoes.cjs [--check|--verbose]`; rode ao corrigir
`lbffData.json`, elencos ou aliases. `--verbose` lista quem ficou sem equipe ou sem número; não ligar por palpite.

### Páginas das edições LAFF 2026
As páginas públicas são `/laff-2026-s1/` e `/laff-2026-s2/`. Elas compartilham a apresentação em `css/laff-season.css`. A S1 usa o acervo de `dados laff/` e preserva os links antigos da home. A S2 lê exclusivamente `laff-2026-s2/data.json`.

### LAFF 2026 S1: carregamento e equipes no admin

`#laff-classificatoria` carrega `js/laff.min.js` e o resolvedor compartilhado de
escudos, sem inicializar a WB S1, Outros torneios, planilhas ou o Mercado da Bala.
O módulo funciona mesmo quando baixado depois de `DOMContentLoaded`.
As tabelas usam `dados laff/classificacao.json` (24 equipes), `repescagem.json`
(12) e `final.json` (12); repescagem e final só são baixadas ao abrir a aba.
Os JSONs estáticos têm versão fixa e cache HTTP; retornos e filtros reutilizam
memória. Falha na classificatória mostra recuperação, sem substituir os
resultados por zeros. Movimentações atuais não reescrevem o elenco histórico.

`scripts/build-career-team-catalog.py` gera `functions/career-team-catalog.json`
com as 24 equipes da LAFF e os escudos do mapa compartilhado. Verifique com
`--check` depois de alterar as fontes. `functions/career-team-catalog.js` inclui
somente equipes ausentes no cadastro central, na primeira operação administrativa
de equipes; assim **admin-carreiras → Nova movimentação** encontra KABUM! FDS.
Não cria pessoas, passagens nem movimentações. Nomes, aliases, fusões e escudos
editados têm prioridade; KABUM histórica e KABUM! FDS não são fundidas por suposição.
Um marcador indexado evita repetir a migração. Leituras públicas não executam
essa sincronização; a busca administrativa continua paginada.
Testes: `test/laff-loading.test.cjs` e `functions/test/career-team-catalog.test.cjs`.

`js/laff-pages.js` e `css/laff-pages.css` complementam a navegação e as telas
da edição, carregados somente na LAFF. Estatísticas alternam classificatória,
repescagem e final, com Totais/Médias e paginação local. Perfis das equipes
reutilizam as mesmas tabelas para a campanha por etapa; não exigem estatísticas
individuais por queda para mostrar um resultado coletivo conhecido. Ausência na
lista completa de uma fase é apresentada como não participação, nunca zero.
Datas usa apenas o período geral já registrado (12–28/06/2026), informa o
encerramento e não inventa horários de rodadas.

`cffGetLAFFStageRows` compartilha resultados e requisições pendentes de uma fase.
MVP e seleções compartilham `abates.json` pelo módulo de telas e reutilizam o
elenco já carregado. Falhas têm retry por clique, sem polling/cache vazio
permanente. Filtros, totais, médias e navegação não fazem leituras do banco.
O shell acompanha mudanças nativas de `#laff-*`, inclusive Voltar/Avançar.
Os 110 registros de jogadores são identificados por nome **e equipe** nesta
edição: os dois biel7 (RS TET e GOD E-SPORTS) não podem remover um ao outro do
elenco. Links e seleção de função conservam o contexto da equipe.
Fotos de elencos e seleções usam `js/player-photo-resolver.min.js` e o mesmo
`player-data/photo-map.json` dos perfis, carregado uma vez antes do elenco.
Fotos explícitas da edição têm prioridade. Para nicks repetidos em equipes
separadas, só uma foto explícita pode identificar a pessoa: não aplicar o mapa
global por nick a homônimos (ex.: biel7). Não carrega o core antigo, planilhas,
base de carreiras ou banco para resolver retratos. A foto de brota10 já
cadastrada na planilha pública foi incluída no mapa estático em 29/10/2026;
as fotos locais existentes foram preservadas.

## Perfis, carreiras e imagens

| Caminho | O que procurar |
| --- | --- |
| `player-data/routes.json` e `aliases.json` | Identidades/rotas e aliases de jogadores |
| `laff-2026-s2/player-identities.json` | Vínculos entre LAFF S1, S2 e Elite. `rejected` guarda pares conferidos como pessoas diferentes: WILL777 (DR3 PIT) é o `will` da LOUD, não o `willprodigy`/WILL7 |
| `player-data/photo-map.json` | Fotos locais por nickname normalizado |
| `player-photos/s2/` | Fotos da S2 já disponíveis; não baixar novamente sem necessidade |
| `player-photos/thumbs/` | Miniaturas de 400 px usadas no Mercado e na Bala de Ouro. Geradas por `python3 scripts/build-photo-thumbs.py`. Na `main` isso roda sozinho; o mesmo script gera `data/career-photo-catalog.json`, a galeria do admin-carreiras. Sem a miniatura, a página usa a foto inteira |
| `player-data/s2/{equipe}.json` | Perfil por equipe. Pode ter snapshots antigos, então conferir `updatedAt` |
| `player-data/seasons/{equipe}.json` | Recortes de temporadas para perfis |
| `player-data/staff/` e `assets/coaches/` | Comissão técnica, identidades e fotos dos coaches |
| `player-data/passagens.json`, `historical.json`, `titles-local.json` | Passagens, histórico e títulos; complementar com registros/correções existentes |
| `team-data/logo-map.json`, `team-aliases.json` | Logos de reserva e nomes equivalentes. A logo salva no admin-carreiras tem prioridade por `js/career-team-identities.mjs`; inclusive em Outros torneios, imagens usam `data-team-logo`, sem carregar o cadastro inteiro |
| `team-data/logo-map.json` → `replaced` | Link antigo → link novo de um escudo trocado no repositório. Vale sobre o link antigo que ainda está na planilha de logos; um terceiro link na planilha continua valendo. Usado por `js/year-ranking-logo-sheet.js` |
| `js/tournament-logos.js`, `data/tournament-assets.json` | Logos compartilhados das competições (não das organizações), usados em Outros torneios e nos títulos dos perfis. Catálogo estático gerado por `scripts/build-tournament-assets.py`; personalizações em admin-carreiras → Logos de campeonatos, com uma resposta pública pequena em cache |
| `js/team-identity-history.js` | Modelo compartilhado de nomes e escudos por data. `identityHistory` fica no cadastro central da organização; configure em admin-carreiras → Times → Nome e escudo no tempo. O contexto público usa `data-team-date`, sem duplicar times ou reatribuir resultados |
| `data/team-logo-catalog.json` | Índice estático leve de escudos para o admin-carreiras, com nomes, aliases e origens; gerado por `scripts/build-team-logo-catalog.cjs`. A galeria `js/career-logo-picker.mjs` carrega sob demanda e filtra localmente, sem consultas ao Cloudflare |
| `team-data/historical-index.json` e `historical/` | Índice e perfis das equipes históricas |
| `team-data/seasons/` e `history/` | Campanhas e histórico por equipe. As abas WB 2026 S1 e EWC 2026 do perfil só aparecem para quem está em `WB_S1_TEAMS` e `EWC_TEAMS`, em `js/team-page-fast.min.js` |
| `team-data/competition-periods.json` | Datas/períodos de competições para ordenar passagens |
| `career-data/` e `docs/careers.md` | Eventos, resultados e documentação do sistema de carreiras |
| `scripts/build-career-*.py` e `build-team-views.py` | Geradores dos arquivos derivados de carreiras e equipes |

## Rotas e carregamento

### Mercado da Bala: primeiro HTML separado

- `mercado.html` contém a página completa, fora do index, com o cabeçalho público
  existente, filtros acessíveis, lista e paginação. Não é um redirecionamento para
  `index.html`; o index conserva somente o resumo de seis movimentações da home.
- `css/mercado.css` contém os estilos do Mercado extraídos do bundle legado e a
  adaptação do contêiner independente; não baixa CSS de competições.
- `js/mercado-page.js` reaproveita `charts-market.min.js` e
  `mercado-status-performance-hotfix.min.js`, nesta ordem, sem carregar Chart.js,
  dados competitivos ou o catálogo de carreiras. Os índices locais de logos e
  rotas de jogadores são pequenos; perfis e equipes usam links normais. Escudos
  usam `js/team-logo-resolver.min.js`, inclusive os aliases de Team Apex Gaming.
  Escudo genérico não substitui uma logo conhecida; falha de URL salva tenta a
  imagem do mapa estático antes do placeholder. Imagens de pessoas não recebem
  `data-team-logo`, evitando confundir Santos (analista) com o clube de futebol.
- A fonte continua `/careers/market?limit=100`, com o mesmo cache local de dois
  minutos, cache público existente, snapshot offline e continuação só por clique.
  Migrar de HTML não cria tabelas nem novas consultas por item. Não há polling da lista.
- `js/mercado-votes.mjs` reutiliza os votos existentes e limita sua assinatura a
  uma por página. Não migra, zera nem copia votos. Cabeçalho/conta continuam os
  módulos públicos compartilhados já usados nas páginas independentes.
- `js/root-page-redirects.js`, carregado cedo no index, preserva `/#mercado` e
  `/index.html?time=btr#mercado` encaminhando para `/mercado.html`, sem parâmetros
  da equipe anterior. `fastNavigate('mercado')` também abre o HTML diretamente.
- `js/shared-navigation.js` e `js/mobile-dock.js` conservam a chave `mercado` dos
  atalhos já salvos, mas usam `/mercado.html` e marcam a página ativa corretamente.
  O item da busca em `search-index-lite.json` também aponta para o HTML novo.
- Regressões e CI: `test/mercado-page.test.cjs`, `test/career-market-public.test.cjs`
  e `.github/workflows/test-mercado-page.yml`. As outras páginas continuam no
  modelo anterior; migrá-las separadamente, sem duplicar suas bases de dados.


- `ffws-br-s2/inicio/index.html`: entrada para abrir ou atualizar o link direto do Início; redireciona ao shell preservando o recorte.
- `index.html`: contêineres das páginas e entrada dos estilos/scripts.
- `js/season-routes.js`: relação entre URL amigável e ID da página.
- `js/shared-navigation.js`: menu compartilhado.
- `js/site-shell-fast.min.js`: carregamento sob demanda dos módulos, inclusive Início.
- `AGENTS.md`: atalho curto para assistentes encontrarem este guia.

**Regra para manter leve:** corrigir a fonte, regenerar os resumos afetados e
reutilizar os arquivos estáticos. Dados encerrados não precisam de listeners,
polling ou recálculos por visitante. Requisições de arquivos estáticos continuam
existindo, mas não geram consultas de linhas aos Durable Objects.

## Cards compartilháveis

### Hall da Fama: equipes no ranking por edição

**Competições opcionais no ranking por ano:** o padrão continua somente LBFF /
FFWS Brasil. `js/hall-year-competitions.js` permite incluir Copa FF e EWC; baixa
`ranking-data/hall-extra-events.json` (~10 KB) uma vez ao abrir o filtro. Seleção,
busca, ano, resumo e detalhes por competição são calculados em memória. Tabelas
geral/por edição e perfis normais não recebem esses totais automaticamente.
O resumo de líderes acompanha a seleção de competições, mantendo independentes
os filtros de jogador/equipe/ordenação da tabela. Sem dados não significa zero;
Global Series 2026 fica desabilitado enquanto não houver resultados individuais
publicados nessa base. Cadastros com apenas elenco ou prêmios não entram.

`scripts/build-hall-extra-events.py` gera o resumo offline de Copa FF 2026
(110 registros do Geral, consolidado de A+B e C+D) e EWC 2026 (103 jogadores da base local).
Identidades brasileiras da EWC têm vínculos explícitos por nome/equipe;
internacionais recebem chaves próprias para não fundir homônimos. Para atualizar,
execute o gerador e `--check`; novas competições precisam ter fonte individual,
identidades revisadas e cobertura declarada antes de serem incluídas.

**Copa FF 2026 em Outros torneios:** `novos-torneios/copa-ff-2026.json`, entrada
leve em `index.json → copaEntries`, vinculada ao registro preexistente
`year2026.events → copa-free-fire-2026` por `detailId`. Nome, data, premiação e
MVPs são reutilizados desse registro (sem duplicar a linha de 2026). Quatro tabelas em `playerRankings` (Geral,
grupos, repescagem, final), seletor local de etapa. Sem estatísticas por queda.
`scripts/build-copa-2026.py` preserva os CSVs e produz relatório de divergências;
guia/cobertura em [imports/copa-ff-2026/README.md](../imports/copa-ff-2026/README.md).
O Geral consolidado usa duas partes de 55 registros. Grupos ainda tem apenas
100 linhas e permanece parcial; não somar etapas ao Geral. O importador confere
os 100 registros anteriores e o total de quatro atletas por queda em cada time.

**Copa FF nos perfis normais:** `scripts/build-copa-player-profiles.py` gera 104
arquivos individuais em `copa-ff-2026/player-data/` (menos de 1,8 KB cada) e
`js/copa-player-manifest.js` (menos de 2,2 KB). A aba **Copa FF 2026** fica depois
de WB 2026 S1. `js/copa-player-profile.js` carrega somente o arquivo do jogador
no primeiro acesso à aba; fases e retornos usam memória. Não recalcula a carreira
inteira nem acrescenta DB/polling. Somente Grupos tem aviso de cobertura parcial;
ausência de linha fica como desconhecida, nunca zero. O relatório
`imports/copa-ff-2026/player-profiles-report.json` lista seis nomes ainda sem
perfil existente seguro (THEUS7, ousadin, PH10, LUBILU, StriKezk e RICKB4). Não fundir homônimos
nem criar vínculos aproximados. Atualizar fonte, executar o gerador e `--check`,
e incrementar caches em `jogador.html` ao mudar os dados.
Regressões de importação/filtros/indisponibilidade/cache em
`test/copa-hall-events.test.cjs`.

**Ranking por ano:** a função `editionYear` de `hall-fame-lite.min.js` agrupa
LBFFs 1–3 em 2020, 4–6 em 2021, 7–8 em 2022 e 9 em 2023; WBs usam o ano do
nome. A LBFF 2 não tem dados cadastrados e não é inventada. O botão pequeno
**Resumo** abre os líderes anuais por abates, independentemente dos filtros da
tabela completa. Reutiliza os mesmos agregados e o detalhe por split ao clicar
no líder; computa o resumo uma vez em memória, sem novas requisições. A ordem
de desempate acompanha o ranking anual: abates, quedas, nome. Regressão em
`test/hall-year-summary.test.cjs` cobre datas, totais, expansão e ausência de rede.

`js/hall-fame-lite.min.js` usa o time de cada edição: primeiro o campo
`team`/`equipe` de `lbffData.json` (ou `player-stats.json` para a S2 atual),
depois o elenco estático de `player-data/edition-teams.json`. Ausência de registro
mostra **Sem equipe registrada**, nunca a equipe atual ou “Inativo”. O ranking
geral continua mostrando a equipe atual, e o link do jogador continua abrindo
seu perfil habitual.

O seletor **Mostrar equipe** alterna entre **Equipe da edição** (padrão) e
**Equipe atual**. A ordenação por equipe acompanha o modo, mantendo os mesmos
abates/quedas/médias e a seleção de edições. Alternar não faz novas requisições.

Ao selecionar várias edições, a soma mantém os mesmos abates/quedas e mostra as
equipes do recorte, agrupando escudos iguais; o título de cada escudo lista suas
edições. Escudos vêm de `team-data/logo-map.json`, com aliases locais e dados
de identidade já presentes no cache compartilhado. As datas iniciais das WBs
2025/2026 vêm dos calendários/fontes locais; edições antigas têm precisão de ano.
Não busca cadastro de carreiras, nem acrescenta leituras ao Cloudflare. Mudanças
na seleção e os eventos de atualização de logos apenas redesenham em memória.
Regressão: `test/hall-edition-teams.test.cjs`; versões de cache no shell e no HTML.

### Ranking histórico — preparação futura

Ponto de continuação: [docs/RANKING-HISTORICO.md](RANKING-HISTORICO.md).
O catálogo `ranking-data/historico-catalogo.json` reúne as fontes locais por edição
e as famílias ainda aguardando material (Copa América, FFCS Americas e World Cup).
É um inventário de preparação, sem consumo pelo frontend ou cálculo público.
Pesos novos e alcance do histórico ainda serão definidos com o Matheus.
Preservar identidades por época e incluir eliminados antes da final; a soma futura
será offline com resumos estáticos e detalhes carregados apenas ao abrir.

### Ranking anual de equipes

Entrada: `/ranking-anual.html`, no menu **Histórico → Ranking anual**.
Cobre Brasil 2026 (27 equipes, parcial) e 2025 (20 equipes, encerrado). O seletor
de temporada busca apenas o JSON do ano escolhido (5–6 KB). Anos já abertos
ficam em memória; trocar visualização, buscar, ver campanha ou compartilhar não
faz novas consultas. Mantém o cabeçalho, menu e identidade das páginas públicas.

| Arquivo | Função |
| --- | --- |
| `ranking-data/brasil-2025-source.json` | Pesos e aliases exclusivos de 2025, logos locais, classificação da Copa (16 equipes) e quatro brasileiros na EWC com fontes revisadas |
| `ranking-data/brasil-2025.json` | Ranking encerrado de 2025; duas WBs e Global vêm dos três arquivos `novos-torneios/*2025*.json`, sem Clash Squad |
| `ranking-data/brasil-2026-source.json` | Metodologia v2, pesos, aliases e classificação completa da Copa FF, com referência da fonte externa |
| `scripts/build-annual-ranking.cjs` | Gera o ranking offline usando a fonte da Copa, `ffws-br-2026-s1/stages.json`, `ffws-br-2026-s2/career-summary.json` e `ewc 2026/final.json`; para 2025 usa os três torneios históricos e as classificações revisadas da Copa/EWC; confere fases e cadastro de equipes do Global 2026 |
| `ranking-data/brasil-2026.json` | Resultado derivado: total, posição, pontos e colocação por evento, logos locais, competições pendentes e hashes das fontes |
| `js/annual-ranking.mjs`, `css/annual-ranking.css` | Busca local, total/competições, janela de campanha e adaptação para cards no mobile |

Regenerar com `node scripts/build-annual-ranking.cjs` e verificar com o mesmo
comando acrescido de `--check`. Ambos os anos são gerados/conferidos por padrão;
use `--year=2025` ou `--year=2026` para limitar. Atualize a data na fonte após revisar mudanças e
as versões do módulo/CSS/JSON quando publicar uma nova classificação. A CI
confere a correspondência com as fontes e os totais revisados. Não consultar
Firebase, Durable Objects, planilhas ou bases completas por visitante.

**Metodologia anual v2 (20/10/2026):** pódio com 200 / 150 / 120 pontos base,
em vez de 100 / 80 / 65. Demais posições e pesos permanecem iguais. Aplicado a
2025 e 2026: os três melhores da Copa (200 / 150 / 120) superam 7º–8º da WB
(35 × 3 = 105). Campeões de WB/EWC/Global passam a 600 / 1.000 / 1.400.
Recalcular os totais e cards; não alterar resultados ou colocações dos torneios.
A metodologia do histórico continua pendente de definição própria.

Cada evento conta somente a colocação final; eliminados antes da final recebem
sua posição da classificatória. Não somar pontos das fases como se fossem
torneios diferentes. Champion Rush preserva o campeão oficial. Patrocinadores
e aliases da mesma equipe são unificados; transferências de jogadores não
transferem pontos. Ordem de desempate: colocação no Global, na EWC, títulos de
WB. Empates restantes recebem a mesma posição, sem desempate alfabético.

O Mundial 2026 permanece pendente e não pontua antes do encerramento. Para incluí-lo:

1. Atualizar `ffws-global-2026/teams.json` (região `BR` identifica os brasileiros).
2. Preencher em `stages.json` os resultados completos: classificatória (24),
   `lastChance` (12) e final (12), com `team`, `position` e cada `finished: true`.
   Marcar também o `finished` da raiz após a final.
3. Regenerar o ranking de 2026 e publicar com a data/cache atualizados.

O gerador já converte a repescagem: 5º–12º viram 13º–20º gerais; eliminados da
Fase 1 ficam em 21º–24º. Os 12 finalistas mantêm a posição oficial. Valida as
24 equipes e os cruzamentos de fases, impedindo publicar um Mundial encerrado
que ignore brasileiros eliminados. Peso Global ×7; restantes Copa ×1,
WB S1/S2 ×3 e EWC ×5. Isso roda offline, sem varreduras por visitante.

**Atenção aos aliases de 2025:** `FLUXO W7M` no arquivo antigo da WB S1 é o
Fluxo daquele ano. Unificar somente com `FLUXO`; `W7M ESPORTS` disputou os dois
splits separadamente. `SAVEx Rush Gaming` da Copa corresponde à SAVEX GAMING,
sem transferir seus pontos à RUSH GAMING da S2. Na EWC 2025 os brasileiros são
LOS (4º), paiN (8º), Fluxo (10º), Alfa 34 (17º). Não usar `resultados.json` nessa
conta: há um 8º lugar atribuído à Team Solid, que não disputou essa edição.

Links preservam `ano=2025|2026`, `visao=total|competicoes` e `busca`. Compartilhamento
reaproveita os dados visíveis e suas posições originais. O editor comum aceita
`mode: 'annual'`, `annualColumns` e `rows[].annualValues`, com duas views. Os cards
anuais exportam tabela Top 3/5/10 para manter legibilidade ou Equipe em destaque
com qualquer equipe do recorte; o link abre o ranking completo.
Nenhum abate, Booyah ou número de quedas é inventado para esses cards.

O Início da S2 (tabela, MVP e equipes) e os quatro rankings da home usam o mesmo editor. A tabela pode exportar todos os times e a aba Equipes oferece um card com métricas selecionáveis por fase, usando os totais compactos de `inicio-elencos.json`.
Guia de integração: [docs/cards-compartilhaveis.md](cards-compartilhaveis.md).

| Arquivo | Função |
| --- | --- |
| `js/ranking-share-model.mjs` | Validação, opções, legenda, formatos e links de recortes |
| `js/ranking-share-renderer.mjs` | Desenha os PNGs localmente no canvas |
| `js/ranking-share-cards.mjs` | Janela, prévia, preferências, download, cópia e compartilhamento |
| `css/ranking-share-cards.css` | Estilo isolado da janela; carregado ao clicar |
| `js/home-share-cards.js` | Adaptador dos rankings já renderizados na home |
| `ffws-br-2026-s2/inicio.js` | Adaptador do resumo S2; fornece a tabela/etapa já carregada |
| `js/vendor/qrcode-generator.js` | QR Code local, carregado somente com a opção ativada |

No Início, `?aba=mvp&etapa=segundaFase` restaura exatamente o recorte compartilhado.
Parâmetros aceitos: `aba=tabela|mvp|equipes`; `etapa=classificatoria|segundaFase|final`
e `geral` para MVP. O editor não consulta os dados do ranking nem o banco.

## Fotos do quiz

### Conquistas por conhecimento (quiz)

Criar a imagem em **admin-perfis → Catálogo → Insígnia** e a regra em
**Objetivos → Objetivo e recompensa**. O grupo **Conhecimento de Free Fire**
oferece acertos completos acumulados (`quiz_correct`), dias com 3/3
(`quiz_perfect_days`) e acertos por formato (`quiz_quiz_correct`,
`quiz_player_correct`, `quiz_career_correct`, `quiz_lineup_correct`). Nomes,
imagens, metas e disponibilidade são definidos pelo administrador; nenhum
item ou objetivo é criado automaticamente por esta implantação.

- `functions/quiz-progress.js`: uma linha SQLite pequena por UID em
  `eco_quiz_progress`. Contadores são atualizados na mesma transação da resposta
  e das moedas; o checkpoint no registro diário impede duplicações em retries.
  Só resposta totalmente correta conta. Parcial de escalação conserva as moedas,
  mas não soma conquista. Pulo/erro/tempo esgotado não contam. Dias perfeitos não
  precisam ser consecutivos. O progresso sobrevive à limpeza dos quizzes diários.
- Respostas anteriores à implantação não são reconstruídas nem creditadas
  retroativamente. O banco de perguntas continua privado e não é varrido para
  atualizar conquistas. Cada resposta pública do quiz lê somente o resumo do UID.
- `functions/profile-goals.js` e `Notifications.claimGoals`: o servidor busca os
  contadores pelo UID autenticado. Não aceita números enviados pelo navegador ou
  por respostas do ranking de Instagram. Quiz funciona sem Instagram vinculado.
  Configuração/catálogo têm cache de 60 segundos no serviço; consulta posse apenas
  quando existe meta alcançada. Nenhuma leitura do cadastro inteiro de usuários.
- Ao concluir os três desafios, o Worker tenta liberar as metas de quiz usando o
  inventário existente e envia aviso idempotente à caixa de entrada. Falha na
  entrega mantém moedas e progresso; abrir o perfil ou **Atualizar conquistas**
  permite nova tentativa e aplica objetivos criados depois. Recompensa permanece
  na coleção mesmo após desativar/excluir a regra. Insígnias usam os mesmos grants
  consumidos pelo perfil público e pelo seletor de insígnias do chat.
- `js/quiz-goals.mjs`: opções do editor e barras de progresso em
  **conta → Inventário → Insígnias**. `daily-quiz.mjs` mostra totais acumulados no
  resultado, anuncia novas conquistas e abre diretamente a coleção correta.
  Sem polling, ranking adicional ou histórico completo.
- `database.rules.json` autoriza somente as seis novas métricas nas regras
  administrativas existentes; posse/grants continuam graváveis pelo serviço.
- Testes: `functions/test/economy-quiz.test.cjs`, `functions/test/profile-goals.test.cjs`,
  `test/quiz-goals-ui.test.cjs`, além das regressões do inventário e quiz.

[Guia de fotos do quiz](quiz-fotos.md): `build-daily-challenges.cjs` gera o banco
privado e chama `build-daily-challenge-photos.cjs` para incluir retratos pequenos
no Worker. O arquivo versionado `daily-challenges-seed.js` é somente placeholder.
As questões de foto prontas não consultam o site ou o banco para carregar a imagem.

### Ranking anual de abates e painel de campeões da home

`/ranking-anual-abates.html` (`js/annual-kills.mjs`) lê somente
`ranking-data/abates-brasil-2026.json`, gerado por `scripts/build-annual-kills.cjs`
(use `--check` para conferir). Soma Copa FF, WB S1, EWC, WB S2 e Global Finals:
as mesmas competições do ranking de equipes, sem LAFF e FFCM. Usa as identidades
do Hall da Fama; estrangeiros da EWC e do Mundial ficam fora. Regenere depois de
alterar `lbffData.json`, `hall-player-stats.json` ou `hall-extra-events.json`.

**Um resultado, todos os lugares.** Edite só o arquivo do campeonato e rode `sh scripts/atualizar-resultados.sh`
(com `--check` para conferir). Ele regenera `career-data/results`, os resultados e títulos das equipes em `team-data/`
e os campeões da home. `data/campeonatos-2026.json` guarda a ordem, os links e os logos do painel; a campeã nunca é
escrita à mão, nem em `index.html` (`#home-champions-board`). Entram LBFF, FFWS BR, LAFF, EWC, Copa FF e Mundial 2026.
Campeonato sem página própria entra em `career-data/events/*.json`. A FFCM (Free Fire Clash Masters) está assim:
LOUD (S1) e LOS (S2) foram informadas pelo administrador, sem datas e sem a classificação completa.
A LAFF S2 na página da equipe vem direto de `laff-2026-s2/data.json`, por `js/laff-team-profile-bridge.js`.
`js/home-season-2026.js` preenche o top 6 de abates e o top 6 de times com os dois JSONs anuais.
Na lateral esquerda ficam Times e Abates; em tela larga, interações e transmissão vão para a direita do painel.

### Bala de Ouro (premiação)

Regras, cédulas e apuração ficam em `cloudflare/instagram-community/bala-de-ouro.js` (tabelas `bala_*` no D1). O admin usa
`admin-bala-de-ouro.html`; o público vota em `/bala-de-ouro/` ou na aba da home (`js/home-bala-de-ouro.js`, que só aparece
quando os indicados estão visíveis) e o júri em `/bala-de-ouro/juri/`. As três telas usam `js/bala-de-ouro.js`.
Categorias "qualquer jogador" usam `bala-players.js`, gerado por `scripts/build-bala-players.cjs` a partir do ranking
anual de abates. Não regenere com a votação aberta: tirar um atleta da lista tira os votos dele da apuração.

### Editor de pontuação anual (2025/2026)

Entrada no painel: **Ferramentas da Central → Pontuação do ranking anual**,
em `/admin-ranking-anual.html`. É um editor local e responsivo, sem autenticação
de gravação remota: carrega somente a configuração e o JSON compacto de cada ano,
recalcula a prévia em memória e não faz chamadas para Firebase ou Cloudflare.
Nenhuma modificação é publicada ao digitar.

- Os arquivos editáveis são `ranking-data/brasil-2025-source.json` e
  `ranking-data/brasil-2026-source.json`: `basePoints[0..23]` para as colocações
  1º–24º e `weights` para Copa, WB S1, WB S2, EWC e Global.
  Também é possível editar cada torneio e colocação diretamente: nesse caso o
  editor salva `pointsByEvent` com uma tabela inteira de 24 valores para a
  competição editada. Esses valores têm prioridade sobre base × multiplicador.
  Alterar o peso de uma competição remove as personalizações somente dela.
- A opção 'aplicar aos dois anos' vale para as **próximas alterações**; permite
  distinguir as metodologias de 2025 e 2026 quando necessário.
- Cada download preserva todas as fontes, nomes e resultados, altera apenas os
  parâmetros de pontuação, incrementa `methodVersion` e atualiza `updatedAt`.
- Substituir **somente o arquivo source baixado** na pasta `ranking-data` da
  branch principal do GitHub. O workflow
  `.github/workflows/rebuild-annual-ranking.yml` chama o gerador offline,
  confere pontuações/totais e publica os resumos
  `ranking-data/brasil-2025.json` / `brasil-2026.json`, e solicita uma
  compilação do GitHub Pages para publicar a atualização gerada pelo robô.
- O workflow `test-s2-overview.yml` recalcula os resumos localmente
  antes de testar. Confirmar a conclusão dos workflows no GitHub Actions;
  se falharem, o site mantém o resumo antigo.
- O ranking público continua lendo só um JSON do ano selecionado, sem
  recalcular classificação durante visitas; a resposta usa revalidação de cache.

Importante: o editor **não altera colocações oficiais nem inclui torneios**;
essas mudanças exigem atualizar as fontes do evento e regenerar o ranking com
`scripts/build-annual-ranking.cjs`. O futuro ranking histórico possui
metodologia independente.

### Stories da comunidade: aprovação automática e rejeição

- `admin-stories.html`, `js/admin-stories.js`, `css/admin-stories.css`: painel
  autenticado, inicialmente em Aprovados; carrega 50 registros por página,
  permite selecionar até 20, ampliar a prévia e rejeitar com motivo. Busca e
  filtro de semana operam localmente. Sem polling ou consulta ao catálogo Meta.
- `cloudflare/instagram-community/worker.js`: recebe somente webhooks com
  assinatura Meta válida, identifica a menção e credita automaticamente.
  Admin pode aprovar pendentes antigos em grupo sem informar a publicação.
- `cloudflare/instagram-community/story-reviews.js`: regras SQL e operações
  idempotentes. Cada ID de story vale 5 pontos, até 3 por pessoa/dia (Brasília).
  Recebimento confirma menção, não valida o conteúdo compartilhado; a revisão
  posterior do conteúdo cabe ao administrador. A antiga restrição automática
  de uma publicação original por pessoa/semana não se aplica ao modo automático.
- Rejeição de aprovado muda o status e retira seu lançamento/contadores na
  mesma transação SQLite. Remove bônus semanais dependentes, reavalia a missão
  com a configuração vigente e invalida os resumos afetados. Mantém histórico
  da revisão, motivo, data e responsável. Repetir uma entrega ou rejeição não
  duplica crédito nem desconto. Rejeitado não volta a pontuar em retries.
- `schema.sql` espelha o schema do módulo; a migração idempotente está em
  `migrations/2026-10-20-story-auto.sql`. O marcador de inicialização inclui
  `STORY_REVIEW_VERSION`: ao mudar o schema, atualizar essa versão e a checagem
  de saúde no workflow de deploy. Uma nova instância faz só uma consulta ao
  marcador; a aplicação do schema ocorre uma vez por versão.
- Testes: `npm test` na pasta do Worker e
  `test/admin-stories-ui.test.cjs` (JSDOM). Não aprovar registros reais para testar.


## Mensagens, atalhos e avisos dos pedidos no jogo

- `admin-mensagens.html` / `js/admin-inbox.mjs`: atalhos locais para Loja,
  Presentes, Vales, Meus pedidos, Insígnias, Quiz, Check-in/moedas e Perfil.
  Preenchem link e rótulo do botão, preservando destinatários e texto; invalidam
  uma revisão antiga. Prévia/atalhos não enviam mensagens. O fluxo de confirmar
  envio permanece igual. A seção **Avisos automáticos** explica os disparos.
- `functions/economy-game-orders.js`: pedido recebido, envio confirmado pelo
  administrador, recusa com motivo e estorno, cancelamento com estorno. O aviso
  usa `game-order:{id}:{status}`, UID do comprador e link direto para
  `/conta.html?tab=points&shopSection=orders`. Não é integração com a Garena:
  comprar no jogo precisa ser seguido de **marcar o pedido como enviado** no
  painel. Não reconstrói/envia avisos de pedidos antigos em lote.
- A função `notify` vem da mesma instância de `user-inbox` de `economy.js` e roda
  dentro da transação da compra/baixa/estorno. Falha ao salvar o aviso desfaz
  estado e moedas; retry pode concluir sem duplicar. Nenhuma busca por usuários
  ou consulta ao Firebase é acrescentada ao atualizar o pedido.
- Continuam os avisos de vales (incluindo roleta), entregas de codiguinhos/itens
  de perfil, insígnias, emblemas e objetivos. Comunicados gerais usam uma linha
  compartilhada, sem distribuir uma cópia por usuário.
- `js/header-wallet.mjs` / `css/header-wallet.css`: a bolinha de novidades é
  **vermelha**. Metadados da caixa têm validade independente do saldo: com saldo
  fresco/adiado, pede só `inboxSummary`, que lê cabeçalhos por chave primária;
  com saldo vencido, reaproveita `wallet` com `includeInbox`. Verifica ao entrar,
  voltar ao foco ou tornar a página visível, com cache de 60 segundos e backoff.
  Sem polling, listas de mensagens, históricos ou leitura de carteiras em lote.
  Abrir a caixa confirma a visualização das novidades e limpa a bolinha; os
  estados individuais de leitura das mensagens permanecem separados.
- Testes: `functions/test/economy-game-orders.test.cjs`,
  `functions/test/user-inbox.test.cjs`, `test/header-wallet.test.cjs`,
  `test/user-inbox.test.cjs` e `test/inbox-popover.test.cjs`.

## Apoiadores da vaquinha

- `admin-apoiadores.html`, `js/admin-supporters.js`, `js/supporters-admin.mjs` e
  `css/admin-supporters.css`: painel autenticado, atalho em admin → Comunidade
  e recompensas → Apoiadores da vaquinha. Cadastrar nome público/@, data e
  visibilidade após conferir o apoio na LivePix. Cadastro manual; sem conexão
  à API da campanha, valores, comprovantes, e-mails ou vínculos automáticos.
- `functions/community-supporters.js`: documento de até 300 registros em uma
  única linha `community_supporters/list`. Revisão otimista, transação e nonce
  do serviço administrativo existente. Ocultar preserva o registro privado.
- `GET /careers/supporters`: retorna no máximo seis entradas visíveis, ordenadas
  por data de apoio e depois por cadastro. Só publica ID, nome público e data.
  A memória do serviço, o navegador e a borda reutilizam cache de 60 segundos;
  edição pode levar até dois minutos para aparecer. Não lê pessoas ou carteiras.
- A faixa compacta de apoio substituiu o mural público da home em 23/11/2026.
  `index.html` não inclui mais `data-home-supporters` nem carrega
  `js/home-supporters.js`. O endpoint e os registros administrativos permanecem;
  a visita à home não consulta os apoiadores.
- Testes: `functions/test/community-supporters.test.cjs` (autorização, cache,
  publicação limitada, ocultação e retries idempotentes) e
  `test/community-supporters-ui.test.cjs` (home, painel e limpeza ao sair).

### Diagnóstico da conexão LivePix

- `functions/livepix-diagnostic.js`: teste privado `careerAdmin/supporterLivepixTest`,
  autorizado pelo gateway de `cloudflare/camp-notifications/worker.js` antes de
  qualquer chamada externa. Usa os Secrets `LIVEPIX_CLIENT_ID` e
  `LIVEPIX_CLIENT_SECRET` do Worker de produção. Credenciais e tokens ficam
  no servidor; o token é reutilizado até perto do vencimento.
- Botão **Testar conexão** em `admin-apoiadores.html`: não roda ao abrir a página.
  Consulta conta, primeira página de até 20 pagamentos e 20 mensagens pela API
  oficial, e a página pública fixa da campanha `central-free-fire`. Sem leitura
  de carteiras, nova tabela, gravação de doações, webhook ou agendamento.
- Resultados (inclusive falhas) ficam em memória por 10 minutos na instância,
  com deduplicação de testes simultâneos. Não recebe URL ou credenciais pelo
  navegador e não segue redirects nas requisições externas. Respostas limitadas
  a 180 KB; prazos de 6 segundos por chamada.
- Só retorna diagnóstico resumido: conta conectada, contagens, permissões,
  progresso público da campanha, presença de campos de associação e quantidade
  de referências possivelmente correspondentes. Nunca retorna tokens, segredos,
  comprovantes, nomes dos doadores, textos de mensagens ou registros brutos.
- O vínculo dos apoios de vaquinha à API e as preferências de anonimato ainda
  precisam ser validados com registros reais. **Publicação automática desativada**.
  O cadastro manual permanece disponível; o mural não é mais exibido na home.
- Fontes: `https://docs.livepix.gg/api`,
  `https://api.livepix.gg/open-api.json` e
  `https://vaquinha.livepix.gg/central-free-fire` (consulta pública em 23/10/2026).
- Testes: `functions/test/livepix-diagnostic.test.cjs`,
  `cloudflare/camp-notifications/test/economy-api.test.mjs` e
  `test/community-supporters-ui.test.cjs`.

- Diagnóstico v2: erros de OAuth exibem somente códigos permitidos e HTTP,
  distinguindo credenciais/permissões, indisponibilidade, timeout e formato
  inesperado. Corpos externos e descrições livres nunca chegam ao painel.
  Requisições autenticadas pedem JSON; vencimento numérico ou string numérica
  do token é aceito, com a mesma reutilização de token e cache de 10 minutos.

### Localizador de artes prontas (admin-tarefas)

- Interface: `js/admin-tarefas-locator.js` e `css/admin-tarefas-locator.css`. O atalho FFCP fica somente na lateral; o Localizador é uma aba independente.
- Dados privados: `functions/task-locator.js`, integrado no serviço autenticado `functions/admin-tasks-service.js`, usando o Durable Object existente. Não publica os links no GitHub e não inclui as artes no JSON inteiro do quadro/Firebase.
- Operações: `locatorList`, `locatorGet`, `locatorSave`, `locatorFavorite`, `locatorDelete`; acesso exclusivo do administrador. Tabelas criadas somente no primeiro acesso ao Localizador.
- Lista paginada: 24 resumos, cursor e índices por tipo/favorito/data. Busca FTS5 por nome, projeto, formato, palavras-chave e rótulos de links/legendas. Não indexa o corpo longo das legendas. Busca ao enviar o formulário; sem varredura periódica nem carregamento de imagens.
- Cada arte: nome, tipo, projeto/cliente, formato, favorito, até 20 palavras-chave, 12 links (primeiro é principal), 8 versões de legenda e observações. Detalhe completo buscado por ID só ao abrir/editar/copiar legenda. Cache em memória de 60 segundos, páginas e detalhes limitados; não persiste dados privados no armazenamento local.
- Limite de 1.000 artes; revisão por registro evita sobrescrever mudanças em outro aparelho. Reenvio idêntico não duplica registros. Excluir o cadastro não exclui o arquivo original no Canva/Drive/etc.
- O backup do quadro ativo e sua importação não incluem nem alteram o catálogo independente do Localizador.


## Camp ao vivo — painel administrativo

- `admin-camp-ao-vivo.html` mantém os controles originais; `app-loader.js` carrega o núcleo comprimido e os complementos em ordem.
- `admin-camp-ao-vivo/tournament-setup.js` gerencia fases, classificados e snapshots locais de cada fase.
- `admin-camp-ao-vivo/workspace.js` e `workspace.css` organizam a navegação por etapas, o diálogo de times/dias e as opções de lançamento. Não consultam APIs nem alteram a pontuação.
- O lançamento continua no `app.js.gz`; a revisão de edição por equipe impede que uma limpeza agendada de bolinha apague uma posição mais recente ou outra queda. Ao alterar o núcleo, descomprima, valide JavaScript e recomprima com gzip determinístico (`mtime=0`).
- Verificação: `NODE_PATH=<pasta-com-jsdom>/node_modules node --test test/camp-*.test.cjs`. A suíte cobre bolinhas, cores, focos, salvamento/restauração e transições de fase.

### Palpites do Mundial 2026

`ffws-global-2026/palpites/index.html` é uma página independente. `js/global-predictions.js` e `css/global-predictions.css` cuidam da interface. Home e Interações apenas apontam para ela, sem carregar votos por visitante. A pesquisa é local ao elenco da rodada; o contador não faz consultas.

No Worker Instagram, `global-prediction-service.js` reutiliza o ledger `awards` existente, sem migrar os votos. `global-prediction-identity.js` aceita a sessão de check-in ou valida o token Firebase assinado e o vínculo salvo da própria conta, incluindo o vínculo especial do proprietário. Não confiar em @/UID enviados pelo navegador. O calendário, grupos e elencos são os JSON existentes com cache em memória; `palpites-resultados.json` guarda apurações confirmadas.

### Global 2026 — Home e modelo do Camp ao Vivo

- `ffws-global-2026/camp-model.json`: calendário, grupos, aliases de equipes e cadastro dos jogadores em um arquivo compacto. Gerar com `node scripts/build-global-camp-model.cjs`; verificar com `--check`. Fontes: `dates.json`, `groups.json`, `teams.json`, `players.json` e fotos de `jogadores-resumo.json`.
- O Dia 1 da Fase 2 (19/11) está consolidado em `stages.json`, com seis quedas de equipes conferidas na Liquipedia (`segundaFase.source`), sem criar dados individuais. P Esports (101) e All Gamers Global (99) vão à final; os dez restantes recebem Resurrection Esports e GunDynasty no Dia 2.
- O Dia 2 da Fase 2 (20/11) foi consolidado das seis quedas publicadas no Camp (`segundaFase.sources`), conferindo os 12 times com a tabela oficial enviada pelo administrador. Fluxo W7M (106) e LOUD (101) vão à final; os dez restantes recebem Bigetron e Blue Cheese no Dia 3. Na Q5, o lançamento confirmado tem Buriram em 9º com 0 abates e xProjekt em 11º com 2: isso mantém os totais oficiais de 22 e 26 abates, respectivamente, em vez da inversão encontrada na Liquipedia. `Nova Terra` é normalizado para `Nexterra` nos filtros da base estática. Nenhum dado individual foi criado.
- `camp-model.json.officialRounds` inclui somente resultados coletivos das etapas posteriores à Fase 1, gerados das quedas de `stages.json`. O Camp usa esse arquivo para reabrir os dias concluídos e preparar o próximo dia em qualquer aparelho, sem consulta adicional ao banco. Um rascunho existente continua preservado; um dia anterior incompleto pode usar o fechamento oficial para calcular os participantes seguintes. Não colocar os 12 participantes do Dia 2 em `seededTeams`: esse campo identifica somente os dois entrantes do pool.
- `js/global-camp-core.js`: regras puras compartilhadas: entrada pelos pools, classificação diária, importação balanceada de `TeamOpponent` + `MS`, Champion Rush 110 e resumo da home. Não consulta contas nem Durable Objects.
- `admin-camp-ao-vivo/global-series.js`: modelo opcional exclusivamente no editor administrativo. Preserva um backup antes de trocar torneio/rodada, arquiva quedas por chave oficial e calcula os 12 participantes. Não migra nem substitui um torneio existente automaticamente. O editor público usa apenas `camp-ao-vivo/global-official.js`, que lê o resumo e uma rodada oficial sob demanda, sem nenhuma API de publicação; acompanhamento opcional a cada dois minutos com a página visível.
- Publicação administrativa explícita em Firebase `ffwsLive/global-2026`: `rounds` guarda os resultados confirmados; `revisions` protege contra sobrescrever uma edição concorrente; `home` guarda somente Top 6 e seleções diárias. A transação recalcula classificados e resumo uma vez por publicação. As regras existentes de `ffwsLive` permitem escrita apenas ao administrador.
- `js/home-global-results.js`: a home lê **somente** `/ffwsLive/global-2026/home.json`, deduplica chamadas em andamento e guarda cache de 90 segundos por aba. Atualiza periodicamente apenas com home visível. O resumo público inclui `dailyTeams` (totais compactos por equipe/dia) nas próximas publicações; a home usa isso e o resumo estático, sem ler rodadas completas.
- `ffws-global-2026/global.js`: Classificatória e Estatísticas leem `/ffwsLive/global-2026/rounds.json` sob demanda (90 segundos em memória, sem consulta periódica). Resultados oficiais em `stages.json` substituem a mesma queda vinda do Camp; as novas quedas continuam aparecendo ao vivo. O calendário transforma a chave em rodada/dia, mantendo as duas sessões separadas no filtro de rodada e suas quedas distintas no dia. Os mesmos placares alimentam os totais, médias, recordes e relatórios de equipes. Dados individuais por queda vêm do arquivo de jogadores; totais individuais por rodada não são convertidos em quedas fictícias.
- Fase 1: classificação geral; Fase 2: somente o dia mais recente, com pontuação zerada; repescagem/final: a própria etapa. Seleção diária: 2 rush/3º homem, 1 granadeiro, 1 suporte, sem completar funções ausentes com dados inventados. Dados individuais vazios ficam indisponíveis; rankings mostram cobertura parcial quando necessário.
- O Wiki de equipes contém posição e abates por equipe, não dano/assistências individuais. Estes são lançados no quadro de jogadores da rodada. A importação tem prévia, validação e confirmação separadas e nunca publica automaticamente.

#### Modelo pronto e envio conferido no admin

O modelo do Mundial aparece fora da seção recolhida de importação. A configuração manual fica em uma seção separada e o preset encerrado da WB S2 não aparece mais no painel nem é carregado automaticamente. Os backups antigos continuam importáveis.

O modelo grava as quatro fases em `cffTournamentPhasesV1` com a fase ativa explícita, além da chave de rodada. O editor legado mantém o cálculo isolado de cada confronto; a interface do modelo informa a fase real, sem chamar a classificatória de final.

Os códigos Wiki dos 24 participantes foram conferidos com o bloco `TeamParticipants` fornecido pelo administrador, preservados em `test/fixtures/global-camp-team-codes.json`. `teams.json.wikiName` é usado no catálogo e nos seletores do editor (por exemplo `ag.al`, `p esports`, `Pirate Esports`). `CFF_GLOBAL_CAMP_CORE.record(data,key,meta)` converte códigos para IDs canônicos ao publicar; `nativeDrop` faz a conversão inversa ao importar. Nunca alterar IDs usados em links, grupos e arquivos para corrigir um código Wiki.

O botão **Enviar resultados para o site** fica no início de **Resumos e códigos**. Ele abre um diálogo com as quedas completas, a classificação acumulada da Fase 1 (ou apenas o dia nas demais etapas) e a cobertura individual. Abrir, trocar a prévia ou cancelar não consulta o Firebase nem publica nada. Apenas **Confirmar e enviar ao site** autentica e envia o snapshot conferido. Uma edição posterior invalida a confirmação; uma queda incompleta fica no rascunho. O recibo por rodada torna a repetição de uma resposta perdida idempotente, e a revisão impede sobrescrever outro lançamento. Não reduzir o número de quedas já publicado.

Verificações: `test/global-camp-review.test.cjs`, `test/global-camp-browser.test.cjs` e `test/global-camp-home.test.cjs`.

#### Consulta de quedas e apresentação do Mundial

O filtro `v94DropFilter` do núcleo comprimido também funciona na visualização completa (rodada isolada), usada pelo modelo do Mundial. O indicador **QUEDA** abre opções **Só esta queda** e **Acumulado até aqui**. O filtro é visual: restaura as quedas, o resumo integral usado em exportação e o campeão ao terminar a renderização; o envio ao site continua usando os resultados completos. A chave de seleção inclui a rodada oficial, para não carregar o filtro de um confronto para outro. A visão geral do modo torneio conserva seu cálculo próprio e não recebe o filtro diário.

O título da tabela não inclui horário; datas e horários permanecem no calendário e nas configurações da rodada. `cffGlobalPresentationVersion: 5` marca a limpeza inicial dos indicadores regionais herdados em modelos antigos. Novos modelos começam sem emojis de classificação; as setas verdes/vermelhas de variação de posição continuam. O importador respeita `emojiRules` vazio, sem recriar a seta azul padrão. Verificação integrada: `test/camp-drop-history.test.cjs`.

Na reabertura, os campos do modelo são restaurados do backup inicial protegido pelo loader. Para autosaves antigos que perderam essa identificação, a recuperação exige uma única combinação de data e grupos oficiais; metadados podem vir do histórico local, mas as pontuações atuais nunca são substituídas por um snapshot antigo.

#### Rascunho do Camp entre aparelhos

O painel sincroniza somente o rascunho no Firebase privado `adminCampDraft/current`, ao salvar uma queda, publicar o Mundial ou usar **Salvar na nuvem**. O valor do snapshot é JSON serializado, para manter arrays e códigos Wiki com ponto (ex.: `ag.al`). Só a conta administrativa com UID fixado pode ler e gravar. **Abrir da nuvem** pede confirmação e preserva a cópia anterior deste navegador; a revisão protege contra sobrescrever outro aparelho. O botão consulta o backup legado somente quando não existe uma cópia nova. Sem consultas periódicas e sem depender do serviço legado de backup GitHub. **Puxar resultados publicados** recupera a rodada publicada mais recente, preservando as opções visuais do navegador; ele não recupera edições que ficaram só no celular.

## Tier Constructor — edição, prévia e formatos

- `tier-constructor.html` e `js/tier-constructor.js`: editor local; `renderTierPngBlob` é a mesma fonte para prévia, download, cópia e compartilhamento PNG.
- `state.settings.exportFormat`: `original`, `16:9` (1920×1080), `1:1` (1080×1080), `9:16` (1080×1920). O formato é salvo no projeto/JSON/link. O canvas completo é ajustado com margens, sem cortar faixas; stories reservam 12% no topo e no rodapé. A bandeja não entra no PNG.
- `css/tier-constructor-mobile-focus.css`: modo tela cheia mantém o banco original fixo embaixo e espaço de rolagem para a última row. Não duplicar o banco: seus elementos preservam arraste e toque/clique para posicionar.
- A prévia só é gerada quando aberta ou ao trocar o formato; URLs temporárias são revogadas ao fechar/trocar. Não acrescenta consultas ao Cloudflare. A página usa `data-cff-chat="off"` para impedir a inicialização do chat.
- Links curtos existentes continuam usando `/api/tier-share` no Worker da comunidade; não substituir o serviço ao alterar apenas o layout.

### Arraste por toque no Tier Constructor

`js/tier-constructor.js` registra os eventos de toque uma vez no documento: segurar 240 ms ativa o arraste; mover mais de 9 px antes desse prazo preserva a rolagem nativa. A logo flutuante e o destino destacado usam classes `tier-touch-*` na folha mobile. Soltar move via `moveImage`/`archiveImage`, preservando histórico/undo e autosave. Cancelamento, segundo dedo, perda de foco e Escape limpam o gesto sem mover. A rolagem automática só roda durante o arraste (bandeja horizontal, página ou painel em tela cheia). Não cria consultas de rede. Os testes de gestos ficam em `test/tier-constructor-nameplates.test.cjs`.

## Segurança de administração — UID fixo

- `scripts/bootstrap-admin-identity.mjs` consulta apenas a conta administrativa já existente no Firebase Auth, usando a service account do deploy. Grava `serverSecurity/adminUid` na primeira implantação; recusa trocar o UID automaticamente caso a conta seja recriada. Não altera senha, provedores ou cadastros.
- `database.rules.json` e o exemplo exigem o UID fixo além do e-mail em todas as permissões administrativas. `serverSecurity` não pode ser lido nem escrito por clientes, inclusive pelo administrador: manutenção somente pelo serviço confiável.
- Os dois workflows Cloudflare configuram `CFF_ADMIN_UID` antes de publicar o Worker. Sem configuração válida, o acesso administrativo é negado. A checagem dos tokens continua no servidor; o e-mail exibido pela interface não concede permissões.
- `functions/admin-identity.js` aplica a mesma política ao backup do camp e ao serviço legado de notificações. A leitura da política é pequena e fica em cache por 5 minutos; os Workers usam o binding, sem buscar o cadastro dos usuários.
- `scripts/verify-admin-security.mjs` confirma as regras efetivamente publicadas após o deploy, sem imprimir dados privados.
- Testes: `cloudflare/camp-notifications/test/auth-security.test.mjs` usa assinaturas RSA reais; `functions/test/admin-security-emulator.cjs` testa as regras compiladas em banco local de demonstração. O emulador usa REST com tokens simulados restritos ao projeto `demo-cff-admin-security`, jamais em produção.
- Recuperação: não apagar/recriar a conta administrativa sem atualizar o UID por um operador com IAM do Firebase e republicar os dois Workers. Uma mudança detectada interrompe o deploy em vez de conceder acesso à conta nova.

O endpoint legado `campGithubBackup` retornou 404 nesta revisão. O código de validação por UID está preparado em `functions/index.js`; o deploy das regras não cria nem ativa essa função. Sua ativação continua no workflow manual de backup e depende das permissões/APIs do Google Cloud. A publicação de regras e dos Workers é independente desse serviço.

### Faixa de apoio e divulgação da home

`index.html` monta quatro cards estáticos logo após `#news-hero-container`, fora das colunas do Mundial. `css/home-promos.css` mantém o padrão de arte **1200 × 400 px (3:1)**: quatro colunas em telas largas, duas em telas intermediárias e um card por vez no celular. As cores são discretas e distintas. `js/home-promos.js` alterna a cada seis segundos somente no mobile; permite deslizar, escolher um card e pausar. Interação, foco, aba oculta, saída da home, card fora da tela e movimento reduzido suspendem a troca automática. Não usa API, cookies ou novos dados remotos.

A contribuição usa `https://livepix.gg/nakataff`, inclusive no convite existente. O reconhecimento público de apoiadores saiu da home junto com a consulta `home-supporters.js`; o cadastro e o histórico administrativo continuam intactos. Divulgação e espaços disponíveis usam o WhatsApp de contato já informado. As artes futuras devem usar a mesma proporção e conter pouco texto.

`js/shared-navigation.js` e `css/shared-navigation.css` controlam a barra inferior pública. A aba lateral de 44 × 44 px, sem texto visual, usa chevrons opostos para abrir/fechar, cerca de 10% da altura da tela acima da posição anterior. Mantém os cinco atalhos, rótulos acessíveis e a preferência local existente. Os consumidores dos dois arquivos recebem a mesma versão de cache.

### Administração dos cards de publicidade

`admin-publi.html` (atalho em `admin.html`) usa o mesmo Firebase Auth administrativo. `js/admin-publi.js`, `js/promo-editor.mjs` e `js/promo-store.mjs` editam `homePromotions`: documento público limitado a oito cards, revisão, intervalo e data. Apenas o UID administrativo fixado em `serverSecurity/adminUid` escreve. A transação rejeita revisão desatualizada, preservando edições locais quando uma gravação falha. As regras nos dois arquivos são publicadas pelo workflow existente de banco, com testes locais no emulador.

`js/home-promos-model.mjs` centraliza padrões, validação HTTPS, cores, tamanhos e HTML seguro. `js/home-promos-public.mjs` faz uma leitura REST limitada do documento, reutilizada por cinco minutos por sessão. Não usa listener permanente nem lê outros dados do banco. Falha de rede ou configuração inválida mantém a faixa estática. Publicar no painel limpa o cache da própria sessão; outras sessões renovam em até cinco minutos. `js/home-promos.js` remonta o carrossel sem acumular timers/observadores após alterações. Pode ocultar cards e alterar o intervalo de 4 a 30 segundos.

Cada card é um único link acessível; o Instagram abre a consulta de valores no WhatsApp. Não há links aninhados nem ação separada para o perfil. A faixa usa a mesma largura `min(98%,1320px)` das notícias no PC e 100% no mobile. Não é necessário ampliar a home para manter 3:1. O envio de arte converte para WebP de 1200 × 400, com até 180 mil caracteres por card; também aceita imagem HTTPS. Nenhuma mídia vai para a base antes de Publicar. O convite de apoio lê o destino atual do card de apoio, se visível. A setinha da barra inferior some quando os menus laterais padrão ou público estão abertos.

### Repescagem encerrada e final preparada — 27/11/2026

`stages.json.lastChance.rows` guarda os totais oficiais das 12 equipes em dez quedas, enviados pelo administrador. RRQ, Blue Cheese, Resurrection e Bigetron avançaram. `coverage.collective: "totals"` distingue esses totais de resultados por queda; `rounds` permanece vazio e não há entradas individuais fictícias. A tabela, os resumos e a avaliação da projeção aceitam esses totais completos. Quando chegarem as planilhas, conferir os placares antes de substituir a cobertura por dados detalhados.

`stages.json.final.qualifiedTeams` identifica os 12 finalistas e a origem da vaga. O preparo replica essa lista para o resumo da home, o Início e `camp-model.json.finalists`; o Camp pode preparar a final sem inventar as dez quedas anteriores. A home mostra os finalistas na lateral, sem tratar a ordem da lista como classificação, e volta aos pontos reais quando a final começar.

### Criar quedas na final sem limite

`admin-camp-ao-vivo/drop-controls.js`, carregado pelo loader após o núcleo, disponibiliza **Nova Queda** abaixo do seletor quando Champion Rush sem limite está ativo. O seletor lista somente as quedas já criadas; a extensão automática do núcleo aguarda resultados em todas as anteriores. O botão permite acrescentar a 10ª e seguintes manualmente, captura a edição atual, preserva o histórico e salva no navegador usando os mecanismos existentes. Não publica resultados, não altera o Champion Point e não acrescenta quedas depois de um campeão definido. Testes integrados em `test/camp-infinite-drops.test.cjs`.

Antes de iniciar o núcleo, o loader restaura `ffws_v68_champion_rush.unlimited` a partir de `config.v68ChampionRushUnlimited` do backup protegido. Isso evita reabrir uma final infinita como se tivesse um total fixo de quedas; as demais preferências visuais são mantidas. Backups antigos sem esse campo não mudam a preferência existente.

### Mundial encerrado — 28/11/2026

`scripts/import-global-finals.py` importa **Repescagem** e **Grande Final** da planilha recebida, reaproveitando o validador Garena. A prévia confere quatro jogadores por time/queda, mapas, abates coletivos e individuais, identidades e pontos de colocação. Os dez placares da repescagem precisam reproduzir os totais já publicados. A final é validada por `global-camp-core.js`: a primeira vitória com ativação anterior em 110 pontos é do Fluxo, na Q10.

A final usa `stages.final.rounds` como fonte única por queda. `final.rows` preserva o campeão em primeiro: Fluxo 145 pontos; P Esports 160; LOUD 148; Team Flash 147. As posições do dia também seguem essa ordem oficial, sem reordenar o campeão pelos pontos. `stages.finished` encerra as consultas de rodadas pendentes. `final.mvp` registra Bops como MVP oficial informado pelo administrador; o ranking estatístico continua por abates, sem mudar os resultados de SAIFA ou LBT.

```sh
python scripts/import-global-finals.py /caminho/planilha.xlsx
python scripts/import-global-finals.py /caminho/planilha.xlsx --write
node scripts/prepare-competition-publication.cjs global --write
node scripts/prepare-competition-publication.cjs global --check
```

A importação adiciona 480 participações em cada etapa, preserva todas as anteriores e mantém a planilha fora do Git. `home-resumo.json` e `inicio-resumo.json` recebem `conclusion`: campeão, quatro atletas que disputaram a final e o MVP com suas métricas. A home substitui a contagem da final encerrada pelo destaque do campeão; mantém as estatísticas e a tabela final no resumo estático pequeno. `equipes-resumo.json` e os perfis recebem `result` e as conquistas do campeão/MVP. O elenco reserva é registrado sem criar estatísticas de participação na final.

`player-data/titles-local.json` também inclui o título coletivo dos cinco jogadores cadastrados do Fluxo e o prêmio individual de Bops. O bridge dos perfis de carreira reutiliza as estatísticas consolidadas e apresenta o resultado, sem somar duas vezes a mesma edição.


### Comparador e filtros do Raio-X de jogador e de equipe

`player-rx-data/2026/comparador.json` e `team-rx-data/2026/comparador.json` guardam números somáveis por competição e fase (`fields` dá a ordem das colunas). O arquivo de jogadores traz também a função (`r`: RUSH, GRAN, SUP ou nulo) e se é brasileiro (`br`). Para regenerar, depois de `build-player-rx.mjs`, rode `node scripts/build-rx-comparador.mjs`. A função vem, nesta ordem, da WB S2, do Mundial, da EWC e da WB S1; 3º homem conta como Rush e Sniper como Suporte. Quem só jogou a Copa FF não tem função cadastrada e é comparado com todas as posições. O mínimo de quedas é 20% do maior número do recorte, entre 3 e 20.

`js/raio-x-comum.js` e `css/raio-x-comum.css` têm o filtro com caixinhas e o comparador das duas páginas. Na URL, `comp`, `fase` e `time` aceitam listas separadas por vírgula. `groups`/`grupos` e `survival`/`lastChance`/`repescagem` contam como a mesma fase.

Os aspectos do comparador ficam em `versusMetrics` (`player-rx.js` e `team-rx.js`): os sem `extra` formam o padrão, sempre 8 por tipo de número. A pessoa marca de 1 a 8, e a escolha fica no `localStorage` em `cff-rx-aspectos-<página>-<tipo>`. Pontos de colocação são pontos menos abates nas quedas que têm os dois dados. Campo novo entra no fim de `compareFields`/`fields`, com nova versão na URL do `comparador.json`.

No Panorama, um líder precisa ter o dado em todas as quedas em que a fonte o oferece. Fases em que ninguém tem a métrica (Booyahs e pontos na Copa FF) não eliminam a equipe; o total aparece com `*`. `pancomp` e `panfase` também aceitam listas. A LAFF só entra com a caixinha “Somar LAFF” marcada.

### Raio-X da FFWS Brasil 2026 S2

A rota `/ffws-br-s2/stats/raio-x/` consulta `dados.json` no próprio diretório. Para reconstruir o arquivo, rode `node scripts/build-s2-raio-x.cjs caminho/ffwsLive-2026-s2.json` na raiz. O export precisa incluir `segundaFase` e `final`. A geração combina os lançamentos por queda com a classificatória e os aliases do MVP e confere os quatro jogadores e a soma dos abates de cada equipe em cada queda.

### Participações históricas sem estatísticas individuais

`player-data/archive-participations.json` é gerado com `node scripts/build-player-archive-participations.cjs` (use `--check` para conferir). Compila elencos oficiais de Mundiais e Copas FF anteriores a 2026 em `novos-torneios/`, usando IDs explícitos ou nickname brasileiro único com equipe confirmada em `player-data/passagens.json`. Não infere quedas ou abates. A colocação, quando disponível, é da equipe na final. O perfil combina esse índice com as edições individuais existentes; dados ausentes continuam nulos. Atualize a versão de cache do consumidor ao regenerar.

**Cards do Hall da Fama:** `js/hall-card-studio.js` recebe snapshots dos filtros e resultados de `hall-fame-lite.min.js` e `hall-evolution-export.js`; não busca estatísticas por conta própria. `css/hall-card-studio.css` define o editor responsivo. O PNG é renderizado localmente.

**Histórico nacional de perfis básicos LAFF:** `player-data/laff-national-history.json` é um índice compacto derivado de `lbffData.json`, das rotas e do cadastro de aliases. Regenerar com `node scripts/build-laff-national-history.cjs` quando essas fontes mudarem. Somente correspondências exatas e únicas; equipes e métricas ausentes permanecem desconhecidas. O perfil incorpora edições faltantes antes de somar o histórico, sem duplicar as já registradas.

**Equipes nos cards:** `player-data/card-team-history.json` é um índice compacto de passagens como jogador e participações confirmadas na LAFF S1, regenerado com `node scripts/build-card-team-history.cjs`. O Hall carrega o índice apenas ao abrir o resumo. O gerador do perfil usa as passagens locais e do cadastro de carreira, além das equipes das edições. Recortes não inferem times sem vínculo registrado.

## Admin tarefas: empresas, projetos e entregas Instagram

`projectPosts`: registros por empresa (data, título, conta Instagram sem @, previstos e concluídos); integram backup e merge por ID. `deletedAt` em projetos/empresas guarda exclusão reversível por 7 dias; filhos permanecem até expirar. `projectPurged` guarda apenas IDs definitivos para impedir que seeds e dispositivos desatualizados recriem itens. A limpeza remove redes, campos e entregas e desvincula tarefas, sem excluir tarefas independentes. O módulo puro `js/admin-tarefas-deliveries.js` tem cópia idêntica em `functions/tasks-project-retention.cjs` para o job Firebase `purgeExpiredTaskProjects` (horário, requer deploy). Cliente também limpa na abertura e durante uso. Não confundir com publicação automática no Instagram.

- Exclusão explícita de tarefa: `taskDeleted` mantém apenas IDs e prevalece no merge, inclusive contra snapshots atrasados. Arquivamento normal mantém proteção contra edição concorrente e não grava esses marcadores. `projectGoals` guarda metas por empresa/mês/perfil; posts aceitam formato, aprovação e link opcionais. Calendário editorial e relatório mensal usam o recorte ativo; duplicar zera entrega/aprovação/link. A exclusão definitiva de projeto remove as metas também.

## Central Studio — editor de camadas

A aba Editar abre uma composição local independente do arquivo de entrada; sem imagem, começa em uma tela transparente de 1080 × 1350. O atalho Nova arte também permite começar do zero. Os presets 4:5, 9:16, 1:1, 16:9, capa de notícia e 2K e as dimensões personalizadas ficam no início do painel. É possível mudar apenas a tela (ancorada ao centro) ou redimensionar as camadas proporcionalmente, inverter medidas e definir fundo sólido. O módulo `js/studio-layers.js` mantém até 12 camadas de imagens, textos e formas, com ordem, posição, dimensões, rotação, ajuste de cor, efeitos, visibilidade e bloqueio independentes. A primeira camada pode partir do recorte/ajustes da imagem atual. Histórico da composição é separado do conversor. Exportação individual e Copiar PNG usam a composição sem guias, com a resolução exata escolhida (sem meta de compressão que reduza a resolução); o lote permanece separado. A área de saída corta elementos fora dela. O módulo `js/studio-projects.js` guarda o rascunho e as cópias nomeadas no IndexedDB local, sem envio ao servidor. Sair ou iniciar nova arte com uma composição aberta pede confirmação. Testes: `node --test test/studio-layers.test.cjs test/studio-edge-effects.test.cjs`.

O editor carrega `js/studio-mask-ui.js` após o script da página. O painel permite arrastar camadas e abrir o menu de contexto. Máscaras são aplicadas antes de contorno e sombra, com coordenadas proporcionais. Só as predefinições salvas explicitamente ficam em localStorage, sem a foto.

O clique na composição alterna entre camadas visíveis sobrepostas, considerando transparência e máscaras por meio de um raster reduzido de seleção. O arraste preserva a camada escolhida. `js/studio-layers.js` contém a geometria da seleção e da rotação. Os controles de girar/excluir e as guias centrais aparecem somente na prévia; Shift encaixa a rotação em 15°, Alt desativa o encaixe de posição.

**Nomes alternativos na busca do topo:** `search-index-lite.json` guarda em `aliases` todos os nomes de cada jogador. Ao acrescentar um nome em `player-aliases.json`, inclua-o também no item do jogador nesse índice e troque a versão usada em `js/search-fast.min.js` (Home) e `js/public-shell.min.js` (demais páginas). `test/search-player-names.test.cjs` confere as duas buscas. Os jogadores da LAFF 2026 S2 e as equipes da S1 e da S2 entram com `node scripts/build-search-laff.cjs` (`--check` confere), com o mesmo ID da página do jogador; rode de novo quando `laff-2026-s2/data.json` ou `player-identities.json` mudar. O cadastro principal de outros nomes é o campo "Outros nicks / nomes anteriores" do admin de carreiras (`career_aliases` no Worker): a Home sempre consulta `/careers/search`, e as demais páginas só quando o índice local não tem o nome. Sem resultado direto, as duas barras sugerem nomes parecidos (`nearby`).

**Endereço das equipes da LAFF 2026 (S1 e S2):** todas usam `/equipe/{slug}`. `scripts/build-team-views.py` gera os nomes e endereços em `routes`, no `team-data/historical-index.json`, e em `js/team-routes.mjs`; `equipe-historica.html` redireciona por eles. Depois rode `node scripts/build-search-laff.cjs` para a busca.

**Filtro Todos / Final do Histórico por ano:** `js/player-year-history.js` só mostra o filtro no ano em que o jogador tem números da final. Usa `stages.final` de cada edição, `player-totals.json` (WB 2026 S2) e, ao abrir a seção, `ffws-br-2026-s1/player-stats.json` (WB 2026 S1). Antes de 2026 não há números individuais por fase.

**Perfis de equipe e jogador:** `css/perfil-topo.css` guarda o topo, as abas, as tabelas e as listas dos dois perfis, no mesmo desenho de `css/campeonato-topo.css`. `js/perfil-competicoes.js` dá a cada campeonato um só nome, link, tier e data; use-o em vez de escrever nomes à mão. Os abates da tabela de resultados vêm de `team-data/history/*.json` (`kills`, soma da campanha) e só aparecem quando todas as fases têm abates registrados.

**Totais individuais da WB 2026 S2:** `ffws-br-2026-s2/player-totals.json` soma todas as fases e alimenta os perfis de jogador e de equipe. Gere com `node scripts/build-s2-player-totals.cjs` (`--check` confere com o Hall); já roda em `scripts/atualizar-resultados.sh`. `player-stats.json` tem só a classificatória.
