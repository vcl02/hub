'use strict';

// Banco: Supabase + cópia local e sincronização por diferença (desafios_desafio e desafios_dia).
// Cada mudança grava a cópia local na hora e, 0,8 s depois, envia ao Supabase só as linhas que mudaram (diferença para "base",
// a última versão confirmada pelo servidor). Sem internet, fica pendente e envia ao reconectar.
// Aba parada (24/11/2026, AGENTS.md da raiz): nenhuma linha sobe inteira por cima do que outro aparelho gravou nela depois da
// base. Cada tabela lê as linhas mexidas na nuvem e grava a mescla coluna por coluna; apagar só apaga o que a nuvem ainda tem
// como a base (enviarMesclado, ../base/nucleo.js, com o voo desafios.vooLinhas.<conta> para o envio sem resposta).
// Os dias cumpridos são linhas (uma por desafio e dia), não uma lista do dia: marcar duas vezes, ou nos dois aparelhos, dá a
// mesma linha (a chave), nunca duas. Ao abrir, envia o pendente e traz a nuvem (aplicarNuvem): o que está pendente aqui fica.
// Usa store de js/util.js, as regras e a limpeza de js/regras.js e fetchComTeto/enviarMesclado de ../base/nucleo.js.

// Rede ruim (metrô): todo pedido ao Supabase tem limite de tempo (fetchComTeto, de ../base/nucleo.js, carregado antes).
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: { fetch: fetchComTeto },
});

const ORDEM = Object.keys(DESAFIO_TABELAS); // pais antes dos filhos ao gravar; filhos antes dos pais ao apagar

const K_LOCAL = (id) => 'desafios.db.' + id,
  K_BASE = (id) => 'desafios.base.' + id,
  K_VOO = (id) => 'desafios.vooLinhas.' + id;

// aoMudarDeFora: a tela (mostrar), chamada quando o db muda sem ser por ela (a nuvem ao abrir, a mescla do envio)
let db = null,
  usuario = null,
  base = null,
  enviando = false,
  tEnvio = null,
  erroSync = '',
  aoMudarDeFora = null,
  envios = 0; // envios confirmados: a leitura da nuvem que começou antes de um deles está velha

// ===== Formato: db ↔ linhas das tabelas =====
const preparar = (d) => limparDadosDesafios(d);

const chaveDe = (t, l) => DESAFIO_TABELAS[t].map((c) => l[c]).join('|');

// db → { tabela: { chave: linha } } (sem user_id: entra no envio)
function linhas(d) {
  const L = Object.fromEntries(ORDEM.map((t) => [t, {}]));

  const por = (t, l) => {
    L[t][chaveDe(t, l)] = l;
  };

  for (const x of d.desafios)
    por('desafios_desafio', {
      id: x.id,
      titulo: x.titulo,
      tipo: x.tipo,
      dias: x.dias,
      manutencao: x.manutencao,
      limite: x.limite,
      inicio: x.inicio,
      desfecho: x.desfecho,
      desfecho_em: x.desfechoEm,
      arquivado: x.arquivado,
      criada_em: x.criadaEm,
      editada_em: x.editadaEm,
    });

  for (const m of d.marcas)
    por('desafios_dia', {
      desafio_id: m.desafioId,
      data: m.data,
      marcada_em: m.marcadaEm,
    });

  return L;
}

// { tabela: { chave: linha } } → db
const deLinhas = (L) =>
  desafiosDeLinhas(
    Object.fromEntries(ORDEM.map((t) => [t, Object.values(L?.[t] || {})]))
  );

// Base guardada no aparelho passa pela mesma limpeza do db antes de comparar: mudança só de formato nunca vira "pendente"
const baseNormal = (b) => (b && typeof b === 'object' ? linhas(deLinhas(b)) : null);

