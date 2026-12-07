// Regras dos Desafios (sem navegador): js/regras.js publicado rodando em node:vm, com números fixos. Padrões 30/30/3, validação
// da entrada, limpeza do db (formato da nuvem = o do aparelho), o estado de cada desafio (estrita de fazer e de parar, a
// transição para a manutenção, o alvo proporcional do último bloco, a quebra no dia certo, a folga, a ofensiva, o hábito
// escolhido tarde, o encerrado e as fases), os desafios de hoje e a leitura para a página inicial com a nuvem falsa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'espree';
import { etiquetas } from '../../tests/leitores.mjs';
import { supabaseFalso } from '../../tests/nuvem-falsa.mjs';
import { A, json, regras } from './helpers/rodar.mjs';

const R = regras();

// Desafio de teste: fazer, 3 dias estritos + 14 de manutenção (blocos 04–10 e 11–17 de dezembro), limite 3, começando em 1/12
const desafio = (x = {}) => ({
  id: 'd1',
  titulo: 'Ler',
  tipo: 'fazer',
  dias: 3,
  manutencao: 14,
  limite: 3,
  inicio: '2026-12-01',
  desfecho: null,
  desfechoEm: null,
  arquivado: false,
  ...x,
});

const d = (n) => `2026-12-${String(n).padStart(2, '0')}`,
  dd = (...ns) => ns.map(d),
  de = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => d(a + i));

const estado = (x, marcas, hoje) => R.estadoDesafio(desafio(x), marcas, d(hoje));
const mapaDe = (e, de1, ate) => de(de1, ate).map((dia) => e.mapa[dia]);

test('padrões: 30 dias estritos, 30 de manutenção e limite 3; o alvo do bloco é proporcional, para cima', () => {
  assert.equal(R.DESAFIO_DIAS_PADRAO, 30);
  assert.equal(R.DESAFIO_MANUTENCAO_PADRAO, 30);
  assert.equal(R.DESAFIO_LIMITE_PADRAO, 3);
  assert.equal(R.desafioAlvoDoBloco(3, 7), 3);
  assert.equal(R.desafioAlvoDoBloco(3, 3), 2);
  assert.equal(R.desafioAlvoDoBloco(3, 1), 1);
  assert.equal(R.desafioAlvoDoBloco(7, 1), 1);
  assert.equal(R.desafioAlvoDoBloco(0, 4), 0);
});

test('dias: soma no calendário (virada de mês, ano bissexto), data inválida e distância', () => {
  assert.equal(R.desafioDiaMais('2026-12-31', 1), '2027-01-01');
  assert.equal(R.desafioDiaMais('2028-02-28', 1), '2028-02-29');
  assert.equal(R.desafioDiaMais('2026-03-01', -1), '2026-02-28');
  assert.equal(R.desafioFim('2026-12-07', 30), '2027-01-05');
  assert.equal(R.desafioFim('2026-12-07', 1), '2026-12-07');
  assert.equal(R.desafioDiasEntre('2026-12-07', '2027-01-05'), 29);
  assert.ok(R.desafioDataOk('2028-02-29'));

  for (const x of ['2026-02-30', '2026-13-01', '07/12/2026', '', null, 20261207])
    assert.ok(!R.desafioDataOk(x), String(x));
});

// ===== Validação =====
test('validação: sem nada além do título vale 30/30/3, fazer e início hoje', () => {
  const v = R.validarDesafio({ titulo: '  Ler   um  livro ' }, '2026-12-07');

  assert.deepEqual(json(v), {
    ok: true,
    valor: {
      titulo: 'Ler um livro',
      tipo: 'fazer',
      dias: 30,
      manutencao: 30,
      limite: 3,
      inicio: '2026-12-07',
    },
  });
});

