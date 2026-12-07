'use strict';

// Regras dos Desafios, só funções puras (sem página, sem rede, sem dependências): o estado de cada desafio num dia, a validação
// do que se digita e a limpeza do db (a mesma no app, na base guardada e na leitura do hub). No fim, a leitura para a página
// inicial (lerDesafiosParaHub), que recebe o cliente do Supabase e só lê.
// A página inicial carrega este arquivo junto com os dela (habitos.js, al/gasto.js…): todo nome de topo começa com desafio,
// Desafio ou DESAFIO (o teste confere que nenhum colide com os da página inicial). As contas de dia são as de al/gasto.js e
// habitos.js (diaDoInstante, diaMais), aqui com nome próprio.
// Cada desafio é uma temporada (season, pedido do Victor, 07/12/2026) de duas fases:
//   1. estrita (dias, padrão 30): sem intervalo. Fazer: todo dia marcado ("fiz"). Parar: nenhum dia marcado ("cedi").
//   2. manutenção (manutencao, padrão 30), em blocos de 7 dias contados do começo dela: fazer, no mínimo limite (3) marcas por
//      bloco; parar, no máximo limite (3). Bloco final mais curto: limite proporcional, para cima.
// Fora da regra, quebra (ofensiva 0; recomeçar = início novo, as marcas antigas ficam). No fim, desfecho: habito (a regra da
// manutenção segue, em blocos de 7 dias a partir do dia da escolha, sem fim) ou encerrado.
//   db = { desafios: [{ id, titulo, tipo, dias, manutencao, limite, inicio, desfecho, desfechoEm, arquivado, criadaEm,
//                       editadaEm }],
//          marcas:   [{ desafioId, data, marcadaEm }] }      // marca = o que aconteceu no dia: fiz (fazer) ou cedi (parar)
// Datas: AAAA-MM-DD no horário do aparelho; instantes em ISO (UTC).
const DESAFIO_DIAS_PADRAO = 30, // fase estrita: pouco menos da metade de 70 (Lally et al. 2009, mediana de 66 dias; Victor)
  DESAFIO_MANUTENCAO_PADRAO = 30, // fase de manutenção: o resto dos 60 dias (2 meses) da season
  DESAFIO_LIMITE_PADRAO = 3, // vezes por semana na manutenção: no mínimo (fazer), no máximo (parar)
  DESAFIO_DIAS_MAX = 365,
  DESAFIO_TITULO_MAX = 80,
  DESAFIO_TIPOS = Object.freeze(['fazer', 'parar']), // fazer algo novo, ou parar algo
  DESAFIO_DESFECHOS = Object.freeze(['habito', 'encerrado']);

// ===== Dias =====
// Dia (AAAA-MM-DD, hora do aparelho) de um instante em ms: o diaDoInstante de al/gasto.js
const desafioDiaDoInstante = (ms) => {
  const d = new Date(ms);

  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};

// O dia n dias depois (n < 0: antes), ao meio-dia: o diaMais de habitos.js (horário de verão não pula nem repete dia)
const desafioDiaMais = (dia, n) => {
  const [a, m, d] = dia.split('-').map(Number);

  return desafioDiaDoInstante(new Date(a, m - 1, d + n, 12).getTime());
};

// Data de verdade (2026-02-30 não passa: o Date a levaria para março)
const desafioDataOk = (d) =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && desafioDiaMais(d, 0) === d;

// Dias de a até b (b − a; mesmo dia = 0), contados no calendário
const desafioDiasEntre = (a, b) => {
  const utc = (x) => {
    const [y, m, d] = x.split('-').map(Number);

    return Date.UTC(y, m - 1, d);
  };

  return Math.round((utc(b) - utc(a)) / 86400000);
};

// O último dia de quem começa em inicio e dura dias (inclusive)
const desafioFim = (inicio, dias) => desafioDiaMais(inicio, dias - 1);

// ===== Entrada (o que se digita) =====
// Título: espaços repetidos viram um só, sem espaço nas pontas. Tamanho em caracteres (como o char_length do Postgres: um emoji
// conta 1), não em unidades do JavaScript.
const desafioTitulo = (t) =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim();

const desafioTamanho = (t) => [...t].length;

// Inteiro de min a max (número ou texto com o número, como vem do campo); null = inválido
const desafioInteiro = (v, min, max) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : v;

  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const desafioDias = (v) => desafioInteiro(v, 1, DESAFIO_DIAS_MAX),
  desafioManutencao = (v) => desafioInteiro(v, 0, DESAFIO_DIAS_MAX),
  desafioLimite = (v) => desafioInteiro(v, 0, 7);

