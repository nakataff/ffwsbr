// A página de Notas CFF da S1 carrega só este módulo, sem stats-rankings.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../js/notas-cff.min.js'), 'utf8');

test('o filtro de mapa não depende de funções de outros módulos', () => {
  assert.ok(!/\bnormalizeMapName\b/.test(source));
  const context = vm.createContext({ window: {}, document: { addEventListener() {}, getElementById: () => null } });
  vm.runInContext(source, context);
  assert.equal(context.cffNotasMapName('Purgatory'), context.cffNotasMapName('Purgatório'));
  assert.equal(context.cffNotasMapName('NexTerra'), context.cffNotasMapName('Nova Terra'));
  assert.equal(context.cffNotasMapName(' Solara '), 'solara');
});