test('validação: título (vazio, até 80 letras, emoji conta 1), tipo, dias 1..365, manutenção 0..365, limite 0..7 e início', () => {
  const ok = (e) => R.validarDesafio({ titulo: 'X', ...e }, '2026-12-07'),
    erro = (e) => {
      const v = ok(e);

      assert.equal(v.ok, false, JSON.stringify(e));
      assert.ok(v.erro);

      return v.campo;
    };

  assert.equal(R.validarDesafio(null, 'h').campo, 'titulo');
  assert.equal(R.validarDesafio({ titulo: '   ' }, 'h').campo, 'titulo');
  assert.ok(R.validarDesafio({ titulo: 'a'.repeat(80) }, '2026-12-07').ok);
  assert.equal(R.validarDesafio({ titulo: 'a'.repeat(81) }, 'h').campo, 'titulo');
  assert.ok(
    R.validarDesafio({ titulo: '😀'.repeat(80) }, '2026-12-07').ok,
    'emoji conta 1'
  );
  assert.equal(R.validarDesafio({ titulo: '😀'.repeat(81) }, 'h').campo, 'titulo');

  assert.equal(ok({ tipo: 'parar' }).valor.tipo, 'parar');
  assert.equal(erro({ tipo: 'evitar' }), 'tipo');

  for (const dias of [1, 365, '10', ' 10 ']) assert.ok(ok({ dias }).ok, String(dias));

  for (const dias of [0, 366, 1.5, 'abc', -1, true]) assert.equal(erro({ dias }), 'dias');
  assert.equal(ok({ dias: '10' }).valor.dias, 10);

  for (const manutencao of [0, 365, '0']) assert.ok(ok({ manutencao }).ok);
  assert.equal(ok({ manutencao: 0 }).valor.manutencao, 0, '0 não vira o padrão');

  for (const manutencao of [-1, 366, 2.5, 'x'])
    assert.equal(erro({ manutencao }), 'manutencao');

  for (const limite of [0, 7, '5']) assert.ok(ok({ limite }).ok);
  assert.equal(ok({ limite: 0 }).valor.limite, 0, '0 não vira o padrão');

  for (const limite of [-1, 8, 3.5, 'x']) assert.equal(erro({ limite }), 'limite');

  assert.equal(ok({ inicio: '2026-12-01' }).valor.inicio, '2026-12-01');
  assert.equal(erro({ inicio: '2026-02-30' }), 'inicio');
  assert.equal(erro({ inicio: '01/12/2026' }), 'inicio');
});

// ===== Limpeza do db =====
test('limpeza: o formato da nuvem e o do aparelho dão o mesmo db, rodar de novo não muda, e o desfecho_em só vale com desfecho', () => {
  const aparelho = {
    desafios: [
      {
        id: 'a',
        titulo: ' Ler  ',
        tipo: 'fazer',
        dias: 10,
        manutencao: 20,
        limite: 2,
        inicio: '2026-12-01',
        desfecho: 'habito',
        desfechoEm: '2026-12-31',
        arquivado: true,
        criadaEm: '2026-12-01T10:00:00.000Z',
        editadaEm: '2026-12-02T10:00:00.000Z',
      },
      {
        id: 'b',
        titulo: 'Doce',
        tipo: 'parar',
        dias: 30,
        manutencao: 0,
        limite: 0,
        inicio: '2026-12-03',
        desfecho: null,
        desfechoEm: null,
        arquivado: false,
        criadaEm: '2026-12-03T10:00:00.000Z',
        editadaEm: '2026-12-03T10:00:00.000Z',
      },
    ],
    marcas: [
      { desafioId: 'a', data: '2026-12-01', marcadaEm: '2026-12-01T20:00:00.000Z' },
    ],
  };

  const nuvem = {
    desafios_desafio: [
      {
        user_id: 'u1',
        id: 'a',
        titulo: 'Ler',
        tipo: 'fazer',
        dias: 10,
        manutencao: 20,
        limite: 2,
        inicio: '2026-12-01',
        desfecho: 'habito',
        desfecho_em: '2026-12-31',
        arquivado: true,
        criada_em: '2026-12-01T10:00:00+00:00',
        editada_em: '2026-12-02T10:00:00.000000+00:00',
      },
      {
        id: 'b',
        titulo: 'Doce',
        tipo: 'parar',
        dias: 30,
        manutencao: 0,
        limite: 0,
        inicio: '2026-12-03',
        desfecho: null,
        desfecho_em: '2026-12-09', // sem desfecho, a data não vale
        arquivado: false,
        criada_em: '2026-12-03T10:00:00+00:00',
        editada_em: '2026-12-03T10:00:00+00:00',
      },
    ],
    desafios_dia: [
      {
        desafio_id: 'a',
        data: '2026-12-01',
        marcada_em: '2026-12-01T20:00:00+00:00',
      },
    ],
  };

  const limpo = R.limparDadosDesafios(aparelho);

  assert.equal(limpo.desafios[0].titulo, 'Ler');
  assert.equal(limpo.desafios[0].desfechoEm, '2026-12-31');
  assert.equal(limpo.desafios[1].desfechoEm, null);
  assert.equal(limpo.desafios[1].manutencao, 0);
  assert.equal(limpo.desafios[1].limite, 0);
  assert.deepEqual(json(R.desafiosDeLinhas(nuvem)), json(limpo));
  assert.deepEqual(json(R.limparDadosDesafios(limpo)), json(limpo));
});