const desafioVazio = (v) => v === undefined || v === null || v === '';

// Desafio novo ou editado: { titulo, tipo?, dias?, manutencao?, limite?, inicio? } → { ok, valor } ou { ok: false, campo, erro }.
// Sem tipo, fazer; sem dias, 30; sem manutenção, 30; sem limite, 3; sem início, hoje.
function validarDesafio(e, hoje) {
  const titulo = desafioTitulo(e?.titulo);

  if (!titulo) return { ok: false, campo: 'titulo', erro: 'Dê um título.' };

  if (desafioTamanho(titulo) > DESAFIO_TITULO_MAX)
    return {
      ok: false,
      campo: 'titulo',
      erro: `O título tem no máximo ${DESAFIO_TITULO_MAX} letras.`,
    };

  const tipo = desafioVazio(e?.tipo) ? 'fazer' : e.tipo;

  if (!DESAFIO_TIPOS.includes(tipo))
    return { ok: false, campo: 'tipo', erro: 'Tipo: fazer ou parar.' };

  const dias = desafioVazio(e?.dias) ? DESAFIO_DIAS_PADRAO : desafioDias(e.dias);

  if (dias === null)
    return {
      ok: false,
      campo: 'dias',
      erro: `A fase estrita tem de 1 a ${DESAFIO_DIAS_MAX} dias.`,
    };

  const manutencao = desafioVazio(e?.manutencao)
    ? DESAFIO_MANUTENCAO_PADRAO
    : desafioManutencao(e.manutencao);

  if (manutencao === null)
    return {
      ok: false,
      campo: 'manutencao',
      erro: `A manutenção tem de 0 a ${DESAFIO_DIAS_MAX} dias.`,
    };

  const limite = desafioVazio(e?.limite)
    ? DESAFIO_LIMITE_PADRAO
    : desafioLimite(e.limite);

  if (limite === null)
    return { ok: false, campo: 'limite', erro: 'O limite é de 0 a 7 vezes por semana.' };

  const inicio = desafioVazio(e?.inicio) ? hoje : e.inicio;

  if (!desafioDataOk(inicio))
    return { ok: false, campo: 'inicio', erro: 'Data de início inválida.' };

  return { ok: true, valor: { titulo, tipo, dias, manutencao, limite, inicio } };
}

// ===== Limpeza do db (cópia local, base guardada, linhas da nuvem) =====
// Mesmo resultado para a mesma entrada, venha de onde vier (a base guardada passa por aqui antes de comparar: mudança só de
// formato nunca vira "pendente"). Id repetido fica com a edição mais recente; marca repetida (mesmo desafio e dia), uma só.
const DESAFIO_EPOCA = '1970-01-01T00:00:00.000Z';
const desafioIdOk = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id); // o mesmo check das tabelas

