'use strict';
// Regras dos Desafios, só funções puras (sem página, sem rede, sem dependências): o estado de cada desafio e de cada temporada
// num dia, a validação do que se digita e a limpeza do db (a mesma no app, na base guardada e na leitura do hub). No fim, a
// leitura para a página inicial (lerDesafiosParaHub), que recebe o cliente do Supabase e só lê.
// A página inicial carrega este arquivo junto com os dela (habitos.js, al/gasto.js…): todo nome de topo começa com desafio,
// Desafio, temporada ou DESAFIO (o teste confere que nenhum colide com os da página inicial). As contas de dia são as de
// al/gasto.js e habitos.js (diaDoInstante, diaMais), aqui com nome próprio.
//   db = { temporadas: [{ id, titulo, dias, inicio, arquivada, criadaEm, editadaEm }],
//          desafios:   [{ id, titulo, tipo, dias, inicio, temporadaId, arquivado, criadaEm, editadaEm }],
//          marcas:     [{ desafioId, data, marcadaEm }] }      // um dia marcado = cumprido ("fiz" ou "aguentei")
// Datas: AAAA-MM-DD no horário do aparelho; instantes em ISO (UTC).
const DESAFIO_DIAS_PADRAO = 30, // desafio: pouco menos da metade de 70 (pedido do Victor, 07/12/2026)
  TEMPORADA_DIAS_PADRAO = 60, // temporada: 2 meses
  DESAFIO_DIAS_MAX = 365,
  DESAFIO_TITULO_MAX = 80,
  DESAFIO_TIPOS = Object.freeze(['fazer', 'evitar']); // fazer algo todo dia, ou ficar sem algo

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

// Dias: inteiro de 1 a 365 (número ou texto com o número, como vem do campo); null = inválido
const desafioDias = (v) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : v;

  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= DESAFIO_DIAS_MAX
    ? n
    : null;
};

// Valida título, dias e início comuns a temporada e desafio. padrao: os dias que valem sem o campo (vazio também).
function desafioValidarComum(e, hoje, padrao) {
  const titulo = desafioTitulo(e?.titulo);

  if (!titulo) return { ok: false, campo: 'titulo', erro: 'Dê um título.' };

  if (desafioTamanho(titulo) > DESAFIO_TITULO_MAX)
    return {
      ok: false,
      campo: 'titulo',
      erro: `O título tem no máximo ${DESAFIO_TITULO_MAX} letras.`,
    };

  const semDias = e?.dias === undefined || e?.dias === null || e?.dias === '',
    dias = semDias ? padrao : desafioDias(e.dias);

  if (dias === null)
    return {
      ok: false,
      campo: 'dias',
      erro: `A duração é um número inteiro de 1 a ${DESAFIO_DIAS_MAX} dias.`,
    };

  const inicio = e?.inicio === undefined || e?.inicio === '' ? hoje : e.inicio;

  if (!desafioDataOk(inicio))
    return { ok: false, campo: 'inicio', erro: 'Data de início inválida.' };

  return { ok: true, valor: { titulo, dias, inicio } };
}

// Temporada nova ou editada: { titulo, dias?, inicio? } → { ok, valor: { titulo, dias, inicio } } ou { ok: false, campo, erro }.
// Sem dias, 60; sem início, hoje.
const validarTemporada = (e, hoje) => desafioValidarComum(e, hoje, TEMPORADA_DIAS_PADRAO);

