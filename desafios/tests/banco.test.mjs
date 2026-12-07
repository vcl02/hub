// Banco dos Desafios (sem navegador): o js/banco.js publicado roda inteiro em node:vm sobre a nuvem falsa da raiz, com o
// relógio parado. Criar, marcar e enviar; dois aparelhos no mesmo desafio (as marcas dos dois ficam, cada coluna mudada fica);
// apagar não apaga o que o outro mudou; envio sem resposta (metrô) não duplica; formato antigo guardado no aparelho não vira
// pendente; ao abrir, o que está pendente aqui fica e o resto vem da nuvem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aparelho, json } from './helpers/rodar.mjs';

const U = { id: 'u1' },
  HOJE = '2026-12-07',
  ONTEM = '2026-12-06',
  ANTEONTEM = '2026-12-05';

const linhaDesafio = (x = {}) => ({
  user_id: 'u1',
  id: 'd1',
  titulo: 'Sem açúcar',
  tipo: 'evitar',
  dias: 30,
  inicio: ANTEONTEM,
  temporada_id: null,
  arquivado: false,
  criada_em: '2026-12-05T10:00:00+00:00',
  editada_em: '2026-12-05T10:00:00+00:00',
  ...x,
});

const marca = (data, desafio_id = 'd1') => ({
  user_id: 'u1',
  desafio_id,
  data,
  marcada_em: `${data}T20:00:00+00:00`,
});

const nuvemCom = (tabelas = {}) => ({
  tabelas: {
    desafios_temporada: [],
    desafios_desafio: [linhaDesafio()],
    desafios_dia: [],
    ...tabelas,
  },
});

async function aberto(nuvem, agora) {
  const B = aparelho(nuvem, agora);

  await B.carregar(U, () => {});

  return B;
}

const escritas = (nuvem) => nuvem.pedidos.filter(([tipo]) => tipo !== 'select');
const dias = (nuvem) => nuvem.tabelas.desafios_dia.map((m) => m.data).sort();

test('criar temporada e desafio, marcar o dia e enviar: tudo na nuvem, com a conta, e nada pendente', async () => {
  const nuvem = nuvemCom({ desafios_desafio: [] }),
    B = await aberto(nuvem);

  const t = B.criarTemporada({ titulo: ' Verão ' });

  assert.equal(t.ok, true);
  assert.equal(t.temporada.dias, 60);
  assert.equal(t.temporada.inicio, HOJE);

  const d = B.criarDesafio({ titulo: 'Ler', temporadaId: t.temporada.id });

  assert.equal(d.ok, true);
  assert.equal(d.desafio.dias, 30);
  assert.equal(d.desafio.tipo, 'fazer');
  assert.equal(
    B.criarDesafio({ titulo: 'X', temporadaId: 'naoexiste' }).campo,
    'temporadaId'
  );
  assert.equal(B.criarDesafio({ titulo: '' }).ok, false);

  assert.deepEqual(json(B.marcarDia(d.desafio.id)), { ok: true, ja: false });
  assert.deepEqual(json(B.marcarDia(d.desafio.id)), { ok: true, ja: true }); // toque repetido: a mesma linha
  assert.equal(B.marcarDia(d.desafio.id, '2026-12-08').ok, false); // futuro
  assert.equal(B.marcarDia(d.desafio.id, ONTEM).ok, false); // antes do início
  assert.equal(B.E.db.marcas.length, 1);
  assert.ok(B.temPendente());

  await B.enviar();

  assert.equal(B.E.erroSync, '');
  assert.equal(B.temPendente(), false);
  assert.equal(nuvem.tabelas.desafios_temporada.length, 1);
  assert.equal(nuvem.tabelas.desafios_temporada[0].titulo, 'Verão');
  assert.equal(nuvem.tabelas.desafios_desafio[0].temporada_id, t.temporada.id);
  assert.deepEqual(dias(nuvem), [HOJE]);
  assert.ok(
    Object.values(nuvem.tabelas)
      .flat()
      .every((l) => l.user_id === 'u1')
  );
  assert.deepEqual(json(B.E.base), json(B.linhas(B.E.db)));
});

test('dois aparelhos no mesmo desafio: as marcas dos dois ficam e cada coluna mudada fica (título de um, dias do outro)', async () => {
  const nuvem = nuvemCom(),
    A = await aberto(nuvem),
    B = await aberto(nuvem); // B fica parado com a cópia de agora

  A.marcarDia('d1', ANTEONTEM);
  A.marcarDia('d1', ONTEM);
  A.editarDesafio('d1', { dias: 10 });
  await A.enviar();

  B.marcarDia('d1', HOJE);
  B.editarDesafio('d1', { titulo: 'Zero açúcar' });
  await B.enviar();

  assert.equal(B.E.erroSync, '');
  assert.deepEqual(dias(nuvem), [ANTEONTEM, ONTEM, HOJE]);
  assert.equal(nuvem.tabelas.desafios_desafio.length, 1);
  assert.equal(nuvem.tabelas.desafios_desafio[0].titulo, 'Zero açúcar');
  assert.equal(nuvem.tabelas.desafios_desafio[0].dias, 10);
  // B ficou com a linha mesclada (os dias que A mudou), sem nada pendente
  assert.equal(B.E.db.desafios[0].dias, 10);
  assert.equal(B.temPendente(), false);

  // reaberto, B tem as marcas de A: a sequência é a dos dois
  const B2 = await aberto(nuvem);

  assert.deepEqual(json(B2.E.db.marcas.map((m) => m.data)), [ANTEONTEM, ONTEM, HOJE]);

  // os dois marcaram o mesmo dia: uma linha só
  const C = await aberto(nuvem);

  A.marcarDia('d1', HOJE);
  await A.enviar();
  C.desmarcarDia('d1', HOJE);
  C.marcarDia('d1', HOJE);
  await C.enviar();
  assert.equal(nuvem.tabelas.desafios_dia.filter((m) => m.data === HOJE).length, 1);
});