const desafioIso = (v) => {
  // timestamptz do servidor ("2026-12-07T12:00:00.123+00:00") ou ISO do aparelho → ISO em UTC com milissegundos
  const t = typeof v === 'string' ? Date.parse(v) : NaN;

  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

// Título que não passaria no check da tabela (vazio, longo demais): o mesmo cortado, ou "Sem título"
const desafioTituloLimpo = (t) =>
  [...desafioTitulo(t)].slice(0, DESAFIO_TITULO_MAX).join('').trim() || 'Sem título';

// Mantém, por chave, a escolhida por depois (empate: a primeira)
function desafioUnicos(L, chave, depois) {
  const m = new Map();

  for (const x of L) {
    const k = chave(x),
      antes = m.get(k);

    if (!antes || depois(x, antes)) m.set(k, x);
  }

  return [...m.values()];
}

function limparDadosDesafios(d) {
  const lista = (L) =>
    Array.isArray(L) ? L.filter((x) => x && typeof x === 'object') : [];

  const desafios = desafioUnicos(
    lista(d?.desafios)
      .filter((x) => desafioIdOk(x.id))
      .map((x) => {
        const editadaEm =
            desafioIso(x.editadaEm) || desafioIso(x.criadaEm) || DESAFIO_EPOCA,
          criadaEm = desafioIso(x.criadaEm) || editadaEm;

        return {
          id: x.id,
          titulo: desafioTituloLimpo(x.titulo),
          tipo: DESAFIO_TIPOS.includes(x.tipo) ? x.tipo : 'fazer',
          dias: desafioDias(x.dias) ?? DESAFIO_DIAS_PADRAO,
          manutencao: desafioManutencao(x.manutencao) ?? DESAFIO_MANUTENCAO_PADRAO,
          limite: desafioLimite(x.limite) ?? DESAFIO_LIMITE_PADRAO,
          // início inválido (não acontece com a tabela, que é date not null): o dia em que foi criado
          inicio: desafioDataOk(x.inicio)
            ? x.inicio
            : desafioDiaDoInstante(Date.parse(criadaEm)),
          desfecho: DESAFIO_DESFECHOS.includes(x.desfecho) ? x.desfecho : null,
          // o dia da escolha (sem desfecho, nenhum)
          desfechoEm:
            DESAFIO_DESFECHOS.includes(x.desfecho) && desafioDataOk(x.desfechoEm)
              ? x.desfechoEm
              : null,
          arquivado: x.arquivado === true,
          criadaEm,
          editadaEm,
        };
      }),
    (x) => x.id,
    (a, b) => a.editadaEm > b.editadaEm
  ).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id));

  // Marca de desafio que não existe (apagado em outro aparelho) fica: não some da nuvem por este aparelho não conhecê-lo.
  // Sem instante válido (não acontece com a tabela, que é not null): meio-dia UTC do próprio dia.
  const marcas = desafioUnicos(
    lista(d?.marcas)
      .filter((m) => desafioIdOk(m.desafioId) && desafioDataOk(m.data))
      .map((m) => ({
        desafioId: m.desafioId,
        data: m.data,
        marcadaEm: desafioIso(m.marcadaEm) || `${m.data}T12:00:00.000Z`,
      })),
    (m) => m.desafioId + '|' + m.data,
    (a, b) => a.marcadaEm < b.marcadaEm // a primeira vez que o dia foi marcado
  ).sort(
    (a, b) => a.desafioId.localeCompare(b.desafioId) || a.data.localeCompare(b.data)
  );

  return { desafios, marcas };
}

// Linhas das tabelas ({ desafios_desafio: [], desafios_dia: [] }) → db, com a mesma limpeza
const desafiosDeLinhas = (R) =>
  limparDadosDesafios({
    desafios: (R?.desafios_desafio || []).map((l) => ({
      id: l?.id,
      titulo: l?.titulo,
      tipo: l?.tipo,
      dias: l?.dias,
      manutencao: l?.manutencao,
      limite: l?.limite,
      inicio: l?.inicio,
      desfecho: l?.desfecho,
      desfechoEm: l?.desfecho_em,
      arquivado: l?.arquivado,
      criadaEm: l?.criada_em,
      editadaEm: l?.editada_em,
    })),
    marcas: (R?.desafios_dia || []).map((l) => ({
      desafioId: l?.desafio_id,
      data: l?.data,
      marcadaEm: l?.marcada_em,
    })),
  });

// ===== Estado de um desafio =====
// Marcas do desafio: lista de datas ("AAAA-MM-DD") ou de marcas ({ desafioId, data }; as de outro desafio não contam)
function desafioDiasMarcados(desafio, marcas) {
  const S = new Set();

  for (const m of Array.isArray(marcas) ? marcas : []) {
    if (m && typeof m === 'object' && m.desafioId != null && m.desafioId !== desafio.id)
      continue;
    const data = typeof m === 'string' ? m : m?.data;

    if (desafioDataOk(data)) S.add(data);
  }

  return S;
}

// Alvo do bloco da manutenção com n dias (7, ou menos no último): o limite proporcional, para cima
const desafioAlvoDoBloco = (limite, n) => Math.ceil((limite * n) / 7);

