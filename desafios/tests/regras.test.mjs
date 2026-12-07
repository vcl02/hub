// Regras dos Desafios (sem navegador): js/regras.js publicado rodando em node:vm. Sequência sem intervalo (um dia passado sem
// marca quebra), hoje pendente, concluído, marcas fora do desafio, recomeçar, temporada, validação da entrada, limpeza do db
// (formato da nuvem e do aparelho dão o mesmo) e a leitura para a página inicial com a nuvem falsa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'espree';
import { etiquetas } from '../../tests/leitores.mjs';
import { supabaseFalso } from '../../tests/nuvem-falsa.mjs';
import { A, json, regras } from './helpers/rodar.mjs';

const R = regras();

const HOJE = '2026-12-07';

const desafio = (x = {}) => ({
  id: 'd1',
  titulo: 'Sem açúcar',
  tipo: 'evitar',
  dias: 5,
  inicio: '2026-12-05',
  temporadaId: null,
  arquivado: false,
  ...x,
});

test('padrões: desafio de 30 dias e temporada de 60', () => {
  assert.equal(R.DESAFIO_DIAS_PADRAO, 30);
  assert.equal(R.TEMPORADA_DIAS_PADRAO, 60);
});

test('dias: soma no calendário (virada de mês, ano bissexto), data inválida e distância', () => {
  assert.equal(R.desafioDiaMais('2026-12-31', 1), '2027-01-01');
  assert.equal(R.desafioDiaMais('2028-02-28', 1), '2028-02-29');
  assert.equal(R.desafioDiaMais('2026-03-01', -1), '2026-02-28');
  assert.equal(R.desafioFim('2026-12-07', 30), '2027-01-05');
  assert.equal(R.desafioFim('2026-12-07', 1), '2026-12-07');
  assert.equal(R.desafioDiasEntre('2026-12-07', '2027-01-05'), 29);
  assert.ok(R.desafioDataOk('2028-02-29'));

  for (const d of ['2026-02-30', '2026-13-01', '07/12/2026', '', null, 20261207])
    assert.ok(!R.desafioDataOk(d), String(d));
});

test('em andamento: dias seguidos marcados contam, hoje sem marca fica pendente (ainda dá tempo)', () => {
  const e = R.estadoDesafio(desafio(), ['2026-12-05', '2026-12-06'], HOJE);

  assert.equal(e.estado, 'andamento');
  assert.equal(e.ofensiva, 2);
  assert.equal(e.diaN, 3);
  assert.equal(e.dias, 5);
  assert.equal(e.fim, '2026-12-09');
  assert.equal(e.feitoHoje, false);
  assert.equal(e.faltam, 3);
  assert.equal(e.quebrouEm, null);
  assert.deepEqual(json(e.mapa), {
    '2026-12-05': 'feito',
    '2026-12-06': 'feito',
    '2026-12-07': 'pendente',
    '2026-12-08': 'futuro',
    '2026-12-09': 'futuro',
  });

  const marcado = R.estadoDesafio(desafio(), ['2026-12-05', '2026-12-06', HOJE], HOJE);

  assert.equal(marcado.ofensiva, 3);
  assert.equal(marcado.feitoHoje, true);
  assert.equal(marcado.faltam, 2);
  assert.equal(marcado.mapa[HOJE], 'feito');
});

test('sem intervalo: um dia passado sem marca quebra (ofensiva 0), e o que vem depois não conta mais', () => {
  const e = R.estadoDesafio(desafio(), ['2026-12-05', HOJE], HOJE);

  assert.equal(e.estado, 'quebrado');
  assert.equal(e.ofensiva, 0);
  assert.equal(e.chegou, 1);
  assert.equal(e.quebrouEm, '2026-12-06');
  assert.equal(e.faltam, 0);
  assert.equal(e.feitoHoje, false); // a marca de hoje, depois da quebra, não conta
  assert.deepEqual(json(e.mapa), {
    '2026-12-05': 'feito',
    '2026-12-06': 'falhou',
    '2026-12-07': 'depois',
    '2026-12-08': 'futuro',
    '2026-12-09': 'futuro',
  });

  // o primeiro dia já passou sem marca
  const logo = R.estadoDesafio(desafio(), [], HOJE);

  assert.equal(logo.estado, 'quebrado');
  assert.equal(logo.quebrouEm, '2026-12-05');
  assert.equal(logo.chegou, 0);
});