// Desafio novo ou editado: { titulo, tipo?, dias?, inicio?, temporadaId? }. Sem tipo, fazer; sem dias, 30; sem início, hoje;
// temporadaId vazio = sem temporada (quem chama confere se a temporada existe).
function validarDesafio(e, hoje) {
  const c = desafioValidarComum(e, hoje, DESAFIO_DIAS_PADRAO);

  if (!c.ok) return c;

  const tipo = e?.tipo === undefined || e?.tipo === '' ? 'fazer' : e.tipo;

  if (!DESAFIO_TIPOS.includes(tipo))
    return { ok: false, campo: 'tipo', erro: 'Tipo: fazer ou evitar.' };

  const t = e?.temporadaId ?? null;

  if (t !== null && t !== '' && !desafioIdOk(t))
    return { ok: false, campo: 'temporadaId', erro: 'Temporada inválida.' };

  return { ok: true, valor: { ...c.valor, tipo, temporadaId: t || null } };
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

function desafioLimparComum(x, padrao) {
  const editadaEm = desafioIso(x.editadaEm) || desafioIso(x.criadaEm) || DESAFIO_EPOCA,
    criadaEm = desafioIso(x.criadaEm) || editadaEm;

  return {
    id: x.id,
    titulo: desafioTituloLimpo(x.titulo),
    dias: desafioDias(x.dias) ?? padrao,
    // início inválido (não acontece com a tabela, que é date not null): o dia em que foi criado
    inicio: desafioDataOk(x.inicio) ? x.inicio : desafioDiaDoInstante(Date.parse(criadaEm)),
    criadaEm,
    editadaEm,
  };
}

// Mantém, por chave, a de edição mais recente (empate: a primeira)
function desafioUnicos(L, chave, depois) {
  const m = new Map();

  for (const x of L) {
    const k = chave(x),
      antes = m.get(k);

    if (!antes || depois(x, antes)) m.set(k, x);
  }

  return [...m.values()];
}

const desafioMaisNova = (a, b) => a.editadaEm > b.editadaEm;

function limparDadosDesafios(d) {
  const lista = (L) => (Array.isArray(L) ? L.filter((x) => x && typeof x === 'object') : []);

  const temporadas = desafioUnicos(
    lista(d?.temporadas)
      .filter((t) => desafioIdOk(t.id))
      .map((t) => ({
        ...desafioLimparComum(t, TEMPORADA_DIAS_PADRAO),
        arquivada: t.arquivada === true,
      })),
    (t) => t.id,
    desafioMaisNova
  ).sort((a, b) => a.inicio.localeCompare(b.inicio) || a.id.localeCompare(b.id));

  const desafios = desafioUnicos(
    lista(d?.desafios)
      .filter((x) => desafioIdOk(x.id))
      .map((x) => ({
        ...desafioLimparComum(x, DESAFIO_DIAS_PADRAO),
        tipo: DESAFIO_TIPOS.includes(x.tipo) ? x.tipo : 'fazer',
        // temporada que não existe (apagada em outro aparelho) fica como está: quem mostra trata como "sem temporada"
        temporadaId: desafioIdOk(x.temporadaId) ? x.temporadaId : null,
        arquivado: x.arquivado === true,
      })),
    (x) => x.id,
    desafioMaisNova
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
  ).sort((a, b) => a.desafioId.localeCompare(b.desafioId) || a.data.localeCompare(b.data));

  return { temporadas, desafios, marcas };
}

// Linhas das tabelas ({ desafios_temporada: [], desafios_desafio: [], desafios_dia: [] }) → db, com a mesma limpeza
const desafiosDeLinhas = (R) =>
  limparDadosDesafios({
    temporadas: (R?.desafios_temporada || []).map((l) => ({
      id: l?.id,
      titulo: l?.titulo,
      dias: l?.dias,
      inicio: l?.inicio,
      arquivada: l?.arquivada,
      criadaEm: l?.criada_em,
      editadaEm: l?.editada_em,
    })),
    desafios: (R?.desafios_desafio || []).map((l) => ({
      id: l?.id,
      titulo: l?.titulo,
      tipo: l?.tipo,
      dias: l?.dias,
      inicio: l?.inicio,
      temporadaId: l?.temporada_id,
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

// Sem intervalo: a sequência conta os dias marcados seguidos a partir do início. Só valem marcas de dias até hoje, dentro do
// desafio (do início ao fim); marca de antes do início (de uma tentativa anterior: recomeçar só muda o início) não conta.
// Cada dia do desafio no mapa: feito (marcado), falhou (passou sem marca: quebrou ali), pendente (hoje sem marca: ainda dá
// tempo), depois (depois da quebra: não conta mais) e futuro (ainda não chegou).
// Estado: andamento, concluido (todos os dias marcados) ou quebrado (um dia passou sem marca; ofensiva 0).
// Devolve { id, estado, ofensiva, chegou (dias seguidos antes da quebra), diaN (o dia de hoje no desafio: 0 antes de começar,
// no máximo dias), dias, inicio, fim, comecou, feitoHoje, faltam (dias a cumprir, contando hoje), quebrouEm, mapa }.
function estadoDesafio(desafio, marcas, hoje) {
  const dias = desafioDias(desafio.dias) ?? DESAFIO_DIAS_PADRAO,
    inicio = desafio.inicio,
    fim = desafioFim(inicio, dias),
    marcados = desafioDiasMarcados(desafio, marcas),
    mapa = {};

  let feitos = 0,
    quebrouEm = null;

  for (let i = 0, d = inicio; i < dias; i++, d = desafioDiaMais(d, 1))
    if (d > hoje) mapa[d] = 'futuro';
    else if (quebrouEm) mapa[d] = 'depois';
    else if (marcados.has(d)) {
      mapa[d] = 'feito';
      feitos++;
    } else if (d === hoje) mapa[d] = 'pendente';
    else {
      mapa[d] = 'falhou';
      quebrouEm = d;
    }

  const estado = quebrouEm ? 'quebrado' : feitos >= dias ? 'concluido' : 'andamento',
    comecou = hoje >= inicio;

  return {
    id: desafio.id,
    estado,
    ofensiva: quebrouEm ? 0 : feitos,
    chegou: feitos,
    diaN: comecou ? Math.min(dias, desafioDiasEntre(inicio, hoje) + 1) : 0,
    dias,
    inicio,
    fim,
    comecou,
    feitoHoje: mapa[hoje] === 'feito',
    faltam: estado === 'andamento' ? dias - feitos : 0,
    quebrouEm,
    mapa,
  };
}

// Um dia qualquer visto do estado: o do mapa, antes (antes do início) ou fora (depois do fim)
const desafioSituacaoNoDia = (e, dia) =>
  e.mapa[dia] ?? (dia < e.inicio ? 'antes' : 'fora');

// ===== Estado de uma temporada =====
// Marcas por desafio: { desafioId: [marcas] } a partir da lista de marcas do db
function desafioMarcasPorId(marcas) {
  const R = {};

  for (const m of Array.isArray(marcas) ? marcas : [])
    if (m?.desafioId) (R[m.desafioId] ||= []).push(m);

  return R;
}

// A temporada no dia: diaN (0 antes de começar, no máximo dias), fim, encerrada (passou do fim), faltam (dias até o fim,
// contando hoje) e os desafios dela (não arquivados), com o estado de cada um e quantos estão em cada estado.
// marcasPorDesafio: { desafioId: [marcas] } ou a lista de marcas do db.
function estadoTemporada(temporada, desafios, marcasPorDesafio, hoje) {
  const dias = desafioDias(temporada.dias) ?? TEMPORADA_DIAS_PADRAO,
    fim = desafioFim(temporada.inicio, dias),
    comecou = hoje >= temporada.inicio,
    encerrada = hoje > fim,
    porId = Array.isArray(marcasPorDesafio)
      ? desafioMarcasPorId(marcasPorDesafio)
      : marcasPorDesafio || {};

  const estados = (Array.isArray(desafios) ? desafios : [])
    .filter((d) => d && d.temporadaId === temporada.id && !d.arquivado)
    .map((d) => estadoDesafio(d, porId[d.id] || [], hoje));

  const quantos = (s) => estados.filter((e) => e.estado === s).length;

  return {
    id: temporada.id,
    diaN: comecou ? Math.min(dias, desafioDiasEntre(temporada.inicio, hoje) + 1) : 0,
    dias,
    inicio: temporada.inicio,
    fim,
    comecou,
    encerrada,
    faltam: encerrada ? 0 : desafioDiasEntre(comecou ? hoje : temporada.inicio, fim) + 1,
    desafios: estados,
    concluidos: quantos('concluido'),
    quebrados: quantos('quebrado'),
    andamento: quantos('andamento'),
  };
}

// ===== Para a página inicial (só leitura) =====
// Os desafios de hoje: os não arquivados que já começaram e estão em andamento, os que faltam marcar hoje primeiro.
// d: o db (limparDadosDesafios). Cada um: { id, titulo, tipo, temporadaId, estado (o de estadoDesafio) }.
function desafiosDeHoje(d, hoje) {
  const porId = desafioMarcasPorId(d?.marcas);

  return (d?.desafios || [])
    .filter((x) => !x.arquivado)
    .map((x) => ({
      id: x.id,
      titulo: x.titulo,
      tipo: x.tipo,
      temporadaId: x.temporadaId,
      estado: estadoDesafio(x, porId[x.id] || [], hoje),
    }))
    .filter((x) => x.estado.comecou && x.estado.estado === 'andamento')
    .sort((a, b) => a.estado.feitoHoje - b.estado.feitoHoje);
}

// As três tabelas inteiras (de 1000 em 1000: o PostgREST corta em 1000), pela ordem da chave. sb: o cliente do Supabase da
// página (com o fetchComTeto do núcleo). Sem a tabela (migration não aplicada): o erro sobe, quem chama segue sem os desafios.
const DESAFIO_TABELAS = Object.freeze({
  desafios_temporada: ['id'],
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

// O db dos Desafios como está na nuvem, limpo: o que o hub.js usa (com desafiosDeHoje, estadoDesafio, estadoTemporada)
const lerDesafiosParaHub = async (sb) => desafiosDeLinhas(await lerLinhasDesafios(sb));
