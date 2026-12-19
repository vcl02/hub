import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarArquivos } from '../../tests/funcoes.mjs';

test('originais só do TikTok por HTTPS, palavras-chave em texto', () => {
  const { linkOriginal, palavras } = carregarArquivos(
    ['js/util.js'],
    ['linkOriginal', 'palavras'],
    { URL }
  );

  const url = 'https://www.tiktok.com/@eu/video/111';

  assert.equal(linkOriginal(url), url);

  for (const s of [
    'javascript:alert(1)',
    'https://www.tiktok.com.evil.com/',
    'https://x@tiktok.com/',
    'http://tiktok.com/',
    'https://tiktok.com:8080/',
  ])
    assert.equal(linkOriginal(s), null);
  assert.equal(palavras({ keywords: ['pão', 'ovos'] }), '#pão  #ovos');
});
test('paginação tem uma linha extra e exclusão exige dono, id e resposta do banco', async () => {
  const filtros = [];

  const banco = {
    from(tabela) {
      assert.equal(tabela, 'knowledge_contents');

      return this;
    },
    select() {
      return this;
    },
    eq(k, v) {
      filtros.push([k, v]);

      return this;
    },
    order() {
      return this;
    },
    range(a, b) {
      return { data: [a, b] };
    },
    delete() {
      return this;
    },
    single() {
      return { error: Error('sem acesso') };
    },
  };

  const { listarConteudos, apagarConteudo } = carregarArquivos(
    ['js/banco.js'],
    ['listarConteudos', 'apagarConteudo'],
    {
      supabase: { createClient: () => banco },
      SUPABASE_URL: '',
      SUPABASE_KEY: '',
      fetchComTeto: null,
      DONO: 'eu',
    }
  );

  assert.deepEqual(await listarConteudos('', null, 20), [20, 40]);
  filtros.length = 0;
  await assert.rejects(apagarConteudo('um'), /sem acesso/);
  assert.deepEqual(filtros, [
    ['user_id', 'eu'],
    ['id', 'um'],
  ]);
});
