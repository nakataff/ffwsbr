# Central Free Fire — atalhos para manutenção

Antes de alterar dados competitivos ou criar uma página de torneio, leia
[docs/MAPA-DADOS.md](docs/MAPA-DADOS.md). O guia distingue fontes completas,
resumos, dados ao vivo e arquivos antigos com nomes parecidos.

- Reutilize o layout e as fontes existentes da mesma competição.
- Prefira JSON estático compacto e carregamento por aba. Não acrescente leituras
  de Firebase/Durable Objects para dados de torneios encerrados.
- Não presuma que `players.json` contém todas as etapas: na WB 2026 S2 o arquivo
  estático contém a classificatória; as páginas completas acrescentam os dados
  de `ffwsLive/2026-s2` com `js/ffws-live-provider.js`.
- Para o Início da S2, use os três `inicio-*.json`; para regenerá-los, use
  `scripts/build-s2-overview.cjs`. Não edite manualmente os Top 10 derivados.
- Ao alterar uma fonte, confira seus resumos e as versões de cache dos consumidores.
  Atualize o mapa se criar, renomear ou mudar a função de arquivos importantes.
- No `index.html`, módulos entram como `<script type="text/plain" data-cff-module="...">`, carregados por
  `js/home-modules.js`. Não use `<script type="module" src>` ali: ele segura as notícias até o Firebase responder.
- Ao adicionar ou trocar foto em `player-photos/s2/`, ou foto de jogador na raiz, rode
  `python3 scripts/build-photo-thumbs.py` (miniaturas e galeria do admin-carreiras; na `main` roda sozinho).

## Notas de atualização públicas

- A página `/notas-de-atualizacao.html` lê `data/notas-de-atualizacao.json`.
- Em toda mudança que afete a experiência pública do site, atualize esse JSON no mesmo commit (ou no commit final da mesma entrega). Use a data real em ISO YYYY-MM-DD, título curto, categoria, descrição em português e itens de novidade/correção; inclua um link interno quando útil.
- Mantenha a ordem mais recente primeiro, IDs únicos e preserve as notas anteriores. Não publique tokens, detalhes administrativos privados, dados pessoais ou mudanças internas irrelevantes. Não anuncie funcionalidade que ainda não foi entregue.
- Quando uma entrega tiver várias mudanças relacionadas, consolide-as numa única nota. Atualize `updatedAt` e verifique a página de notas. Não use a lista de commits como substituto de uma descrição pública clara.