test('limpeza: inválidos viram o padrão, repetidos saem (fica a edição mais recente e a 1ª marca) e marca de desafio ausente fica', () => {
  const limpo = R.limparDadosDesafios({
    desafios: [
      {
        id: 'x',
        titulo: 'Velho',
        criadaEm: '2026-12-01T10:00:00Z',
        editadaEm: '2026-12-01T10:00:00Z',
      },
      {
        id: 'x',
        titulo: 'Novo',
        criadaEm: '2026-12-01T10:00:00Z',
        editadaEm: '2026-12-05T10:00:00Z',
      },
      {
        id: 'y',
        titulo: '',
        tipo: 'evitar',
        dias: 0,
        manutencao: -5,
        limite: 9,
        inicio: '2026-02-30',
        desfecho: 'aguentei',
        desfechoEm: '2026-12-05',
        criadaEm: '2026-12-04T10:00:00Z',
      },
      { id: 'com espaço', titulo: 'Fora' },
      null,
    ],
    marcas: [
      { desafioId: 'x', data: '2026-12-02', marcadaEm: '2026-12-02T20:00:00Z' },
      { desafioId: 'x', data: '2026-12-02', marcadaEm: '2026-12-02T08:00:00Z' },
      { desafioId: 'sumiu', data: '2026-12-02', marcadaEm: '2026-12-02T20:00:00Z' },
      { desafioId: 'x', data: '2026-02-30' },
      { desafioId: '', data: '2026-12-02' },
    ],
  });

  assert.deepEqual(json(limpo.desafios.map((x) => [x.id, x.titulo])), [
    ['x', 'Novo'],
    ['y', 'Sem título'],
  ]);

  const y = limpo.desafios[1];

  assert.deepEqual(
    json([y.tipo, y.dias, y.manutencao, y.limite, y.desfecho, y.desfechoEm, y.inicio]),
    ['fazer', 30, 30, 3, null, null, '2026-12-04']
  );
  assert.deepEqual(json(limpo.marcas.map((m) => [m.desafioId, m.data, m.marcadaEm])), [
    ['sumiu', '2026-12-02', '2026-12-02T20:00:00.000Z'],
    ['x', '2026-12-02', '2026-12-02T08:00:00.000Z'],
  ]);
});

// ===== Estado: fase estrita =====
test('estrita de fazer: dias marcados contam, hoje sem marca é pendente, a ofensiva sobe ao marcar', () => {
  const x = { dias: 5, manutencao: 0, inicio: d(5) };
  const e = estado(x, dd(5, 6), 7);

  assert.equal(e.estado, 'andamento');
  assert.equal(e.fase, 'estrita');
  assert.equal(e.ofensiva, 2);
  assert.equal(e.diaN, 3);
  assert.equal(e.total, 5);
  assert.equal(e.fim, d(9));
  assert.equal(e.marcadoHoje, false);
  assert.equal(e.quebrouEm, null);
  assert.equal(e.semana, null);
  assert.deepEqual(mapaDe(e, 5, 9), ['feito', 'feito', 'pendente', 'futuro', 'futuro']);

  const f = estado(x, dd(5, 6, 7), 7);

  assert.equal(f.marcadoHoje, true);
  assert.equal(f.ofensiva, 3);
  assert.equal(f.mapa[d(7)], 'feito');
});