// Estado do desafio em hoje. Só valem marcas de dias do início até hoje (marca de antes do início, de uma tentativa anterior,
// não conta: recomeçar só muda o início).
// Cada dia no mapa (do início até o fim, ou até hoje no hábito fixo):
//   feito: dia bom (fazer: fiz; parar: não cedi). Na manutenção do fazer, só o dia com marca.
//   folga: na manutenção, dia que não conta contra (fazer: sem marca; parar: cedi dentro do limite)
//   falhou: o dia em que quebrou
//   pendente: hoje, ainda sem decidir (fazer sem marca; parar sem marca)
//   depois: depois da quebra (não conta mais)
//   futuro: ainda não chegou
// Quebra: estrita, dia passado sem "fiz" ou qualquer "cedi" (hoje inclusive). Manutenção do fazer: no dia em que o mínimo do bloco
// ficou impossível (dias que sobram no bloco, depois daquele, não alcançam); hoje sem marca não quebra (ainda dá tempo).
// Manutenção do parar: no dia da marca que passou do máximo do bloco.
// Devolve { id, tipo, estado (andamento, concluido, habito, encerrado ou quebrado), fase (estrita, manutencao, habito ou fim),
// ofensiva (dias bons seguidos até ontem, mais hoje se já está bom), diaN (o dia de hoje no desafio, 0 antes de começar),
// total (dias + manutencao), dias, manutencao, limite, inicio, fimEstrita, fim, comecou, marcadoHoje, quebrouEm,
// semana (manutenção ou hábito: { inicio, fim, marcas, alvo } do bloco de hoje; null na estrita), mapa }.
function estadoDesafio(desafio, marcas, hoje) {
  const dias = desafioDias(desafio.dias) ?? DESAFIO_DIAS_PADRAO,
    manutencao = desafioManutencao(desafio.manutencao) ?? DESAFIO_MANUTENCAO_PADRAO,
    limite = desafioLimite(desafio.limite) ?? DESAFIO_LIMITE_PADRAO,
    parar = desafio.tipo === 'parar',
    habito = desafio.desfecho === 'habito',
    encerrado = desafio.desfecho === 'encerrado',
    total = dias + manutencao,
    inicio = desafio.inicio,
    fimEstrita = desafioFim(inicio, dias),
    fim = desafioFim(inicio, total),
    comecou = hoje >= inicio,
    marcados = desafioDiasMarcados(desafio, marcas),
    mapa = {};

  // Blocos de 7 dias: os da manutenção, do começo dela até o fim (o último pode ser mais curto) e, no hábito fixo, os do hábito,
  // a partir do dia em que se escolheu (desfechoEm; nunca antes do dia seguinte ao fim) até hoje. Os dias entre o fim e a
  // escolha ficam fora do mapa: não contam a favor nem contra.
  const blocos = [];

  for (let b = desafioDiaMais(fimEstrita, 1); b <= fim; b = desafioDiaMais(b, 7))
    blocos.push([b, [desafioDiaMais(b, 6), fim].sort()[0]]);

  const depoisDoFim = desafioDiaMais(fim, 1),
    escolha = desafioDataOk(desafio.desfechoEm) ? desafio.desfechoEm : depoisDoFim,
    habitoDesde = escolha > depoisDoFim ? escolha : depoisDoFim; // o 1º dia do hábito fixo

  if (habito)
    for (let b = habitoDesde; b <= hoje; b = desafioDiaMais(b, 7))
      blocos.push([b, desafioDiaMais(b, 6)]);

  let quebrouEm = null,
    semana = null;

  // Fase estrita
  for (let d = inicio; d <= fimEstrita; d = desafioDiaMais(d, 1)) {
    if (d > hoje) mapa[d] = 'futuro';
    else if (quebrouEm) mapa[d] = 'depois';
    else if (parar ? marcados.has(d) : !marcados.has(d) && d < hoje) {
      mapa[d] = 'falhou';
      quebrouEm = d;
    } else if (marcados.has(d) || d < hoje) mapa[d] = 'feito';
    else mapa[d] = 'pendente';
  }

  // Manutenção e hábito fixo, bloco a bloco
  for (const [b, fimB] of blocos) {
    const n = desafioDiasEntre(b, fimB) + 1,
      alvo = desafioAlvoDoBloco(limite, n);

    let conta = 0;

    for (let d = b; d <= fimB; d = desafioDiaMais(d, 1)) {
      if (d > hoje) {
        mapa[d] = 'futuro';
        continue;
      }

      if (quebrouEm) {
        mapa[d] = 'depois';
        continue;
      }

      const m = marcados.has(d);

      if (m) conta++;
      const sobram = desafioDiasEntre(d, fimB); // dias do bloco depois de d

      if (parar) {
        if (m && conta > alvo) {
          mapa[d] = 'falhou';
          quebrouEm = d;
        } else if (m) mapa[d] = 'folga';
        else mapa[d] = d === hoje ? 'pendente' : 'feito';
      } else if (m) mapa[d] = 'feito';
      else if (d === hoje)
        // já bateu o mínimo do bloco: hoje é folga; não dá mais para bater, nem marcando hoje: quebrou hoje
        mapa[d] =
          conta >= alvo ? 'folga' : conta + sobram + 1 < alvo ? 'falhou' : 'pendente';
      else if (conta + sobram < alvo) {
        mapa[d] = 'falhou';
        quebrouEm = d;
      } else mapa[d] = 'folga';

      if (mapa[d] === 'falhou' && !quebrouEm) quebrouEm = d;
    }

    if (hoje >= b && hoje <= fimB) semana = { inicio: b, fim: fimB, marcas: conta, alvo };
  }

  // Ofensiva: sem quebra, os dias bons (feito ou folga) até hoje (hoje só se já está bom)
  const ofensiva = quebrouEm
    ? 0
    : Object.values(mapa).filter((x) => x === 'feito' || x === 'folga').length;

  const fase =
    !comecou || hoje <= fimEstrita
      ? 'estrita'
      : hoje <= fim
        ? 'manutencao'
        : habito && hoje >= habitoDesde
          ? 'habito'
          : 'fim';

  // Entre o fim e a escolha do hábito fixo (dia passado visto na página inicial): concluído, como antes da escolha
  const estado = quebrouEm
    ? 'quebrado'
    : encerrado
      ? 'encerrado'
      : habito && hoje >= habitoDesde
        ? 'habito'
        : hoje > fim
          ? 'concluido'
          : 'andamento';

  return {
    id: desafio.id,
    tipo: parar ? 'parar' : 'fazer',
    estado,
    fase,
    ofensiva,
    diaN: comecou ? desafioDiasEntre(inicio, hoje) + 1 : 0,
    total,
    dias,
    manutencao,
    limite,
    inicio,
    fimEstrita,
    fim,
    comecou,
    marcadoHoje: comecou && marcados.has(hoje),
    quebrouEm,
    semana,
    mapa,
  };
}