test('concluído: todos os dias marcados (no último dia, ao marcar; e depois do fim)', () => {
  const d = desafio({ dias: 3 }); // 05 a 07
  const todos = ['2026-12-05', '2026-12-06', '2026-12-07'];

  assert.equal(R.estadoDesafio(d, todos.slice(0, 2), HOJE).estado, 'andamento');
  const e = R.estadoDesafio(d, todos, HOJE);

  assert.equal(e.estado, 'concluido');
  assert.equal(e.ofensiva, 3);
  assert.equal(e.diaN, 3);
  assert.equal(e.faltam, 0);

  const depois = R.estadoDesafio(d, todos, '2027-01-10');

  assert.equal(depois.estado, 'concluido');
  assert.equal(depois.diaN, 3); // no máximo a duração

  // terminou com um dia sem marca: quebrado, mesmo vendo bem depois
  assert.equal(R.estadoDesafio(d, todos.slice(0, 2), '2027-01-10').estado, 'quebrado');
});

test('marcas que não valem: dia futuro, antes do início, depois do fim, de outro desafio e texto inválido', () => {
  const e = R.estadoDesafio(
    desafio(),
    [
      '2026-12-04', // antes do início (tentativa anterior)
      '2026-12-05',
      '2026-12-06',
      '2026-12-08', // futuro: lançado antes do dia não vale
      '2026-12-20', // depois do fim
      'ontem',
      null,
      { desafioId: 'outro', data: HOJE }, // de outro desafio
    ],
    HOJE
  );

  assert.equal(e.ofensiva, 2);
  assert.equal(e.mapa[HOJE], 'pendente');
  assert.equal(e.mapa['2026-12-08'], 'futuro');
  assert.equal(R.desafioSituacaoNoDia(e, '2026-12-04'), 'antes');
  assert.equal(R.desafioSituacaoNoDia(e, '2026-12-20'), 'fora');

  // marcas no formato do db (as do próprio desafio contam)
  const doDb = R.estadoDesafio(
    desafio(),
    [
      { desafioId: 'd1', data: '2026-12-05' },
      { desafioId: 'd1', data: '2026-12-06' },
      { desafioId: 'd1', data: HOJE },
    ],
    HOJE
  );

  assert.equal(doDb.ofensiva, 3);
});

test('recomeçar (início = hoje): as marcas antigas ficam e não contam; o desafio volta a andamento', () => {
  const marcas = ['2026-12-01', '2026-12-02', '2026-12-04'];

  assert.equal(
    R.estadoDesafio(desafio({ inicio: '2026-12-01' }), marcas, HOJE).estado,
    'quebrado'
  );
  const e = R.estadoDesafio(desafio({ inicio: HOJE }), marcas, HOJE);

  assert.equal(e.estado, 'andamento');
  assert.equal(e.ofensiva, 0);
  assert.equal(e.diaN, 1);
  assert.equal(e.mapa[HOJE], 'pendente');
});

test('ainda não começou: dia 0, tudo futuro, em andamento', () => {
  const e = R.estadoDesafio(desafio({ inicio: '2026-12-10' }), [], HOJE);

  assert.equal(e.comecou, false);
  assert.equal(e.diaN, 0);
  assert.equal(e.estado, 'andamento');
  assert.equal(e.faltam, 5);
  assert.ok(Object.values(e.mapa).every((s) => s === 'futuro'));
});

test('temporada: dia N, fim, encerrada e quantos desafios dela em cada estado (arquivados e de outra temporada fora)', () => {
  const t = { id: 't1', titulo: 'Verão', dias: 60, inicio: '2026-12-01' };

  const desafios = [
    desafio({ id: 'a', temporadaId: 't1', dias: 3, inicio: '2026-12-05' }), // concluído hoje
    desafio({ id: 'b', temporadaId: 't1', inicio: '2026-12-05' }), // quebrado (06 sem marca)
    desafio({ id: 'c', temporadaId: 't1', inicio: HOJE }), // andamento
    desafio({ id: 'd', temporadaId: 't1', arquivado: true }), // arquivado: fora
    desafio({ id: 'e', temporadaId: 't2' }), // outra temporada
    desafio({ id: 'f' }), // sem temporada
  ];

  const marcas = [
    ...['2026-12-05', '2026-12-06', HOJE].map((data) => ({ desafioId: 'a', data })),
    { desafioId: 'b', data: '2026-12-05' },
  ];

  const e = R.estadoTemporada(t, desafios, marcas, HOJE);

  assert.equal(e.diaN, 7);
  assert.equal(e.dias, 60);
  assert.equal(e.fim, '2027-01-29');
  assert.equal(e.encerrada, false);
  assert.equal(e.faltam, 54);
  assert.deepEqual(
    e.desafios.map((x) => [x.id, x.estado]),
    [
      ['a', 'concluido'],
      ['b', 'quebrado'],
      ['c', 'andamento'],
    ]
  );
  assert.deepEqual([e.concluidos, e.quebrados, e.andamento], [1, 1, 1]);

  // as marcas também podem vir já separadas por desafio
  assert.deepEqual(
    json(R.estadoTemporada(t, desafios, R.desafioMarcasPorId(marcas), HOJE)),
    json(e)
  );

  const fim = R.estadoTemporada(t, desafios, marcas, '2027-01-30');

  assert.equal(fim.encerrada, true);
  assert.equal(fim.diaN, 60);
  assert.equal(fim.faltam, 0);

  const ultimoDia = R.estadoTemporada(t, [], [], '2027-01-29');

  assert.equal(ultimoDia.encerrada, false);
  assert.equal(ultimoDia.faltam, 1);

  const antes = R.estadoTemporada({ ...t, inicio: '2027-01-01' }, [], [], HOJE);

  assert.equal(antes.comecou, false);
  assert.equal(antes.diaN, 0);
  assert.equal(antes.faltam, 60);
});