test('estrita de fazer: dia passado sem marca quebra naquele dia, o resto fica "depois" e a ofensiva zera', () => {
  const e = estado({ dias: 5, manutencao: 0, inicio: d(5) }, dd(5, 7), 8);

  assert.equal(e.estado, 'quebrado');
  assert.equal(e.quebrouEm, d(6));
  assert.equal(e.ofensiva, 0);
  assert.deepEqual(mapaDe(e, 5, 9), ['feito', 'falhou', 'depois', 'depois', 'futuro']);
});

test('estrita de parar: dia sem marca é bom (hoje pendente); qualquer "cedi" quebra, hoje inclusive', () => {
  const x = { tipo: 'parar', dias: 5, manutencao: 0, inicio: d(5) },
    e = estado(x, [], 7);

  assert.equal(e.estado, 'andamento');
  assert.equal(e.ofensiva, 2);
  assert.deepEqual(mapaDe(e, 5, 8), ['feito', 'feito', 'pendente', 'futuro']);

  const hoje = estado(x, dd(7), 7);

  assert.equal(hoje.estado, 'quebrado');
  assert.equal(hoje.quebrouEm, d(7));
  assert.equal(hoje.ofensiva, 0);
  assert.equal(hoje.marcadoHoje, true);
  assert.equal(hoje.mapa[d(7)], 'falhou');

  const antes = estado(x, dd(6), 8);

  assert.equal(antes.quebrouEm, d(6));
  assert.deepEqual(mapaDe(antes, 5, 8), ['feito', 'falhou', 'depois', 'depois']);

  // a 1ª quebra é a que vale
  assert.equal(estado(x, dd(6, 7), 8).quebrouEm, d(6));
});

test('ainda não começou: dia 0, tudo futuro, em andamento, e a marca de hoje de antes do início não conta', () => {
  const e = estado({ inicio: d(20) }, dd(7), 7);

  assert.equal(e.comecou, false);
  assert.equal(e.diaN, 0);
  assert.equal(e.estado, 'andamento');
  assert.equal(e.fase, 'estrita');
  assert.equal(e.marcadoHoje, false);
  assert.equal(e.mapa[d(20)], 'futuro');
});

test('marcas que não valem: antes do início, de outro desafio, texto inválido e dia futuro', () => {
  const marcas = [
    d(4), // de uma tentativa anterior
    { desafioId: 'outro', data: d(5) },
    { desafioId: 'd1', data: d(6) },
    'xx',
    null,
    d(9), // futuro
  ];

  const e = estado({ dias: 5, manutencao: 0, inicio: d(5) }, marcas, 7);

  assert.deepEqual(mapaDe(e, 5, 9), ['falhou', 'depois', 'depois', 'futuro', 'futuro']);
  assert.equal(e.quebrouEm, d(5));
});

test('recomeçar (início = hoje): as marcas antigas ficam no db mas não contam', () => {
  const e = estado({ dias: 5, manutencao: 0, inicio: d(7) }, dd(5, 6), 7);

  assert.equal(e.estado, 'andamento');
  assert.equal(e.ofensiva, 0);
  assert.deepEqual(mapaDe(e, 7, 8), ['pendente', 'futuro']);
});

// ===== Estado: manutenção =====
test('transição: a estrita termina em dias; no dia seguinte começa a manutenção, com o bloco de 7 dias', () => {
  const marcas = dd(1, 2, 3),
    ultimo = estado({}, marcas, 3),
    primeiro = estado({}, marcas, 4);

  assert.equal(ultimo.fase, 'estrita');
  assert.equal(ultimo.semana, null);
  assert.equal(ultimo.fimEstrita, d(3));
  assert.equal(ultimo.fim, d(17));
  assert.equal(ultimo.total, 17);
  assert.equal(ultimo.mapa[d(3)], 'feito');
  assert.equal(primeiro.fase, 'manutencao');
  assert.equal(primeiro.diaN, 4);
  assert.deepEqual(json(primeiro.semana), {
    inicio: d(4),
    fim: d(10),
    marcas: 0,
    alvo: 3,
  });
  assert.equal(primeiro.mapa[d(4)], 'pendente');
  assert.equal(primeiro.ofensiva, 3);
});