// Um dia qualquer visto do estado: o do mapa, antes (antes do início) ou fora (depois do fim)
const desafioSituacaoNoDia = (e, dia) =>
  e.mapa[dia] ?? (dia < e.inicio ? 'antes' : 'fora');

// Marcas por desafio: { desafioId: [marcas] } a partir da lista de marcas do db
function desafioMarcasPorId(marcas) {
  const R = {};

  for (const m of Array.isArray(marcas) ? marcas : [])
    if (m?.desafioId) (R[m.desafioId] ||= []).push(m);

  return R;
}

// ===== Para a página inicial (só leitura) =====
// Os desafios que aparecem: não arquivados, já começados, em andamento, concluídos esperando o desfecho, ou hábito fixo; os
// quebrados também (para recomeçar), os encerrados não. Ordem de criação. d: o db (limparDadosDesafios).
// Cada um: { id, titulo, tipo, estado (o de estadoDesafio) }.
function desafiosDeHoje(d, hoje) {
  const porId = desafioMarcasPorId(d?.marcas);

  return (d?.desafios || [])
    .filter((x) => !x.arquivado && x.desfecho !== 'encerrado') // encerrado sai, mesmo se quebrou antes
    .map((x) => ({
      id: x.id,
      titulo: x.titulo,
      tipo: x.tipo,
      estado: estadoDesafio(x, porId[x.id] || [], hoje),
    }))
    .filter((x) => x.estado.comecou);
}

// As duas tabelas inteiras (de 1000 em 1000: o PostgREST corta em 1000), pela ordem da chave. sb: o cliente do Supabase da
// página (com o fetchComTeto do núcleo). Sem a tabela (migration não aplicada): o erro sobe, quem chama segue sem os desafios.
const DESAFIO_TABELAS = Object.freeze({
  desafios_desafio: ['id'],
  desafios_dia: ['desafio_id', 'data'],
});

async function lerLinhasDesafios(sb) {
  const R = {};

  for (const [t, chaves] of Object.entries(DESAFIO_TABELAS)) {
    R[t] = [];

    for (let i = 0; ; i += 1000) {
      let q = sb.from(t).select('*');

      for (const c of chaves) q = q.order(c);
      const { data, error } = await q.range(i, i + 999);

      if (error) throw error;
      R[t].push(...(data || []));

      if (!data || data.length < 1000) break;
    }
  }

  return R;
}

// O db dos Desafios como está na nuvem, limpo: o que o hub.js usa (com desafiosDeHoje e estadoDesafio)
const lerDesafiosParaHub = async (sb) => desafiosDeLinhas(await lerLinhasDesafios(sb));