test('validação: título (vazio, espaços, até 80 caracteres, emoji conta 1), dias 1 a 365 e tipo', () => {
  const ok = R.validarDesafio({ titulo: '  Ler   10 páginas ' }, HOJE);

  assert.deepEqual(json(ok), {
    ok: true,
    valor: {
      titulo: 'Ler 10 páginas',
      dias: 30,
      inicio: HOJE,
      tipo: 'fazer',
      temporadaId: null,
    },
  });
  assert.deepEqual(json(R.validarTemporada({ titulo: 'Verão' }, HOJE)), {
    ok: true,
    valor: { titulo: 'Verão', dias: 60, inicio: HOJE },
  });

  const erro = (e) => {
    const r = R.validarDesafio(e, HOJE);

    assert.equal(r.ok, false, JSON.stringify(e));

    return r.campo;
  };

  assert.equal(erro({ titulo: '   ' }), 'titulo');
  assert.equal(erro({}), 'titulo');
  assert.equal(erro({ titulo: 'a'.repeat(81) }), 'titulo');
  assert.equal(R.validarDesafio({ titulo: 'a'.repeat(80) }, HOJE).ok, true);
  assert.equal(R.validarDesafio({ titulo: '🔥'.repeat(80) }, HOJE).ok, true);

  for (const dias of [0, 366, 1.5, -3, 'abc', '10 dias', NaN, true])
    assert.equal(erro({ titulo: 'x', dias }), 'dias', String(dias));

  for (const [dias, n] of [
    [1, 1],
    [365, 365],
    ['45', 45],
    [' 7 ', 7],
    ['', 30],
    [null, 30],
  ])
    assert.equal(R.validarDesafio({ titulo: 'x', dias }, HOJE).valor.dias, n);

  assert.equal(erro({ titulo: 'x', tipo: 'talvez' }), 'tipo');
  assert.equal(
    R.validarDesafio({ titulo: 'x', tipo: 'evitar' }, HOJE).valor.tipo,
    'evitar'
  );
  assert.equal(erro({ titulo: 'x', inicio: '2026-02-30' }), 'inicio');
  assert.equal(erro({ titulo: 'x', temporadaId: 'tem espaço' }), 'temporadaId');
  assert.equal(
    R.validarDesafio({ titulo: 'x', temporadaId: '' }, HOJE).valor.temporadaId,
    null
  );
  assert.equal(R.validarTemporada({ titulo: 'x', dias: 400 }, HOJE).campo, 'dias');
});