test('manutenção de fazer: dia sem marca com o mínimo ainda possível é folga, e conta na ofensiva', () => {
  const e = estado({}, dd(1, 2, 3, 4), 8);

  // 5, 6 e 7 sem marca: ainda dá para chegar a 3 (4 + os dias que sobram); 8 (hoje) pendente
  assert.deepEqual(mapaDe(e, 4, 9), [
    'feito',
    'folga',
    'folga',
    'folga',
    'pendente',
    'futuro',
  ]);
  assert.equal(e.estado, 'andamento');
  assert.equal(e.quebrouEm, null);
  assert.deepEqual(json(e.semana), { inicio: d(4), fim: d(10), marcas: 1, alvo: 3 });
  assert.equal(e.ofensiva, 3 + 1 + 3);
});

test('manutenção de fazer: quebra no dia em que o mínimo do bloco ficou impossível', () => {
  // 1 marca no bloco; os dias 5 a 8 sem marca ainda dão; o dia 9 sem marca, não (1 + 1 que sobra < 3)
  const e = estado({}, dd(1, 2, 3, 4), 10);

  assert.equal(e.quebrouEm, d(9));
  assert.equal(e.estado, 'quebrado');
  assert.equal(e.ofensiva, 0);
  assert.deepEqual(mapaDe(e, 8, 11), ['folga', 'falhou', 'depois', 'futuro']);
  assert.equal(e.mapa[d(8)], 'folga');
});

test('manutenção de fazer: hoje sem marca com o mínimo já batido é folga (e conta na ofensiva); sem batê-lo, pendente', () => {
  const batido = estado({}, dd(1, 2, 3, 4, 5, 6), 7);

  assert.equal(batido.mapa[d(7)], 'folga');
  assert.equal(batido.marcadoHoje, false);
  assert.equal(batido.ofensiva, 3 + 3 + 1);
  assert.deepEqual(json(batido.semana), { inicio: d(4), fim: d(10), marcas: 3, alvo: 3 });

  const falta = estado({}, dd(1, 2, 3, 4, 5), 7);

  assert.equal(falta.mapa[d(7)], 'pendente');
  assert.equal(falta.ofensiva, 3 + 2 + 1, 'o dia 6 sem marca é folga');
});

test('manutenção de fazer: o 2º bloco recomeça a conta; marcar até o fim do bloco sem quebrar', () => {
  const marcas = dd(1, 2, 3, 4, 5, 6, 11, 12, 13);
  const e = estado({}, marcas, 17);

  assert.equal(e.estado, 'andamento'); // hoje é o último dia
  assert.equal(e.quebrouEm, null);
  assert.deepEqual(json(e.semana), { inicio: d(11), fim: d(17), marcas: 3, alvo: 3 });
  assert.equal(e.mapa[d(17)], 'folga');
  assert.equal(e.ofensiva, 17);

  const sem = estado({}, dd(1, 2, 3, 4, 5, 6), 16);

  assert.equal(
    sem.quebrouEm,
    d(15),
    '11 a 14 sem marca ainda dá; no dia 15 não (0 + 2 < 3)'
  );
});

test('bloco final mais curto: o alvo é proporcional (ceil(3 × 3 / 7) = 2) e a quebra vem no dia certo', () => {
  const x = { manutencao: 10 }; // blocos 04–10 e 11–13
  const base = dd(1, 2, 3, 4, 5, 6);

  const ok = estado(x, [...base, d(11)], 13);

  assert.deepEqual(json(ok.semana), { inicio: d(11), fim: d(13), marcas: 1, alvo: 2 });
  assert.deepEqual(mapaDe(ok, 11, 13), ['feito', 'folga', 'pendente']);

  const quebra = estado(x, [...base, d(11)], 14);

  assert.equal(quebra.quebrouEm, d(13));
  assert.equal(quebra.mapa[d(13)], 'falhou');

  const batido = estado(x, [...base, d(11), d(13)], 14);

  assert.equal(batido.quebrouEm, null);
  assert.equal(batido.estado, 'concluido');
});

test('limite 0: fazer nunca quebra na manutenção; parar quebra com qualquer marca', () => {
  const fazer = estado({ limite: 0 }, dd(1, 2, 3), 17);

  assert.equal(fazer.estado, 'andamento');
  assert.equal(fazer.quebrouEm, null);
  assert.ok(mapaDe(fazer, 4, 17).every((x) => x === 'folga' || x === 'pendente'));

  const parar = estado({ tipo: 'parar', limite: 0 }, dd(5), 7);

  assert.equal(parar.quebrouEm, d(5));
});

