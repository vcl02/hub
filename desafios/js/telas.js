'use strict';
// Telas: a lista dos desafios (cada um com o título, o dia, a fase, a ofensiva, a semana e o botão do dia), o formulário de
// novo e de editar (modal), o desfecho no fim, recomeçar, arquivar e apagar (toque duplo, confirmar do núcleo), o aviso e o
// Esc. Só desenha e chama as ações de js/banco.js; as contas são as de js/regras.js. O que se vê está em docs/REGRAS.md.

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

// Aviso embaixo (erro do que a ação recusou)
let tToast;

function toast(msg, erro = false) {
  $('toast').textContent = msg;
  $('toast').classList.toggle('erro', erro);
  $('toast').hidden = false;
  clearTimeout(tToast);
  tToast = setTimeout(() => {
    $('toast').hidden = true;
  }, 2800);
}

// A chama da ofensiva, a mesma da página inicial
const CHAMA =
  '<svg class="chama" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2.5c.6 3.1-1 5-2.6 6.8C7.8 11 6.5 12.6 6.5 15a5.5 5.5 0 0 0 11 0c0-2.2-1-4-2.3-5.4.1 1.6-.4 2.8-1.5 3.4.3-3.8-.6-7.6-1.7-10.5z"/></svg>';

// ===== A semana (a faixa dos hábitos da página inicial) =====
// De segunda a domingo da semana de hoje. Cada dia na classe da faixa: depois da quebra, antes do início e depois do fim,
// apagado (antes); o que ainda não chegou, só o contorno (futuro).
const CLASSE_DO_DIA = {
  feito: 'feito',
  falhou: 'falhou',
  folga: 'folga',
  pendente: 'pendente',
  futuro: 'futuro',
};

function semanaDe(dia) {
  const [a, m, d] = dia.split('-').map(Number),
    segunda = desafioDiaMais(dia, -((new Date(a, m - 1, d, 12).getDay() + 6) % 7));

  return [0, 1, 2, 3, 4, 5, 6].map((n) => desafioDiaMais(segunda, n));
}

const classeDoDia = (e, dia, hoje) =>
  dia > hoje ? 'futuro' : CLASSE_DO_DIA[desafioSituacaoNoDia(e, dia)] || 'antes';

const dataCurta = (dia) => dia.slice(8) + '/' + dia.slice(5, 7);

// ===== Um desafio na lista =====
// A linha de baixo do título: o dia e a fase, e na manutenção (e no hábito fixo) as marcas do bloco de 7 dias contra o limite,
// em verde quando o mínimo (fazer) já foi batido e em laranja quando o máximo (parar) chegou.
function textoDaFase(e) {
  if (!e.comecou) return `Começa ${dataCurta(e.inicio)}`;

  const conta = e.semana
    ? `<span class="d-conta${
        e.tipo === 'parar'
          ? e.semana.marcas >= e.semana.alvo
            ? ' limite'
            : ''
          : e.semana.marcas >= e.semana.alvo
            ? ' bom'
            : ''
      }">${e.semana.marcas}/${e.semana.alvo}</span>`
    : '';

  if (e.estado === 'encerrado') return 'Encerrado';

  if (e.estado === 'concluido')
    return `<span class="d-conta bom">${e.total}/${e.total}</span>`;

  // Pela fase (o quebrado também: a fase em que está hoje)
  if (e.fase === 'habito') return `Hábito fixo ${conta}`;
  const dia = `dia ${Math.min(e.diaN, e.total)}/${e.total}`;

  if (e.fase === 'manutencao') return `${dia} · Manutenção ${conta}`;

  return e.fase === 'fim' ? dia : `${dia} · Estrita`;
}

// O que se faz no cartão: o botão do dia (Fiz ou Cedi; marcado, na cor do que aconteceu), Recomeçar (quebrado ou encerrado)
// ou o desfecho (fim sem desfecho)
// Quebrou hoje pela marca de hoje (o "Cedi" no parar): o botão do dia fica junto do Recomeçar, para desfazer o toque sem querer.
function acaoDe(x, e, hoje) {
  const marca = `<button type="button" class="btn d-largo d-marca ${x.tipo}${e.marcadoHoje ? ' marcado' : ''}" data-marcar aria-pressed="${e.marcadoHoje}">${x.tipo === 'parar' ? 'Cedi' : 'Fiz'}</button>`,
    recomecar =
      '<button type="button" class="btn primario d-largo" data-recomecar>Recomeçar</button>';

  if (e.estado === 'quebrado')
    return e.quebrouEm === hoje && e.marcadoHoje ? marca + recomecar : recomecar;

  if (e.estado === 'encerrado') return recomecar;

  if (e.estado === 'concluido')
    return (
      '<div class="d-desfecho">' +
      '<button type="button" class="btn primario" data-desfecho="habito">Virar hábito fixo</button>' +
      '<button type="button" class="btn" data-desfecho="encerrado">Encerrar</button></div>'
    );

  return e.comecou && e.mapa[hoje] ? marca : '';
}

