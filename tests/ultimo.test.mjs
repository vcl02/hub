// Botão do app anterior (base/ultimo.js), sem navegador: as funções puras rodam num contexto isolado, sem `document`, e o
// arquivo carrega mudo (a parte da página só roda com document e location). A estrutura (cada app carrega e guarda o
// arquivo) está em tests/hub.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { carregarArquivos } from './funcoes.mjs';

const u = carregarArquivos(
  ['base/ultimo.js'],
  ['ULTIMO_APPS', 'ultimoPastaDoEndereco', 'ultimoRegistrar', 'ultimoParaMostrar']
);

test('ultimo: o mapa cobre os apps do hub, cada um com cor e ícone', () => {
  const pastas = readdirSync('.', { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const [pasta, a] of Object.entries(u.ULTIMO_APPS)) {
    assert.ok(pastas.includes(pasta), pasta);
    assert.match(a.cor, /^#[0-9a-f]{6}$/);
    assert.ok(a.nome && a.icone);
  }

  assert.deepEqual(Object.keys(u.ULTIMO_APPS).sort(), [
    'agua',
    'al',
    'biblioteca',
    'corpo',
    'desafios',
    'fin',
    'notas',
    'tr',
  ]);
});

test('ultimo: a pasta vem do endereço do app e é nula na página inicial', () => {
  assert.equal(u.ultimoPastaDoEndereco('/hub/al/'), 'al');
  assert.equal(u.ultimoPastaDoEndereco('/hub/al/index.html'), 'al');
  assert.equal(u.ultimoPastaDoEndereco('/corpo/'), 'corpo');
  assert.equal(u.ultimoPastaDoEndereco('/hub/'), null);
  assert.equal(u.ultimoPastaDoEndereco('/hub/index.html'), null);
  assert.equal(u.ultimoPastaDoEndereco('/hub/constructor/'), null);
});

test('ultimo: registrar passa o atual a anterior ao abrir outro app, e recarregar não muda nada', () => {
  let e = u.ultimoRegistrar({ atual: null, anterior: null }, 'al');

  assert.deepEqual({ ...e }, { atual: 'al', anterior: null });

  e = u.ultimoRegistrar(e, 'al'); // recarregou
  assert.deepEqual({ ...e }, { atual: 'al', anterior: null });

  e = u.ultimoRegistrar(e, 'agua');
  assert.deepEqual({ ...e }, { atual: 'agua', anterior: 'al' });

  e = u.ultimoRegistrar(e, 'agua'); // hub e de volta ao mesmo app: o anterior fica
  assert.deepEqual({ ...e }, { atual: 'agua', anterior: 'al' });

  e = u.ultimoRegistrar(e, 'al');
  assert.deepEqual({ ...e }, { atual: 'al', anterior: 'agua' });
});

test('ultimo: valor guardado desconhecido ou pasta desconhecida é ignorado', () => {
  assert.deepEqual(
    { ...u.ultimoRegistrar({ atual: 'x', anterior: '__proto__' }, 'tr') },
    { atual: 'tr', anterior: null }
  );
  assert.deepEqual(
    { ...u.ultimoRegistrar({ atual: 'al', anterior: 'fin' }, 'x') },
    { atual: 'al', anterior: 'fin' }
  );
  assert.deepEqual({ ...u.ultimoRegistrar(null, 'tr') }, { atual: 'tr', anterior: null });
});

test('ultimo: o botão mostra o anterior; sem anterior, igual ao app aberto ou desconhecido, não aparece', () => {
  assert.equal(u.ultimoParaMostrar({ atual: 'al', anterior: 'tr' }, 'al'), 'tr');
  assert.equal(u.ultimoParaMostrar({ atual: 'al', anterior: null }, 'al'), null);
  assert.equal(u.ultimoParaMostrar({ atual: 'al', anterior: 'al' }, 'al'), null);
  assert.equal(u.ultimoParaMostrar({ atual: 'al', anterior: 'x' }, 'al'), null);
  assert.equal(u.ultimoParaMostrar(undefined, 'al'), null);
});