test('manutenção de parar: até o limite por bloco é folga; a marca que passa do máximo quebra; sem marca é dia bom', () => {
  const x = { tipo: 'parar' };
  const ok = estado(x, dd(4, 5, 6), 8);

  assert.deepEqual(mapaDe(ok, 4, 8), ['folga', 'folga', 'folga', 'feito', 'pendente']);
  assert.equal(ok.quebrouEm, null);
  assert.deepEqual(json(ok.semana), { inicio: d(4), fim: d(10), marcas: 3, alvo: 3 });
  assert.equal(ok.ofensiva, 3 + 4);

  const quebra = estado(x, dd(4, 5, 6, 7), 8);

  assert.equal(quebra.quebrouEm, d(7));
  assert.equal(quebra.estado, 'quebrado');
  assert.deepEqual(mapaDe(quebra, 6, 8), ['folga', 'falhou', 'depois']);

  // hoje, ainda no limite
  assert.equal(estado(x, dd(4, 5, 6), 6).mapa[d(6)], 'folga');
  assert.equal(estado(x, dd(4, 5, 6, 7), 7).quebrouEm, d(7));

  // a conta zera no bloco seguinte, e o último bloco curto tem alvo 2
  const curto = { tipo: 'parar', manutencao: 10 };

  assert.equal(estado(curto, dd(4, 5, 6, 11, 12), 13).quebrouEm, null);
  assert.equal(estado(curto, dd(11, 12, 13), 13).quebrouEm, d(13));
});

// ===== Fim, hábito e encerrado =====
const tudoBom = dd(1, 2, 3, 4, 5, 6, 11, 12, 13);

test('concluído: passou do fim sem quebrar e sem desfecho; no último dia ainda é andamento', () => {
  const ultimo = estado({}, tudoBom, 17),
    depois = estado({}, tudoBom, 18);

  assert.equal(ultimo.estado, 'andamento');
  assert.equal(ultimo.fase, 'manutencao');
  assert.equal(depois.estado, 'concluido');
  assert.equal(depois.fase, 'fim');
  assert.equal(depois.ofensiva, 17);
  assert.equal(depois.semana, null);
  assert.equal(depois.mapa[d(18)], undefined);
});

test('manutenção 0: a estrita é tudo (concluído no dia seguinte ao último)', () => {
  const e = estado({ manutencao: 0 }, dd(1, 2, 3), 4);

  assert.equal(e.fim, d(3));
  assert.equal(e.estado, 'concluido');
  assert.equal(e.fase, 'fim');
});

test('encerrado: fica encerrado (some da página inicial); se quebrou antes, continua quebrado', () => {
  const e = estado({ desfecho: 'encerrado', desfechoEm: d(18) }, tudoBom, 19);

  assert.equal(e.estado, 'encerrado');
  assert.equal(e.fase, 'fim');

  const q = estado({ desfecho: 'encerrado', desfechoEm: d(18) }, dd(1, 2), 19);

  assert.equal(q.estado, 'quebrado');
});

test('hábito fixo: os blocos de 7 dias começam no dia da escolha, e os dias entre o fim e a escolha ficam fora do mapa', () => {
  const x = { desfecho: 'habito', desfechoEm: d(20) },
    e = estado(x, [...tudoBom, d(20), d(21)], 22);

  assert.equal(e.estado, 'habito');
  assert.equal(e.fase, 'habito');
  assert.equal(e.mapa[d(18)], undefined);
  assert.equal(e.mapa[d(19)], undefined);
  assert.deepEqual(
    mapaDe(e, 20, 22),
    ['feito', 'folga', 'pendente'].map((s, i) => (i === 1 ? 'feito' : s))
  );
  assert.deepEqual(json(e.semana), { inicio: d(20), fim: d(26), marcas: 2, alvo: 3 });
  assert.equal(e.quebrouEm, null);
  assert.equal(e.ofensiva, 17 + 2);
});