function diferenca(a, b) {
  // o que enviar para o servidor sair de a e chegar em b; null = nada
  let n = 0;

  const up = {},
    del = {};

  for (const t of ORDEM) {
    up[t] = Object.entries(b[t])
      .filter(([k, l]) => JSON.stringify(a?.[t]?.[k]) !== JSON.stringify(l))
      .map(([, l]) => l);
    del[t] = Object.entries(a?.[t] || {})
      .filter(([k]) => !(k in b[t]))
      .map(([, l]) => l);
    n += up[t].length + del[t].length;
  }

  return n ? { up, del } : null;
}

const temPendente = () => !!(db && usuario && diferenca(base, linhas(db)));

// A nuvem ao abrir: linha por linha, a que tem pendente aqui (mudada, nova ou apagada desde a base) fica a daqui, com a base de
// antes (o envio seguinte mescla com a nuvem por ela, sem subir por cima do outro aparelho); as outras ficam como a nuvem (a
// que sumiu de lá sai daqui). Sem base (primeira vez com a cópia), tudo o que está aqui é pendente.
// d: o db daqui; b: a base (linhas) ou null; R: as linhas da nuvem por tabela. Devolve { db, base, mudou }.
function aplicarNuvem(d, b, R) {
  const L = linhas(d),
    N = linhas(desafiosDeLinhas(R)),
    novo = {},
    novaBase = {};

  for (const t of ORDEM) {
    novo[t] = {};
    novaBase[t] = { ...N[t] };

    for (const k of new Set([
      ...Object.keys(L[t]),
      ...Object.keys(N[t]),
      ...Object.keys(b?.[t] || {}),
    ])) {
      const pendente = b
        ? JSON.stringify(L[t][k]) !== JSON.stringify(b[t]?.[k])
        : k in L[t];

      if (pendente) {
        if (L[t][k]) novo[t][k] = L[t][k];

        if (b?.[t]?.[k]) novaBase[t][k] = b[t][k];
        else delete novaBase[t][k];
      } else if (N[t][k]) novo[t][k] = N[t][k];
    }
  }

  const db2 = deLinhas(novo);

  return {
    db: db2,
    base: baseNormal(novaBase),
    mudou: JSON.stringify(db2) !== JSON.stringify(d),
  };
}

async function enviar() {
  clearTimeout(tEnvio);

  if (enviando || !usuario || !db) return;

  const u = usuario,
    agora = linhas(db),
    mud = diferenca(base, agora);

  if (!mud) {
    erroSync = '';
    pintarSync();

    return;
  }

  enviando = true;

  try {
    const finais = Object.fromEntries(ORDEM.map((t) => [t, {}]));

    const guardar = (t, doEnvio, F) => {
      for (const l of doEnvio)
        finais[t][chaveDe(t, l)] = F.get(chaveDaLinha(DESAFIO_TABELAS[t], l)) ?? null;
    };

    for (const t of ORDEM)
      if (mud.up[t].length)
        guardar(
          t,
          mud.up[t],
          await enviarMesclado(sb, {
            tabela: t,
            chaves: DESAFIO_TABELAS[t],
            up: mud.up[t].map((l) => ({
              local: l,
              base: base?.[t]?.[chaveDe(t, l)] ?? null,
            })),
            usuarioId: u.id,
            vooChave: K_VOO(u.id),
          })
        );

    for (const t of [...ORDEM].reverse())
      if (mud.del[t].length)
        guardar(
          t,
          mud.del[t],
          await enviarMesclado(sb, {
            tabela: t,
            chaves: DESAFIO_TABELAS[t],
            del: mud.del[t],
            usuarioId: u.id,
          })
        );

    if (usuario !== u) return;

    // O aparelho fica com a nuvem como ficou (a mescla, a linha mantida), menos o que mudou aqui durante o envio; a base, igual
    const L = linhas(db),
      intocada = (t, k) => JSON.stringify(L[t][k]) === JSON.stringify(agora[t][k]);

    let mudouAqui = false;

    for (const t of ORDEM)
      for (const [k, f] of Object.entries(finais[t])) {
        if (!intocada(t, k) || JSON.stringify(f) === JSON.stringify(agora[t][k]))
          continue;
        mudouAqui = true;

        if (f) L[t][k] = f;
        else delete L[t][k];
      }

    if (mudouAqui) {
      db = deLinhas(L);
      store.set(K_LOCAL(u.id), JSON.stringify(db));
    }

    const depois = linhas(db);

    base = {};

    for (const t of ORDEM) {
      base[t] = { ...agora[t] };

      for (const [k, f] of Object.entries(finais[t]))
        if (!f) delete base[t][k];
        else base[t][k] = (intocada(t, k) && depois[t][k]) || f;
    }

    base = baseNormal(base);
    envios++;
    store.set(K_BASE(u.id), JSON.stringify(base));
    limparVooLinhas(K_VOO(u.id));
    erroSync = '';

    if (mudouAqui) aoMudarDeFora?.();
  } catch (e) {
    erroSync = e.message || String(e);
  } finally {
    enviando = false;
  }

  pintarSync();

  if (!erroSync && temPendente()) enviar(); // mudou algo enquanto enviava
}

