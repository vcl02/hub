import { readFileSync } from 'node:fs';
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

test('detalhe lê fotos e vídeos antigos, repetindo só se a coluna nova não existir', async () => {
  const pedidos = [];
  let erro;

  const banco = {
    from() {
      return this;
    },
    select(campos) {
      pedidos.push(campos.split(','));

      return this;
    },
    eq() {
      return this;
    },
    single() {
      if (erro && pedidos.at(-1).includes('extracted_text')) return { error: erro };

      return {
        data: erro ? { transcription: 'fala' } : { extracted_text: 'texto da foto' },
      };
    },
  };

  const { lerConteudo } = carregarArquivos(['js/banco.js'], ['lerConteudo'], {
    supabase: { createClient: () => banco },
    SUPABASE_URL: '',
    SUPABASE_KEY: '',
    fetchComTeto: null,
    DONO: 'eu',
  });

  assert.equal((await lerConteudo('foto')).extracted_text, 'texto da foto');
  assert.ok(pedidos[0].includes('content_type') && pedidos[0].includes('extracted_text'));
  erro = { code: '42703' };
  assert.equal((await lerConteudo('video')).transcription, 'fala');
  assert.equal(pedidos.length, 3);
  assert.ok(
    pedidos[2].includes('transcription') && !pedidos[2].includes('extracted_text')
  );
  erro = { code: '42501' };
  await assert.rejects(lerConteudo('x'), (e) => e === erro);
  assert.equal(pedidos.length, 4);
});

test('migration 01 conserva a busca de vídeos e acrescenta o texto de imagens', () => {
  const sql = readFileSync('migrations/01-texto-imagens.sql', 'utf8');

  assert.match(sql, /add column if not exists extracted_text text/i);
  const busca = sql.split('alter column search set expression as')[1];

  assert.match(busca, /to_tsvector\('portuguese'/);
  assert.deepEqual(
    [...busca.matchAll(/coalesce\((\w+), ''\)/g)].map((m) => m[1]),
    ['title', 'summary', 'transcription', 'extracted_text']
  );
});