test('apagar não apaga o que outro aparelho mudou depois: o desafio fica e volta para este aparelho', async () => {
  const nuvem = nuvemCom({ desafios_dia: [marca(ANTEONTEM)] }),
    A = await aberto(nuvem),
    B = await aberto(nuvem);

  A.editarDesafio('d1', { titulo: 'Renomeado no celular' });
  await A.enviar();

  B.apagarDesafio('d1');
  assert.equal(B.E.db.desafios.length, 0);
  assert.equal(B.E.db.marcas.length, 0);
  await B.enviar();

  assert.equal(B.E.erroSync, '');
  assert.equal(
    nuvem.tabelas.desafios_desafio.length,
    1,
    'o desafio mudado no outro aparelho fica'
  );
  assert.equal(nuvem.tabelas.desafios_desafio[0].titulo, 'Renomeado no celular');
  assert.equal(B.E.db.desafios[0]?.titulo, 'Renomeado no celular', 'e volta para cá');
  assert.equal(B.temPendente(), false);
  // a marca, que ninguém mudou, saiu como B pediu
  assert.deepEqual(dias(nuvem), []);
});

test('metrô: o envio chega sem resposta; a tentativa seguinte não duplica nem perde, e o voo é limpo', async () => {
  const nuvem = nuvemCom(),
    A = await aberto(nuvem);

  A.marcarDia('d1', ANTEONTEM);
  A.editarDesafio('d1', { titulo: 'Sem doce' });
  nuvem.semResposta = true;
  await A.enviar();

  assert.match(A.E.erroSync, /fetch/i);
  assert.ok(A.temPendente(), 'sem resposta: continua pendente');
  assert.equal(nuvem.tabelas.desafios_desafio[0].titulo, 'Sem doce', 'mas chegou');
  assert.deepEqual(dias(nuvem), [], 'o erro parou o envio antes das marcas');
  assert.notEqual(A.guardado.get('desafios.vooLinhas.u1') ?? '{}', '{}', 'voo guardado');

  // no meio, outro aparelho muda os dias do mesmo desafio
  nuvem.tabelas.desafios_desafio[0].dias = 45;
  nuvem.semResposta = false;
  A.marcarDia('d1', ONTEM);
  await A.enviar();

  assert.equal(A.E.erroSync, '');
  assert.equal(A.temPendente(), false);
  assert.deepEqual(dias(nuvem), [ANTEONTEM, ONTEM]);
  assert.equal(nuvem.tabelas.desafios_desafio.length, 1);
  assert.equal(nuvem.tabelas.desafios_desafio[0].titulo, 'Sem doce');
  assert.equal(nuvem.tabelas.desafios_desafio[0].dias, 45, 'o do outro aparelho fica');
  assert.equal(A.guardado.get('desafios.vooLinhas.u1'), '{}');
});

test('formato antigo no aparelho (instantes do servidor, campos a mais, título com espaços): não vira pendente nem grava', async () => {
  const nuvem = nuvemCom({ desafios_dia: [marca(ANTEONTEM)] }),
    B = aparelho(nuvem);

  const antigo = {
    desafios: [
      {
        id: 'd1',
        titulo: ' Sem  açúcar ',
        tipo: 'evitar',
        dias: '30',
        inicio: ANTEONTEM,
        temporadaId: null,
        arquivado: false,
        criadaEm: '2026-12-05T10:00:00+00:00',
        editadaEm: '2026-12-05T10:00:00.000000+00:00',
        cor: 'vermelho', // campo de uma versão que não existe mais
      },
    ],
    marcas: [
      { desafioId: 'd1', data: ANTEONTEM, marcadaEm: '2026-12-05T20:00:00+00:00' },
    ],
  };

  const baseAntiga = {
    desafios_desafio: {
      d1: { ...linhaDesafio(), titulo: 'Sem  açúcar', dias: '30', user_id: undefined },
    },
    desafios_dia: { 'd1|2026-12-05': marca(ANTEONTEM) },
  };

  B.guardado.set('desafios.db.u1', JSON.stringify(antigo));
  B.guardado.set('desafios.base.u1', JSON.stringify(baseAntiga));
  await B.carregar(U, () => {});

  assert.equal(B.temPendente(), false);
  assert.deepEqual(escritas(nuvem), []);
  assert.equal(B.E.db.desafios[0].titulo, 'Sem açúcar');
  assert.equal(B.E.db.marcas.length, 1);
});