test('hábito escolhido tarde não quebra pelos dias sem marca antes da escolha; sem desfechoEm (ou antes do fim) conta do dia seguinte ao fim', () => {
  const tarde = estado({ desfecho: 'habito', desfechoEm: d(30) }, tudoBom, 30);

  assert.equal(tarde.quebrouEm, null);
  assert.equal(tarde.estado, 'habito');
  assert.deepEqual(json(tarde.semana), {
    inicio: d(30),
    fim: '2027-01-05',
    marcas: 0,
    alvo: 3,
  });

  for (const desfechoEm of [null, d(10)]) {
    const e = estado({ desfecho: 'habito', desfechoEm }, tudoBom, 18);

    assert.equal(e.mapa[d(18)], 'pendente');
    assert.deepEqual(json(e.semana), { inicio: d(18), fim: d(24), marcas: 0, alvo: 3 });
  }
});

test('hábito fixo: quebra pela regra da manutenção (fazer: mínimo impossível; parar: passou do máximo) e depois não conta', () => {
  const x = { desfecho: 'habito', desfechoEm: d(20) },
    e = estado(x, [...tudoBom, d(20)], 27);

  // 20 marcado; 21 a 24 folga (ainda dá); 25: 1 + 1 que sobra < 3
  assert.equal(e.quebrouEm, d(25));
  assert.equal(e.estado, 'quebrado');
  assert.deepEqual(mapaDe(e, 24, 27), ['folga', 'falhou', 'depois', 'depois']);

  const p = estado({ ...x, tipo: 'parar' }, dd(20, 21, 22, 23), 24);

  assert.equal(p.quebrouEm, d(23));
  assert.equal(p.mapa[d(24)], 'depois');
});

test('hábito fixo sem fim: segue em blocos novos a cada 7 dias', () => {
  const x = { desfecho: 'habito', desfechoEm: d(20) },
    e = estado(x, [...dd(1, 2, 3, 4, 5, 6, 11, 12, 13, 20, 21, 22)], 28);

  assert.equal(e.estado, 'habito');
  assert.deepEqual(json(e.semana), {
    inicio: d(27),
    fim: '2027-01-02',
    marcas: 0,
    alvo: 3,
  });
  assert.equal(e.mapa[d(26)], 'folga');
});

// ===== Para a página inicial =====
test('desafios de hoje: começados, não arquivados, sem os encerrados; quebrados, concluídos e hábitos ficam; ordem de criação', () => {
  const dbx = R.limparDadosDesafios({
    desafios: [
      desafio({ id: 'a', inicio: d(7), criadaEm: '2026-12-01T01:00:00Z' }),
      desafio({ id: 'b', inicio: d(7), tipo: 'parar', criadaEm: '2026-12-01T02:00:00Z' }),
      desafio({ id: 'quebrou', inicio: d(1), criadaEm: '2026-12-01T03:00:00Z' }),
      desafio({ id: 'depois', inicio: d(20), criadaEm: '2026-12-01T04:00:00Z' }),
      desafio({
        id: 'guardado',
        inicio: d(7),
        arquivado: true,
        criadaEm: '2026-12-01T05:00:00Z',
      }),
      desafio({
        id: 'enc',
        inicio: d(7),
        desfecho: 'encerrado',
        desfechoEm: d(7),
        criadaEm: '2026-12-01T06:00:00Z',
      }),
      desafio({
        id: 'habito',
        inicio: d(1),
        desfecho: 'habito',
        desfechoEm: d(18),
        criadaEm: '2026-12-01T07:00:00Z',
      }),
    ],
    marcas: [
      { desafioId: 'a', data: d(7) },
      { desafioId: 'quebrou', data: d(1) },
      ...tudoBom.map((data) => ({ desafioId: 'habito', data })),
    ],
  });

  const hoje = R.desafiosDeHoje(dbx, d(7));

  assert.deepEqual(
    json(hoje.map((x) => [x.id, x.tipo, x.estado.estado, x.estado.marcadoHoje])),
    [
      ['a', 'fazer', 'andamento', true],
      ['b', 'parar', 'andamento', false],
      ['quebrou', 'fazer', 'quebrado', false],
      ['habito', 'fazer', 'andamento', false],
    ]
  );

  assert.equal(
    R.desafiosDeHoje(dbx, d(18)).find((x) => x.id === 'habito').estado.estado,
    'habito'
  );
  assert.deepEqual(json(R.desafiosDeHoje(null, d(7))), []);
});

