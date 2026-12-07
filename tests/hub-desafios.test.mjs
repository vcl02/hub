// Linhas dos Desafios na página inicial (sem navegador): o desenharDesafios do hub.js publicado, com a seção simulada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { iniciarHub } from './hub-falso.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// A seção ganha um mini-DOM (filhos .app com dataset, className, innerHTML, remove/before/after) para ver quem sobrevive.
function secaoDeDesafios() {
  const filhos = [];

  const no = () => {
    const n = {
      dataset: {},
      className: '',
      href: '',
      escritas: 0,
      style: { setProperty() {} },
      remove: () => filhos.splice(filhos.indexOf(n), 1),
      after: (x) => {
        if (filhos.includes(x)) filhos.splice(filhos.indexOf(x), 1);
        filhos.splice(filhos.indexOf(n) + 1, 0, x);
      },
      before: (x) => {
        if (filhos.includes(x)) filhos.splice(filhos.indexOf(x), 1);
        filhos.splice(filhos.indexOf(n), 0, x);
      },
      get nextElementSibling() {
        return filhos[filhos.indexOf(n) + 1] || null;
      },
    };

    let h = '';

    Object.defineProperty(n, 'innerHTML', {
      get: () => h,
      set: (v) => {
        h = v;
        n.escritas++;
      },
    });

    return n;
  };

  return {
    hidden: true,
    filhos,
    querySelectorAll: () => [...filhos],
    querySelector: () => filhos[0] || null,
    append: (x) => filhos.push(x),
    novo: no,
  };
}

test('linhas dos Desafios: o mesmo <a> sobrevive a dois desenhos, só reescreve o que mudou e remove o que saiu', () => {
  const H = iniciarHub(),
    sec = secaoDeDesafios();

  const regrasJs = path.join(RAIZ, 'desafios/js/regras.js');

  vm.runInContext(readFileSync(regrasJs, 'utf8'), H.contexto, { filename: regrasJs });
  H.contexto.document.createElement = () => sec.novo();
  H.contexto.document.getElementById = (id) => (id === 'h-desafios' ? sec : H.el(id));

  const desafio = (id, extra = {}) => ({
    id,
    titulo: 'Desafio ' + id,
    tipo: 'fazer',
    dias: 30,
    manutencao: 30,
    limite: 3,
    inicio: '2026-12-07',
    desfecho: null,
    desfechoEm: null,
    arquivado: false,
    criadaEm: `2026-12-01T0${id}:00:00Z`,
    ...extra,
  });

  const desenhar = (d, marcas = []) => {
    H.contexto.__d = { desafios: d, marcas };
    vm.runInContext(
      "dados = { desafios: __d }; desenharDesafios('2026-12-07', '2026-12-07', ['2026-12-07'])",
      H.contexto
    );
  };

  desenhar([desafio('1'), desafio('2')]);
  const [a1, a2] = [...sec.filhos];

  assert.equal(sec.hidden, false);
  assert.deepEqual(
    sec.filhos.map((x) => x.dataset.desafio),
    ['1', '2']
  );

  const escritas = [a1.escritas, a2.escritas];

  desenhar([desafio('1'), desafio('2')]);
  assert.equal(sec.filhos[0], a1, 'mesmo nó');
  assert.equal(sec.filhos[1], a2, 'mesmo nó');
  assert.deepEqual([a1.escritas, a2.escritas], escritas, 'nada mudou: não reescreve');

  // marcar o 1: só a linha 1 muda
  desenhar([desafio('1'), desafio('2')], [{ desafioId: '1', data: '2026-12-07' }]);
  assert.equal(sec.filhos[0], a1);
  assert.equal(a1.escritas, escritas[0] + 1);
  assert.equal(a2.escritas, escritas[1]);
  assert.match(a1.className, /feito/);

  // o 1 sai (arquivado): o 2 continua sendo o mesmo nó
  desenhar([desafio('1', { arquivado: true }), desafio('2')]);
  assert.deepEqual(
    sec.filhos.map((x) => x.dataset.desafio),
    ['2']
  );
  assert.equal(sec.filhos[0], a2);

  desenhar([desafio('1', { arquivado: true }), desafio('2', { arquivado: true })]);
  assert.equal(sec.filhos.length, 0);
  // sem desafios, a seção fica: o título leva ao app (é o único caminho até ele para criar o primeiro)
  assert.equal(sec.hidden, false);
});