// Ao entrar (sessão válida da conta DONO): abre a cópia local na hora (mostrar), envia o pendente e só então traz a nuvem
// (aplicarNuvem). Sem a cópia e sem a nuvem (ou as tabelas ainda não criadas), abre vazio e envia depois. mostrar() é chamado
// de novo no fim e a cada mudança vinda de fora depois disso (aoMudarDeFora).
async function carregar(u, mostrar) {
  usuario = u;
  aoMudarDeFora = mostrar;
  db = null;
  base = null;
  let local = null;

  try {
    local = JSON.parse(store.get(K_LOCAL(u.id)));
    base = baseNormal(JSON.parse(store.get(K_BASE(u.id))));
  } catch {
    // cópia ilegível: abre pela nuvem
  }

  if (local && typeof local === 'object') {
    db = preparar(local);
    mostrar();

    if (temPendente()) await enviar();
  } else local = null;

  try {
    // Leitura que começou antes de um envio confirmado (tocou "Fiz" enquanto a nuvem respondia) não tem esse envio: aplicá-la
    // desfaria a mudança já gravada lá (a linha igual à base, ausente da leitura, pareceria apagada em outro aparelho). Relê.
    let R, antes;

    for (let i = 0; i < 5; i++) {
      antes = envios;
      R = await lerLinhasDesafios(sb);

      if (usuario !== u || envios === antes) break;
    }

    if (usuario !== u) return;

    if (envios !== antes)
      throw new Error('A nuvem mudou durante a leitura. Abra de novo.');
    const r = aplicarNuvem(db || preparar({}), local ? base : null, R);

    db = r.db;
    base = r.base;
    store.set(K_BASE(u.id), JSON.stringify(base));
    store.set(K_LOCAL(u.id), JSON.stringify(db));
  } catch (e) {
    if (usuario !== u) return;
    erroSync = e.message || String(e);

    if (!db) db = preparar({});
  }

  mostrar();
  pintarSync();

  if (temPendente()) gravar(); // o que ficou pendente (sem base antes) sobe agora
}

// Grava a cópia local e agenda o envio. false = o aparelho não guardou (sem espaço): a tela avisa.
function gravar() {
  if (!usuario || !db) return false;

  const ok = store.set(K_LOCAL(usuario.id), JSON.stringify(db));

  clearTimeout(tEnvio);
  tEnvio = setTimeout(enviar, 800);
  pintarSync();

  return ok;
}