test('leitura para a página inicial: as duas tabelas inteiras (passando de 1000 linhas), limpas, com as colunas novas', async () => {
  const marcas = Array.from({ length: 1205 }, (_, i) => ({
    user_id: 'u1',
    desafio_id: 'd1',
    data: R.desafioDiaMais('2023-01-01', i),
    marcada_em: '2026-12-01T10:00:00+00:00',
  }));

  const nuvem = {
    tabelas: {
      desafios_desafio: [
        {
          user_id: 'u1',
          id: 'd1',
          titulo: 'Ler',
          tipo: 'fazer',
          dias: 30,
          manutencao: 20,
          limite: 4,
          inicio: d(7),
          desfecho: 'habito',
          desfecho_em: d(8),
          arquivado: false,
          criada_em: '2026-12-07T10:00:00+00:00',
          editada_em: '2026-12-07T10:00:00+00:00',
        },
      ],
      desafios_dia: marcas,
    },
  };

  const lido = await R.lerDesafiosParaHub(supabaseFalso(nuvem));

  assert.equal(lido.desafios.length, 1);
  assert.equal(lido.marcas.length, 1205);
  assert.deepEqual(
    [
      lido.desafios[0].manutencao,
      lido.desafios[0].limite,
      lido.desafios[0].desfecho,
      lido.desafios[0].desfechoEm,
    ],
    [20, 4, 'habito', d(8)]
  );
  assert.ok(
    nuvem.pedidos.every(([tipo]) => tipo === 'select'),
    'só lê'
  );

  nuvem.offline = true;
  await assert.rejects(R.lerDesafiosParaHub(supabaseFalso(nuvem)));
});

test('regras.js pode entrar na página inicial: nenhum nome de topo colide com os scripts dela', () => {
  const topo = (arquivo) => {
    const nomes = new Set();

    for (const n of parse(readFileSync(A(arquivo), 'utf8'), { ecmaVersion: 'latest' })
      .body)
      if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration')
        nomes.add(n.id.name);
      else if (n.type === 'VariableDeclaration')
        for (const dec of n.declarations)
          if (dec.id.type === 'Identifier') nomes.add(dec.id.name);

    return nomes;
  };

  const daPagina = etiquetas(readFileSync(A('index.html'), 'utf8'))
    .filter((e) => e.tag === 'script')
    .map((e) => e.attrs.src)
    .filter((s) => s && s !== 'supabase.js' && s !== 'desafios/js/regras.js');

  assert.ok(daPagina.includes('habitos.js') && daPagina.includes('al/gasto.js'));
  const nossos = topo('desafios/js/regras.js');

  assert.ok(nossos.has('estadoDesafio') && nossos.has('lerDesafiosParaHub'));

  for (const arquivo of daPagina)
    for (const nome of topo(arquivo))
      assert.ok(
        !nossos.has(nome),
        `${nome} existe em ${arquivo} e em desafios/js/regras.js`
      );

  for (const nome of nossos)
    assert.match(nome, /^(desafio|Desafio|DESAFIO|estado|validar|limpar|ler)/, nome);
});

test('hábito fixo: no dia entre o fim e a escolha, concluído na fase "fim" (não "habito" sem semana)', () => {
  const x = { desfecho: 'habito', desfechoEm: d(20) };

  for (const hoje of [18, 19]) {
    const e = estado(x, tudoBom, hoje);

    assert.equal(e.estado, 'concluido', `dia ${hoje}`);
    assert.equal(e.fase, 'fim');
  }

  const e = estado(x, tudoBom, 20);

  assert.equal(e.estado, 'habito');
  assert.equal(e.fase, 'habito');
  assert.ok(e.semana);
});

test('desafios de hoje: encerrado sai mesmo se quebrou antes', () => {
  const dbx = R.limparDadosDesafios({
    desafios: [
      desafio({ id: 'enc', inicio: d(1), desfecho: 'encerrado', desfechoEm: d(18) }),
      desafio({ id: 'q', inicio: d(1) }),
    ],
    marcas: [],
  });

  assert.deepEqual(
    json(R.desafiosDeHoje(dbx, d(19)).map((x) => [x.id, x.estado.estado])),
    [['q', 'quebrado']]
  );
});
