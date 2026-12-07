// Banco dos Desafios (sem navegador): o js/banco.js publicado roda inteiro em node:vm sobre a nuvem falsa da raiz, com o
// relógio parado. Criar, editar, marcar, desmarcar, decidir, recomeçar (sem perder marcas), apagar e enviar com as colunas
// manutencao, limite, desfecho e desfecho_em; dois aparelhos no mesmo desafio (as marcas dos dois ficam, cada coluna mudada
// fica); apagar não apaga o que o outro mudou; envio sem resposta (metrô) não duplica; formato antigo guardado no aparelho não
// vira pendente; ao abrir, o que está pendente aqui fica e o resto vem da nuvem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aparelho, json } from './helpers/rodar.mjs';

const U = { id: 'u1' },
  HOJE = '2026-12-07',
  AMANHA = '2026-12-08',
  ONTEM = '2026-12-06',
  ANTEONTEM = '2026-12-05';

const linhaDesafio = (x = {}) => ({
  user_id: 'u1',
  id: 'd1',
  titulo: 'Sem açúcar',
  tipo: 'fazer',
  dias: 30,
  manutencao: 30,
  limite: 3,
  inicio: ANTEONTEM,
  desfecho: null,
  desfecho_em: null,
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

test('criar com os padrões, marcar o dia e enviar: tudo na nuvem, com a conta e as colunas novas, e nada pendente', async () => {
  const nuvem = nuvemCom({ desafios_desafio: [] }),
    B = await aberto(nuvem);

  const d = B.criarDesafio({ titulo: ' Ler ' });

  assert.equal(d.ok, true);
  assert.deepEqual(
    json([
      d.desafio.tipo,
      d.desafio.dias,
      d.desafio.manutencao,
      d.desafio.limite,
      d.desafio.inicio,
      d.desafio.desfecho,
      d.desafio.desfechoEm,
    ]),
    ['fazer', 30, 30, 3, HOJE, null, null]
  );
  assert.equal(d.desafio.titulo, 'Ler');
  assert.equal(B.criarDesafio({ titulo: '' }).ok, false);
  assert.equal(B.criarDesafio({ titulo: 'X', limite: 8 }).campo, 'limite');
  assert.equal(B.E.db.desafios.length, 1, 'o inválido não criou nada');

  assert.deepEqual(json(B.marcarDia(d.desafio.id)), { ok: true, ja: false });
  assert.deepEqual(json(B.marcarDia(d.desafio.id)), { ok: true, ja: true }); // toque repetido: a mesma linha
  assert.equal(B.E.db.marcas.length, 1);
  assert.ok(B.temPendente());

  await B.enviar();

  assert.equal(B.E.erroSync, '');
  assert.equal(B.temPendente(), false);
  assert.equal(nuvem.tabelas.desafios_desafio.length, 1);

  const l = nuvem.tabelas.desafios_desafio[0];

  assert.deepEqual(
    [l.titulo, l.tipo, l.dias, l.manutencao, l.limite, l.desfecho, l.desfecho_em],
    ['Ler', 'fazer', 30, 30, 3, null, null]
  );
  assert.deepEqual(dias(nuvem), [HOJE]);
  assert.ok(
    Object.values(nuvem.tabelas)
      .flat()
      .every((x) => x.user_id === 'u1')
  );
  assert.deepEqual(json(B.E.base), json(B.linhas(B.E.db)));
});

test('editar: só os campos dados mudam; o inválido não muda nada; manutenção 0 e limite 0 valem', async () => {
  const B = await aberto(nuvemCom());

  const r = B.editarDesafio('d1', { manutencao: '0', limite: 0, titulo: ' Novo  nome ' });

  assert.equal(r.ok, true);
  assert.deepEqual(
    json([r.desafio.titulo, r.desafio.manutencao, r.desafio.limite, r.desafio.dias]),
    ['Novo nome', 0, 0, 30]
  );
  assert.ok(r.desafio.editadaEm > '2026-12-05T10:00:00.000Z');

  const antes = JSON.stringify(B.E.db);

  assert.equal(B.editarDesafio('d1', { dias: 0 }).campo, 'dias');
  assert.equal(B.editarDesafio('d1', { limite: 9 }).campo, 'limite');
  assert.equal(B.editarDesafio('d1', { inicio: '2026-02-30' }).campo, 'inicio');
  assert.equal(B.editarDesafio('nao', { titulo: 'X' }).ok, false);
  assert.equal(JSON.stringify(B.E.db), antes);
});

test('marcar e desmarcar: só do início até hoje; depois do fim só no hábito fixo; desmarcar o que não está marcado não muda nada', async () => {
  const nuvem = nuvemCom({
      desafios_desafio: [
        linhaDesafio({ dias: 2, manutencao: 2, inicio: '2026-11-20' }),
        linhaDesafio({
          id: 'h',
          dias: 2,
          manutencao: 2,
          inicio: '2026-11-20',
          desfecho: 'habito',
          desfecho_em: '2026-11-25',
        }),
      ],
    }),
    B = await aberto(nuvem);

  assert.equal(B.marcarDia('d1', AMANHA).ok, false, 'dia futuro');
  assert.equal(B.marcarDia('d1', '2026-11-19').ok, false, 'antes do início');
  assert.equal(
    B.marcarDia('d1', '2026-11-24').ok,
    false,
    'depois do fim (20 + 4 dias: até 23)'
  );
  assert.equal(B.marcarDia('d1', 'abc').ok, false);
  assert.equal(B.marcarDia('nao', HOJE).ok, false);
  assert.equal(B.marcarDia('d1', '2026-11-23').ok, true, 'o último dia');
  assert.equal(B.marcarDia('h', '2026-11-30').ok, true, 'hábito: segue depois do fim');
  assert.equal(B.E.db.marcas.length, 2);

  assert.deepEqual(json(B.desmarcarDia('d1', '2026-11-23')), { ok: true });
  assert.equal(B.E.db.marcas.length, 1);
  assert.deepEqual(json(B.desmarcarDia('d1', '2026-11-23')), { ok: true });
  assert.equal(B.E.db.marcas.length, 1);
  assert.equal(B.desmarcarDia('nao', HOJE).ok, false);

  await B.enviar();
  assert.deepEqual(dias(nuvem), ['2026-11-30']);
});

test('decidir: hábito grava o dia da escolha (hoje), encerrar também, null desfaz; o mesmo desfecho de novo não muda nada; e sobe para a nuvem', async () => {
  const nuvem = nuvemCom(),
    B = await aberto(nuvem);

  assert.equal(B.decidirDesafio('d1', 'aguentei').ok, false);
  assert.equal(B.decidirDesafio('nao', 'habito').ok, false);
  assert.equal(B.E.db.desafios[0].desfecho, null);

  const h = B.decidirDesafio('d1', 'habito');

  assert.deepEqual(json([h.ok, h.desafio.desfecho, h.desafio.desfechoEm]), [
    true,
    'habito',
    HOJE,
  ]);
  await B.enviar();
  assert.deepEqual(
    [
      nuvem.tabelas.desafios_desafio[0].desfecho,
      nuvem.tabelas.desafios_desafio[0].desfecho_em,
    ],
    ['habito', HOJE]
  );

  // outro dia, o mesmo desfecho: a escolha original fica (não muda a data)
  const depois = await aberto(nuvem, '2026-12-09T15:00:00.000Z');

  depois.decidirDesafio('d1', 'habito');
  assert.equal(depois.E.db.desafios[0].desfechoEm, HOJE);
  assert.equal(depois.temPendente(), false);

  const e = depois.decidirDesafio('d1', 'encerrado');

  assert.deepEqual(json([e.desafio.desfecho, e.desafio.desfechoEm]), [
    'encerrado',
    '2026-12-09',
  ]);

  depois.decidirDesafio('d1', null);
  assert.deepEqual(
    json([depois.E.db.desafios[0].desfecho, depois.E.db.desafios[0].desfechoEm]),
    [null, null]
  );
  await depois.enviar();
  assert.deepEqual(
    [
      nuvem.tabelas.desafios_desafio[0].desfecho,
      nuvem.tabelas.desafios_desafio[0].desfecho_em,
    ],
    [null, null]
  );
});

test('recomeçar: o início vira hoje, o desfecho e o dia da escolha somem, e as marcas antigas ficam (aqui e na nuvem)', async () => {
  const nuvem = nuvemCom({
      desafios_desafio: [
        linhaDesafio({ desfecho: 'habito', desfecho_em: ONTEM, inicio: '2026-10-01' }),
      ],
      desafios_dia: [marca('2026-10-01'), marca(ANTEONTEM)],
    }),
    A = await aberto(nuvem);

  const r = A.recomecarDesafio('d1');

  assert.deepEqual(json([r.desafio.inicio, r.desafio.desfecho, r.desafio.desfechoEm]), [
    HOJE,
    null,
    null,
  ]);
  assert.equal(A.E.db.marcas.length, 2);
  assert.equal(A.recomecarDesafio('nao').ok, false);

  await A.enviar();
  assert.equal(A.E.erroSync, '');
  assert.equal(nuvem.tabelas.desafios_desafio[0].inicio, HOJE);
  assert.equal(nuvem.tabelas.desafios_desafio[0].desfecho_em, null);
  assert.deepEqual(dias(nuvem), ['2026-10-01', ANTEONTEM], 'nenhuma marca se perde');

  // já começa hoje e sem desfecho: nada muda
  A.recomecarDesafio('d1');
  assert.equal(A.temPendente(), false);
});

test('recomeçar um "parar" com "cedi" marcado hoje: o início vira amanhã (hoje quebraria de novo); fazer com marca hoje começa hoje', async () => {
  const nuvem = nuvemCom({
      desafios_desafio: [
        linhaDesafio({ tipo: 'parar', inicio: ANTEONTEM }),
        linhaDesafio({ id: 'f', tipo: 'fazer', inicio: ANTEONTEM }),
      ],
      desafios_dia: [marca(ONTEM), marca(HOJE), marca(HOJE, 'f')],
    }),
    A = await aberto(nuvem);

  assert.equal(A.recomecarDesafio('d1').desafio.inicio, AMANHA);
  assert.equal(A.recomecarDesafio('f').desafio.inicio, HOJE);
  assert.equal(A.E.db.marcas.length, 3);

  // de novo: já começa amanhã, nada muda
  A.recomecarDesafio('d1');
  await A.enviar();
  assert.equal(nuvem.tabelas.desafios_desafio.find((x) => x.id === 'd1').inicio, AMANHA);
  assert.equal(A.temPendente(), false);

  // sem "cedi" hoje, o parar recomeça hoje
  A.desmarcarDia('d1', HOJE);
  assert.equal(A.recomecarDesafio('d1').desafio.inicio, HOJE);
});

test('arquivar e apagar: arquivar não mexe nas marcas; apagar leva o desafio e as marcas dele (só as dele), aqui e na nuvem', async () => {
  const nuvem = nuvemCom({
      desafios_desafio: [linhaDesafio(), linhaDesafio({ id: 'd2', titulo: 'Correr' })],
      desafios_dia: [marca(ANTEONTEM), marca(ONTEM, 'd2')],
    }),
    A = await aberto(nuvem);

  assert.equal(A.arquivarDesafio('d1').desafio.arquivado, true);
  assert.equal(A.arquivarDesafio('d1', false).desafio.arquivado, false);
  assert.equal(A.arquivarDesafio('nao').ok, false);
  assert.equal(A.apagarDesafio('nao').ok, false);
  assert.equal(A.apagarDesafio('d1').ok, true);
  assert.deepEqual(json(A.E.db.marcas.map((m) => m.desafioId)), ['d2']);

  await A.enviar();

  assert.equal(A.E.erroSync, '');
  assert.deepEqual(
    nuvem.tabelas.desafios_desafio.map((x) => x.id),
    ['d2']
  );
  assert.deepEqual(
    nuvem.tabelas.desafios_dia.map((m) => m.desafio_id),
    ['d2']
  );
  assert.equal(A.temPendente(), false);
});

test('dois aparelhos no mesmo desafio: as marcas dos dois ficam e cada coluna mudada fica (hábito de um, limite do outro)', async () => {
  const nuvem = nuvemCom(),
    A = await aberto(nuvem),
    B = await aberto(nuvem); // B fica parado com a cópia de agora

  A.marcarDia('d1', ANTEONTEM);
  A.marcarDia('d1', ONTEM);
  A.editarDesafio('d1', { limite: 5 });
  A.decidirDesafio('d1', 'habito');
  await A.enviar();

  B.marcarDia('d1', HOJE);
  B.editarDesafio('d1', { titulo: 'Zero açúcar', manutencao: 10 });
  await B.enviar();

  assert.equal(B.E.erroSync, '');
  assert.deepEqual(dias(nuvem), [ANTEONTEM, ONTEM, HOJE]);
  assert.equal(nuvem.tabelas.desafios_desafio.length, 1);

  const l = nuvem.tabelas.desafios_desafio[0];

  assert.deepEqual(
    [l.titulo, l.manutencao, l.limite, l.desfecho, l.desfecho_em],
    ['Zero açúcar', 10, 5, 'habito', HOJE]
  );
  // B ficou com a linha mesclada, sem nada pendente
  assert.deepEqual(json([B.E.db.desafios[0].limite, B.E.db.desafios[0].desfechoEm]), [
    5,
    HOJE,
  ]);
  assert.equal(B.temPendente(), false);

  // reaberto, tem as marcas dos dois
  const B2 = await aberto(nuvem);

  assert.deepEqual(json(B2.E.db.marcas.map((m) => m.data)), [ANTEONTEM, ONTEM, HOJE]);

  // os dois marcaram o mesmo dia: uma linha só
  const C = await aberto(nuvem);

  A.desmarcarDia('d1', HOJE);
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

  // no meio, outro aparelho muda o limite do mesmo desafio
  nuvem.tabelas.desafios_desafio[0].limite = 5;
  nuvem.semResposta = false;
  A.marcarDia('d1', ONTEM);
  await A.enviar();

  assert.equal(A.E.erroSync, '');
  assert.equal(A.temPendente(), false);
  assert.deepEqual(dias(nuvem), [ANTEONTEM, ONTEM]);
  assert.equal(nuvem.tabelas.desafios_desafio.length, 1);
  assert.equal(nuvem.tabelas.desafios_desafio[0].titulo, 'Sem doce');
  assert.equal(nuvem.tabelas.desafios_desafio[0].limite, 5, 'o do outro aparelho fica');
  assert.equal(A.guardado.get('desafios.vooLinhas.u1'), '{}');
});

test('metrô na marca: o envio da marca chega sem resposta; reenviar não duplica a linha', async () => {
  const nuvem = nuvemCom(),
    A = await aberto(nuvem);

  A.marcarDia('d1', ONTEM);
  nuvem.semResposta = true;
  await A.enviar();
  assert.ok(A.temPendente());

  nuvem.semResposta = false;
  await A.enviar();
  assert.equal(nuvem.tabelas.desafios_dia.filter((m) => m.data === ONTEM).length, 1);
  assert.equal(A.temPendente(), false);
});

test('formato antigo no aparelho (instantes do servidor, campos a mais ou a menos, título com espaços, base em outro formato): não vira pendente nem grava', async () => {
  const nuvem = nuvemCom({ desafios_dia: [marca(ANTEONTEM)] }),
    B = aparelho(nuvem);

  const antigo = {
    desafios: [
      {
        id: 'd1',
        titulo: ' Sem  açúcar ',
        tipo: 'fazer',
        dias: '30', // sem manutencao, limite e desfechoEm: vêm dos padrões
        inicio: ANTEONTEM,
        arquivado: false,
        criadaEm: '2026-12-05T10:00:00+00:00',
        editadaEm: '2026-12-05T10:00:00.000000+00:00',
        cor: 'vermelho', // campo que não existe mais
      },
    ],
    marcas: [
      { desafioId: 'd1', data: ANTEONTEM, marcadaEm: '2026-12-05T20:00:00+00:00' },
    ],
  };

  const baseAntiga = {
    desafios_desafio: {
      d1: {
        ...linhaDesafio(),
        titulo: 'Sem  açúcar',
        dias: '30',
        manutencao: undefined,
        limite: undefined,
        desfecho_em: undefined,
        user_id: undefined,
        editada_em: '2026-12-05T10:00:00.000000+00:00',
      },
    },
    desafios_dia: { 'd1|2026-12-05': marca(ANTEONTEM) },
  };

  B.guardado.set('desafios.db.u1', JSON.stringify(antigo));
  B.guardado.set('desafios.base.u1', JSON.stringify(baseAntiga));
  await B.carregar(U, () => {});

  assert.equal(B.temPendente(), false);
  assert.deepEqual(escritas(nuvem), []);
  assert.equal(B.E.db.desafios[0].titulo, 'Sem açúcar');
  assert.equal(B.E.db.desafios[0].manutencao, 30);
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

  // enquanto isso, outro aparelho muda o limite do d1 e renomeia o d2
  nuvem.offline = false;
  nuvem.tabelas.desafios_desafio[0].limite = 5;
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
  assert.equal(
    A2.E.base.desafios_desafio.d1.limite,
    3,
    'a base do pendente é a de antes'
  );
  assert.ok(A2.temPendente());

  delete nuvem.recusar;
  await A2.enviar();

  assert.equal(A2.E.erroSync, '');
  const d1 = nuvem.tabelas.desafios_desafio.find((x) => x.id === 'd1');

  assert.equal(d1.titulo, 'Título daqui');
  assert.equal(d1.limite, 5, 'o limite que o outro aparelho mudou não some');
  assert.equal(porId('d1').limite, 5);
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

  assert.deepEqual(json(A2.E.db), { desafios: [], marcas: [] });
  assert.equal(A2.temPendente(), false);
  assert.deepEqual(escritas(nuvem), []);
});

test('abrir com a leitura da nuvem lenta: o "Fiz" tocado e enviado durante a espera não é desfeito pela leitura velha (releitura)', async () => {
  const nuvem = nuvemCom(),
    A = await aberto(nuvem);

  let vezes = 0;

  nuvem.atrasarLeitura = async (tabela) => {
    if (tabela !== 'desafios_dia' || vezes++) return;
    A.marcarDia('d1', ONTEM);
    await A.enviar();
  };

  await A.carregar(U, () => {});

  assert.equal(A.E.erroSync, '');
  assert.deepEqual(
    json(A.E.db.marcas.map((m) => m.data)),
    [ONTEM],
    'a marca continua no db'
  );
  assert.deepEqual(
    json(Object.values(A.E.base.desafios_dia).map((m) => m.data)),
    [ONTEM],
    'e na base'
  );
  assert.deepEqual(dias(nuvem), [ONTEM], 'e na nuvem (nada foi apagado)');
  assert.equal(A.temPendente(), false);
});

test('editar: trocar fazer ↔ parar com marca desde o início é recusado (campo tipo); sem marca, troca', async () => {
  const nuvem = nuvemCom({ desafios_dia: [marca(ONTEM)] }),
    A = await aberto(nuvem);

  const antes = JSON.stringify(A.E.db),
    r = A.editarDesafio('d1', { tipo: 'parar' });

  assert.equal(r.ok, false);
  assert.equal(r.campo, 'tipo');
  assert.equal(JSON.stringify(A.E.db), antes);

  // marca antes do início não conta: troca
  const B = await aberto(nuvemCom({ desafios_dia: [marca('2026-11-20')] }));

  assert.equal(B.editarDesafio('d1', { tipo: 'parar' }).ok, true);
  assert.equal(B.E.db.desafios[0].tipo, 'parar');

  const C = await aberto(nuvemCom());

  assert.equal(C.editarDesafio('d1', { tipo: 'parar' }).ok, true);
  assert.equal(C.editarDesafio('d1', { tipo: 'fazer', titulo: 'X' }).ok, true);
});
