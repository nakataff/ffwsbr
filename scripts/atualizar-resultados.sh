#!/bin/sh
# Depois de editar o arquivo de um campeonato, atualiza equipes, títulos e campeões da home.
# Uso: sh scripts/atualizar-resultados.sh [--check]
set -e
cd "$(dirname "$0")/.."
python3 scripts/build-career-results.py "$@"
python3 scripts/build-team-views.py "$@"
node scripts/build-home-champions.cjs "$@"
node scripts/build-campeonatos.cjs "$@"
node scripts/build-paginas-torneios.cjs "$@"
node scripts/build-s2-player-totals.cjs "$@"