function cartaoDe(x, e, hoje) {
  const ofensiva = e.ofensiva,
    deHoje = e.mapa[hoje],
    acesa = deHoje === 'feito' || (deHoje === 'folga' && ofensiva > 0);

  // Dias da semana que se pode tocar para marcar ou desmarcar (esqueceu de marcar ontem): do desafio, até hoje
  const faixa = semanaDe(hoje)
    .map((d) => {
      const tocavel =
        d <= hoje && d >= x.inicio && (x.desfecho === 'habito' || d <= e.fim);

      return `<i class="${classeDoDia(e, d, hoje)}"${tocavel ? ` data-dia="${d}" title="${dataCurta(d)}"` : ''}></i>`;
    })
    .join('');

  return (
    `<li class="cartao desafio ${e.estado}" data-id="${esc(x.id)}">` +
    `<button type="button" class="d-nome" data-editar title="Editar"><b>${esc(x.titulo)}</b><small>${textoDaFase(e)}</small></button>` +
    `<span class="hab-ofensiva${acesa ? ' acesa' : ''}${ofensiva ? '' : ' apagada'}" title="Ofensiva" aria-label="Ofensiva: ${ofensiva}">${CHAMA}<b>${ofensiva}</b></span>` +
    `<span class="hab-dias">${faixa}</span>` +
    acaoDe(x, e, hoje) +
    '</li>'
  );
}

// ===== A lista =====
let verArquivados = false,
  diaDesenhado = '';

function mostrar() {
  $('v-login').hidden = true;
  $('v-lista').hidden = false;
  desenharLista();
}

function desenharLista() {
  if (!db) return;

  const hoje = hojeAqui(),
    porId = desafioMarcasPorId(db.marcas),
    linha = (x) => cartaoDe(x, estadoDesafio(x, porId[x.id] || [], hoje), hoje),
    ativos = db.desafios.filter((x) => !x.arquivado),
    arquivados = db.desafios.filter((x) => x.arquivado);

  diaDesenhado = hoje;
  $('d-lista').innerHTML = ativos.map(linha).join('');
  $('d-vazio').hidden = ativos.length > 0;

  if (!arquivados.length) verArquivados = false;
  $('d-ver-arquivados').hidden = !arquivados.length;
  $('d-ver-arquivados').textContent = `Arquivados · ${arquivados.length}`;
  $('d-ver-arquivados').setAttribute('aria-expanded', String(verArquivados));
  $('d-ver-arquivados').classList.toggle('ativo', verArquivados);
  $('d-arquivados').hidden = !verArquivados;
  $('d-arquivados').innerHTML = verArquivados ? arquivados.map(linha).join('') : '';
}

// O resultado de uma ação: recusada, o aviso; senão, a lista de novo
function depois(r) {
  if (!r.ok) toast(r.erro, true);
  desenharLista();

  return r.ok;
}

function aoTocarNaLista(ev) {
  const li = ev.target.closest('li[data-id]');

  if (!li || !db) return;

  const id = li.dataset.id,
    x = desafioPorId(id);

  if (!x) return;

  if (ev.target.closest('[data-editar]')) {
    abrirFormulario(id);

    return;
  }

  const hoje = hojeAqui(),
    dia =
      ev.target.closest('[data-dia]')?.dataset.dia ||
      (ev.target.closest('[data-marcar]') && hoje);

  if (dia) {
    if (repetido('marcar:' + id + ':' + dia)) return; // o dedo que bate duas vezes não marca e desmarca
    const marcado = db.marcas.some((m) => m.desafioId === id && m.data === dia);

    depois(marcado ? desmarcarDia(id, dia) : marcarDia(id, dia));

    return;
  }

  if (ev.target.closest('[data-recomecar]')) depois(recomecarDesafio(id));
  else {
    const desfecho = ev.target.closest('[data-desfecho]')?.dataset.desfecho;

    if (desfecho) depois(decidirDesafio(id, desfecho));
  }
}

$('d-lista').addEventListener('click', aoTocarNaLista);
$('d-arquivados').addEventListener('click', aoTocarNaLista);
$('d-ver-arquivados').addEventListener('click', () => {
  verArquivados = !verArquivados;
  desenharLista();
});
$('d-novo').addEventListener('click', () => abrirFormulario(null));

// ===== Formulário: novo e editar =====
let editando = null, // id do desafio editado; null = novo
  tipoEscolhido = 'fazer';

function escolherTipo(tipo) {
  tipoEscolhido = tipo;

  for (const b of $('f-tipo').querySelectorAll('[data-tipo]'))
    b.setAttribute('aria-pressed', String(b.dataset.tipo === tipo));
  $('f-limite-rotulo').textContent =
    tipo === 'parar' ? 'Máximo por semana' : 'Mínimo por semana';
}