// Linha #sync (como na Água e nas Notas): só aparece com algo pendente, dizendo se é falta de internet ou erro do servidor
function pintarSync() {
  const el = $('sync');

  if (!el) return;

  const p = temPendente(),
    off = !navigator.onLine || /fetch|network/i.test(erroSync);

  const txt = !p
    ? ''
    : erroSync && !off
      ? 'Erro ao enviar para a nuvem: ' + erroSync
      : off
        ? 'Sem internet: salvo no aparelho, envia quando conectar.'
        : '';

  el.hidden = !txt;
  el.textContent = txt;
  el.classList.toggle('erro', !!erroSync && !off);
}

addEventListener('online', () => enviar());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && temPendente()) enviar();
});
setInterval(() => {
  if (temPendente()) enviar();
}, 60000);

// ===== O que a tela chama (cada um muda o db, grava e agenda o envio) =====
// Resultado: { ok: true, ... } ou { ok: false, erro, campo? } (a tela mostra o erro e não muda nada).
const hojeAqui = () => desafioDiaDoInstante(Date.now()),
  instanteAgora = () => new Date().toISOString();

// Id gerado no aparelho: 8 letras e números (o check das tabelas aceita até 64)
function novoIdDesafios() {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
    n = new Uint8Array(8);

  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(n);
  else for (let i = 0; i < n.length; i++) n[i] = Math.floor(Math.random() * 256);

  return [...n].map((x) => A[x % A.length]).join('');
}

const desafioPorId = (id) => db?.desafios.find((x) => x.id === id) || null;

const SEM_DB = { ok: false, erro: 'Ainda carregando.' };

// Troca o db (passando pela limpeza) e grava
function mudarDb(d) {
  db = preparar(d);
  gravar();
}

function criarDesafio(entrada) {
  if (!db) return SEM_DB;
  const v = validarDesafio(entrada, hojeAqui());

  if (!v.ok) return v;

  const agora = instanteAgora(),
    desafio = {
      id: novoIdDesafios(),
      ...v.valor,
      desfecho: null,
      desfechoEm: null,
      arquivado: false,
      criadaEm: agora,
      editadaEm: agora,
    };

  mudarDb({ ...db, desafios: [...db.desafios, desafio] });

  return { ok: true, desafio: desafioPorId(desafio.id) };
}

// campos: titulo, tipo, dias, manutencao, limite e inicio (os que faltam ficam como estão)
function editarDesafio(id, campos) {
  const x = desafioPorId(id);

  if (!x) return { ok: false, erro: 'Desafio não encontrado.' };
  const v = validarDesafio({ ...x, ...campos }, hojeAqui());

  if (!v.ok) return v;

  // Trocar fazer ↔ parar com dias já marcados inverteria o sentido das marcas (um "fiz" viraria "cedi" e quebraria): só sem
  // marca desde o início; com marca, cria outro desafio.
  if (
    v.valor.tipo !== x.tipo &&
    db.marcas.some((m) => m.desafioId === id && m.data >= x.inicio)
  )
    return {
      ok: false,
      campo: 'tipo',
      erro: 'Com dias marcados, o tipo não muda. Crie outro desafio.',
    };

  mudarDb({
    ...db,
    desafios: db.desafios.map((y) =>
      y.id === id ? { ...y, ...v.valor, editadaEm: instanteAgora() } : y
    ),
  });

  return { ok: true, desafio: desafioPorId(id) };
}

function arquivarDesafio(id, arquivado = true) {
  const x = desafioPorId(id);

  if (!x) return { ok: false, erro: 'Desafio não encontrado.' };

  if (x.arquivado !== !!arquivado)
    mudarDb({
      ...db,
      desafios: db.desafios.map((y) =>
        y.id === id ? { ...y, arquivado: !!arquivado, editadaEm: instanteAgora() } : y
      ),
    });

  return { ok: true, desafio: desafioPorId(id) };
}