test('limpeza: o formato da nuvem e o do aparelho dão o mesmo db; repetidos e inválidos saem; rodar de novo não muda', () => {
  const nuvem = R.desafiosDeLinhas({
    desafios_temporada: [
      {
        user_id: 'u1',
        id: 't1',
        titulo: 'Verão',
        dias: 60,
        inicio: '2026-12-01',
        arquivada: false,
        criada_em: '2026-12-01T10:00:00.123456+00:00', // microssegundos do Postgres
        editada_em: '2026-12-01T10:00:00.123+00:00',
      },
    ],
    desafios_desafio: [
      {
        user_id: 'u1',
        id: 'd1',
        titulo: 'Sem açúcar',
        tipo: 'evitar',
        dias: 30,
        inicio: '2026-12-05',
        temporada_id: 't1',
        arquivado: false,
        criada_em: '2026-12-05T10:00:00+00:00',
        editada_em: '2026-12-05T10:00:00+00:00',
      },
    ],
    desafios_dia: [
      {
        user_id: 'u1',
        desafio_id: 'd1',
        data: '2026-12-05',
        marcada_em: '2026-12-05T20:00:00+00:00',
      },
    ],
  });

  const aparelho = R.limparDadosDesafios({
    temporadas: [
      {
        id: 't1',
        titulo: 'Verão',
        dias: 60,
        inicio: '2026-12-01',
        arquivada: false,
        criadaEm: '2026-12-01T10:00:00.123Z',
        editadaEm: '2026-12-01T10:00:00.123Z',
      },
      { id: 'inválido!', titulo: 'x', dias: 60, inicio: '2026-12-01' },
    ],
    desafios: [
      {
        id: 'd1',
        titulo: 'Sem açúcar',
        tipo: 'evitar',
        dias: 30,
        inicio: '2026-12-05',
        temporadaId: 't1',
        arquivado: false,
        criadaEm: '2026-12-05T10:00:00.000Z',
        editadaEm: '2026-12-05T10:00:00.000Z',
      },
      // o mesmo id, editado antes: fica o mais recente
      {
        id: 'd1',
        titulo: 'Velho',
        dias: 30,
        inicio: '2026-12-05',
        editadaEm: '2026-12-04T10:00:00.000Z',
      },
    ],
    marcas: [
      { desafioId: 'd1', data: '2026-12-05', marcadaEm: '2026-12-05T20:00:00.000Z' },
      { desafioId: 'd1', data: '2026-12-05', marcadaEm: '2026-12-05T21:00:00.000Z' }, // repetida
      { desafioId: 'd1', data: '2026-02-30' },
      null,
    ],
  });

  assert.deepEqual(json(aparelho), json(nuvem));
  assert.deepEqual(json(R.limparDadosDesafios(aparelho)), json(aparelho));

  // valores fora do que a tabela aceita viram o que ela aceitaria
  const d = R.limparDadosDesafios({
    desafios: [
      {
        id: 'x',
        titulo: '',
        tipo: 'talvez',
        dias: 0,
        inicio: 'ontem',
        criadaEm: '2026-12-01T12:00:00Z',
      },
    ],
  }).desafios[0];

  assert.equal(d.titulo, 'Sem título');
  assert.equal(d.tipo, 'fazer');
  assert.equal(d.dias, 30);
  assert.equal(d.inicio, '2026-12-01');
  assert.equal(d.temporadaId, null);
  assert.deepEqual(json(R.limparDadosDesafios(null)), {
    temporadas: [],
    desafios: [],
    marcas: [],
  });
});

test('desafios de hoje (página inicial): só os em andamento que já começaram, os que faltam marcar primeiro', () => {
  const d = R.limparDadosDesafios({
    desafios: [
      desafio({ id: 'feito', inicio: HOJE }),
      desafio({ id: 'falta', inicio: HOJE }),
      desafio({ id: 'quebrou', inicio: '2026-12-01' }),
      desafio({ id: 'depois', inicio: '2026-12-20' }),
      desafio({ id: 'guardado', inicio: HOJE, arquivado: true }),
    ],
    marcas: [{ desafioId: 'feito', data: HOJE }],
  });

  assert.deepEqual(
    json(R.desafiosDeHoje(d, HOJE).map((x) => [x.id, x.estado.feitoHoje])),
    [
      ['falta', false],
      ['feito', true],
    ]
  );
});

test('leitura para a página inicial: as três tabelas inteiras (passando de 1000 linhas) e limpas', async () => {
  const marcas = Array.from({ length: 1205 }, (_, i) => ({
    user_id: 'u1',
    desafio_id: 'd1',
    data: R.desafioDiaMais('2023-01-01', i),
    marcada_em: '2026-12-01T10:00:00+00:00',
  }));

  const nuvem = {
    tabelas: {
      desafios_temporada: [],
      desafios_desafio: [
        {
          user_id: 'u1',
          id: 'd1',
          titulo: 'Ler',
          tipo: 'fazer',
          dias: 30,
          inicio: HOJE,
          temporada_id: null,
          arquivado: false,
          criada_em: '2026-12-07T10:00:00+00:00',
          editada_em: '2026-12-07T10:00:00+00:00',
        },
      ],
      desafios_dia: marcas,
    },
  };

  const d = await R.lerDesafiosParaHub(supabaseFalso(nuvem));

  assert.equal(d.desafios.length, 1);
  assert.equal(d.marcas.length, 1205);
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
        for (const d of n.declarations)
          if (d.id.type === 'Identifier') nomes.add(d.id.name);

    return nomes;
  };

  const daPagina = etiquetas(readFileSync(A('index.html'), 'utf8'))
    .filter((e) => e.tag === 'script')
    .map((e) => e.attrs.src)
    .filter((s) => s && s !== 'supabase.js');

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
    assert.match(
      nome,
      /^(desafio|Desafio|DESAFIO|TEMPORADA|temporada|estado|validar|limpar|ler)/,
      nome
    );
});