function abrirFormulario(id) {
  const x = id ? desafioPorId(id) : null;

  if (!db || (id && !x)) return;
  editando = x ? x.id : null;
  $('f-cabecalho').textContent = x ? 'Editar desafio' : 'Novo desafio';
  $('f-titulo').value = x ? x.titulo : '';
  escolherTipo(x ? x.tipo : 'fazer');
  $('f-dias').value = x ? x.dias : DESAFIO_DIAS_PADRAO;
  $('f-manutencao').value = x ? x.manutencao : DESAFIO_MANUTENCAO_PADRAO;
  $('f-limite').value = x ? x.limite : DESAFIO_LIMITE_PADRAO;
  $('f-inicio').value = x ? x.inicio : hojeAqui();
  $('f-erro').textContent = '';
  $('f-arquivar').hidden = !x;
  $('f-arquivar').textContent = x?.arquivado ? 'Desarquivar' : 'Arquivar';
  $('f-encerrar').hidden = x?.desfecho !== 'habito';
  $('f-apagar').hidden = !x;

  if (x) $('f-apagar').dataset.armavel = 'apagar:' + x.id;
  $('m-desafio').showModal();

  if (!x) $('f-titulo').focus();
}

function fecharFormulario() {
  if ($('m-desafio').open) $('m-desafio').close();
  editando = null;
}

$('f-tipo').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-tipo]');

  if (b) escolherTipo(b.dataset.tipo);
});

$('f-desafio').addEventListener('submit', (ev) => {
  ev.preventDefault();

  // O toque duplo no Salvar não cria dois: o 1º, que dá certo, já fecha o formulário (o 2º cai fora dele). Sem o repetido
  // aqui: depois de um erro (título vazio), corrigir e salvar logo não pode ser ignorado.
  if (!$('m-desafio').open) return;

  const campos = {
      titulo: $('f-titulo').value,
      tipo: tipoEscolhido,
      dias: $('f-dias').value,
      manutencao: $('f-manutencao').value,
      limite: $('f-limite').value,
      inicio: $('f-inicio').value,
    },
    r = editando ? editarDesafio(editando, campos) : criarDesafio(campos);

  if (!r.ok) {
    $('f-erro').textContent = r.erro;
    $('f-' + r.campo)?.focus?.();

    return;
  }

  fecharFormulario();
  desenharLista();
});

$('f-arquivar').addEventListener('click', () => {
  const x = editando && desafioPorId(editando);

  if (!x) return;
  fecharFormulario();
  depois(arquivarDesafio(x.id, !x.arquivado));
});

$('f-encerrar').addEventListener('click', () => {
  if (!editando) return;
  const id = editando;

  fecharFormulario();
  depois(decidirDesafio(id, 'encerrado'));
});

$('f-apagar').addEventListener('click', (ev) => {
  if (!editando || !confirmar(ev.currentTarget)) return;
  const id = editando;

  fecharFormulario();
  depois(apagarDesafio(id));
});

$('f-fechar').addEventListener('click', fecharFormulario);
$('m-desafio').addEventListener('close', () => {
  editando = null;
});
// tocar fora do formulário (no fundo escuro) fecha
$('m-desafio').addEventListener('click', (ev) => {
  if (ev.target === $('m-desafio')) fecharFormulario();
});

// ===== Esc =====
// Esc sai do app (volta para a página inicial do hub, ../) quando nada mais usou a tecla: com o formulário aberto, fecha só ele
// (mesmo com o foco num campo); num campo de texto fora dele, o 1º Esc só tira o foco; com os arquivados abertos, fecha eles.
// Mesma regra em todos os apps.
function sairDoApp() {
  location.href = '../';
}

addEventListener(
  'keydown',
  (ev) => {
    if (ev.key !== 'Escape' || ev.isComposing || !$('m-desafio').open) return;
    ev.preventDefault();
    fecharFormulario();
  },
  true
);

addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || ev.defaultPrevented || ev.isComposing) return;

  if (ev.target.closest?.('input,textarea,select')) {
    ev.target.blur();

    return;
  }

  if (document.querySelector('dialog[open]')) return;

  if (verArquivados) {
    verArquivados = false;
    desenharLista();
    ev.preventDefault();

    return;
  }

  sairDoApp();
});

// Passou da meia-noite com a tela aberta, ou voltou a ela: o dia novo
setInterval(() => {
  if (db && hojeAqui() !== diaDesenhado) desenharLista();
}, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && db && hojeAqui() !== diaDesenhado)
    desenharLista();
});
// Página escondida (voltou ao hub logo depois de marcar): tenta enviar já, sem esperar os 0,8 s
addEventListener('pagehide', () => {
  if (temPendente()) enviar();
});