// Recomeçar: o início vira hoje (e o desfecho volta a vazio). As marcas da tentativa anterior ficam (nunca se apaga dado); antes do
// início, não contam. Parar com "cedi" marcado hoje quebraria de novo no mesmo dia: o início vira amanhã.
function recomecarDesafio(id) {
  const x = desafioPorId(id);

  if (!x) return { ok: false, erro: 'Desafio não encontrado.' };

  const agora = hojeAqui(),
    cediHoje =
      x.tipo === 'parar' && db.marcas.some((m) => m.desafioId === id && m.data === agora),
    hoje = cediHoje ? desafioDiaMais(agora, 1) : agora;

  if (x.inicio !== hoje || x.desfecho)
    mudarDb({
      ...db,
      desafios: db.desafios.map((y) =>
        y.id === id
          ? {
              ...y,
              inicio: hoje,
              desfecho: null,
              desfechoEm: null,
              editadaEm: instanteAgora(),
            }
          : y
      ),
    });

  return { ok: true, desafio: desafioPorId(id) };
}

// Apagar o desafio leva junto as marcas dele (o hub_historico guarda antes e depois de cada linha)
function apagarDesafio(id) {
  if (!desafioPorId(id)) return { ok: false, erro: 'Desafio não encontrado.' };

  mudarDb({
    ...db,
    desafios: db.desafios.filter((x) => x.id !== id),
    marcas: db.marcas.filter((m) => m.desafioId !== id),
  });

  return { ok: true };
}

// Marcar o dia: o que aconteceu ("fiz", no fazer, ou "cedi", no parar). Só dias do desafio até hoje (dia futuro não se marca). Marcar de novo o
// mesmo dia não muda nada (a linha é a mesma: o toque repetido não duplica); ja: true quando já estava marcado.
function marcarDia(desafioId, data = hojeAqui()) {
  const x = desafioPorId(desafioId),
    hoje = hojeAqui();

  if (!x) return { ok: false, erro: 'Desafio não encontrado.' };

  if (!desafioDataOk(data) || data > hoje)
    return { ok: false, erro: 'Só dá para marcar até hoje.' };

  if (
    data < x.inicio ||
    (x.desfecho !== 'habito' && data > desafioFim(x.inicio, x.dias + x.manutencao))
  )
    return { ok: false, erro: 'Esse dia não é do desafio.' };

  if (db.marcas.some((m) => m.desafioId === desafioId && m.data === data))
    return { ok: true, ja: true };

  mudarDb({
    ...db,
    marcas: [...db.marcas, { desafioId, data, marcadaEm: instanteAgora() }],
  });

  return { ok: true, ja: false };
}

// Desmarcar (marcou sem querer). Desmarcar o que não está marcado não muda nada.
function desmarcarDia(desafioId, data = hojeAqui()) {
  if (!desafioPorId(desafioId)) return { ok: false, erro: 'Desafio não encontrado.' };

  if (db.marcas.some((m) => m.desafioId === desafioId && m.data === data))
    mudarDb({
      ...db,
      marcas: db.marcas.filter((m) => !(m.desafioId === desafioId && m.data === data)),
    });

  return { ok: true };
}

// Desfecho no fim do desafio, com o dia da escolha: habito (a regra da manutenção segue, sem fim, a partir dele) ou encerrado (sai da página inicial). null desfaz.
function decidirDesafio(id, desfecho) {
  const x = desafioPorId(id);

  if (!x) return { ok: false, erro: 'Desafio não encontrado.' };

  if (desfecho !== null && !DESAFIO_DESFECHOS.includes(desfecho))
    return { ok: false, erro: 'Escolha: hábito fixo ou encerrar.' };

  if (x.desfecho !== desfecho)
    mudarDb({
      ...db,
      desafios: db.desafios.map((y) =>
        y.id === id
          ? {
              ...y,
              desfecho,
              desfechoEm: desfecho ? hojeAqui() : null,
              editadaEm: instanteAgora(),
            }
          : y
      ),
    });

  return { ok: true, desafio: desafioPorId(id) };
}