test('abrir com pendente que não subiu: o daqui fica (com a base de antes), o resto vem da nuvem, e o envio mescla', async () => {
  const nuvem = nuvemCom({
      desafios_desafio: [linhaDesafio(), linhaDesafio({ id: 'd2', titulo: 'Correr' })],
    }),
    A = await aberto(nuvem);

  // A muda o título do d1 e marca ontem, sem internet
  nuvem.offline = true;
  A.editarDesafio('d1', { titulo: 'Título daqui' });
  A.marcarDia('d1', ANTEONTEM);
  await A.enviar();
  assert.ok(A.temPendente());

  const copia = A.guardado.get('desafios.db.u1'),
    base = A.guardado.get('desafios.base.u1');

  // enquanto isso, outro aparelho muda os dias do d1, renomeia o d2 e apaga nada
  nuvem.offline = false;
  nuvem.tabelas.desafios_desafio[0].dias = 21;
  nuvem.tabelas.desafios_desafio[1].titulo = 'Correr 5 km';

  // A reabre; a gravação no servidor falha (a leitura funciona)
  nuvem.recusar = { desafios_desafio: 'erro do servidor' };
  const A2 = aparelho(nuvem);

  A2.guardado.set('desafios.db.u1', copia);
  A2.guardado.set('desafios.base.u1', base);
  await A2.carregar(U, () => {});

  const porId = (id) => A2.E.db.desafios.find((x) => x.id === id);

  assert.equal(porId('d1').titulo, 'Título daqui', 'pendente fica');
  assert.equal(porId('d2').titulo, 'Correr 5 km', 'sem pendente: vem da nuvem');
  assert.equal(A2.E.base.desafios_desafio.d1.dias, 30, 'a base do pendente é a de antes');
  assert.ok(A2.temPendente());

  delete nuvem.recusar;
  await A2.enviar();

  assert.equal(A2.E.erroSync, '');
  const d1 = nuvem.tabelas.desafios_desafio.find((x) => x.id === 'd1');

  assert.equal(d1.titulo, 'Título daqui');
  assert.equal(d1.dias, 21, 'os dias que o outro aparelho mudou não somem');
  assert.equal(porId('d1').dias, 21);
  assert.deepEqual(dias(nuvem), [ANTEONTEM]);
  assert.equal(A2.temPendente(), false);
});

test('apagado em outro aparelho e intocado aqui: sai daqui ao abrir (não volta para a nuvem)', async () => {
  const nuvem = nuvemCom({ desafios_dia: [marca(ANTEONTEM)] }),
    A = await aberto(nuvem);

  const copia = A.guardado.get('desafios.db.u1'),
    base = A.guardado.get('desafios.base.u1');

  nuvem.tabelas.desafios_desafio = [];
  nuvem.tabelas.desafios_dia = [];

  const A2 = aparelho(nuvem);

  A2.guardado.set('desafios.db.u1', copia);
  A2.guardado.set('desafios.base.u1', base);
  await A2.carregar(U, () => {});

  assert.deepEqual(json(A2.E.db), { temporadas: [], desafios: [], marcas: [] });
  assert.equal(A2.temPendente(), false);
  assert.deepEqual(escritas(nuvem), []);
});

test('recomeçar: o início vira hoje e as marcas antigas ficam; apagar a temporada deixa os desafios sem temporada', async () => {
  const nuvem = nuvemCom({
      desafios_temporada: [
        {
          user_id: 'u1',
          id: 't1',
          titulo: 'Verão',
          dias: 60,
          inicio: '2026-12-01',
          arquivada: false,
          criada_em: '2026-12-01T10:00:00+00:00',
          editada_em: '2026-12-01T10:00:00+00:00',
        },
      ],
      desafios_desafio: [linhaDesafio({ temporada_id: 't1' })],
      desafios_dia: [marca(ANTEONTEM)],
    }),
    A = await aberto(nuvem);

  assert.equal(A.recomecarDesafio('d1').desafio.inicio, HOJE);
  assert.equal(A.E.db.marcas.length, 1);
  assert.equal(A.apagarTemporada('t1').ok, true);
  assert.equal(A.E.db.desafios[0].temporadaId, null);
  assert.equal(A.arquivarDesafio('d1').desafio.arquivado, true);
  await A.enviar();

  assert.equal(A.E.erroSync, '');
  assert.deepEqual(nuvem.tabelas.desafios_temporada, []);
  assert.equal(nuvem.tabelas.desafios_desafio[0].inicio, HOJE);
  assert.equal(nuvem.tabelas.desafios_desafio[0].temporada_id, null);
  assert.equal(nuvem.tabelas.desafios_desafio[0].arquivado, true);
  assert.deepEqual(dias(nuvem), [ANTEONTEM], 'a marca antiga continua na nuvem');
});
