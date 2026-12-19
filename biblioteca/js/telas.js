'use strict';
let categorias = new Map();
let pagina = 0;
let consulta = 0;
let abertura = 0;

function elemento(tipo, classe, texto = '') {
  const el = document.createElement(tipo);

  el.className = classe;
  el.textContent = texto;

  return el;
}

function nomeCategoria(item) {
  return categorias.get(item.category_id) || 'Sem categoria';
}

function cartaoConteudo(item) {
  const botao = elemento('button', 'cartao view');
  const topo = elemento('span', 'metadados');

  topo.append(
    elemento('span', 'categoria', nomeCategoria(item)),
    elemento('span', item.status, situacoes[item.status])
  );
  botao.append(topo, elemento('b', '', item.title || tipoConteudo(item) + ' do TikTok'));
  const texto = item.summary || item.error_message;

  if (texto)
    botao.append(
      elemento('span', 'muted', texto.length > 180 ? texto.slice(0, 180) + '…' : texto)
    );

  if (palavras(item)) botao.append(elemento('span', 'tags', palavras(item)));
  botao.append(elemento('small', 'muted', recebido(item)));
  botao.onclick = () => abrirConteudo(item.id);

  return botao;
}

async function carregarLista(mais = false) {
  const atual = ++consulta;

  if (!mais) {
    pagina = 0;
    $('lista').replaceChildren();
  }

  $('mais').hidden = true;
  $('estado').textContent = 'Carregando…';

  try {
    const itens = await listarConteudos(
      $('busca').value,
      $('categoria').value,
      pagina * tamanhoPagina
    );

    if (consulta !== atual) return;
    $('lista').append(...itens.slice(0, tamanhoPagina).map(cartaoConteudo));
    pagina++;
    $('mais').hidden = itens.length <= tamanhoPagina;
    $('estado').textContent = $('lista').childElementCount
      ? ''
      : $('busca').value.trim() || $('categoria').value
        ? 'Nenhum resultado. Tente outra busca ou categoria.'
        : 'Compartilhe um vídeo, foto ou carrossel do TikTok com o bot no Telegram para começar.';
  } catch {
    if (consulta === atual) {
      $('estado').textContent =
        'Não foi possível carregar. Verifique a conexão e toque em Atualizar.';
      $('mais').hidden = !mais;
    }
  }
}

async function atualizar() {
  $('aviso').textContent = '';

  try {
    const linhas = await consultar(
      sb.from('knowledge_categories').select('id,name').order('name')
    );

    categorias = new Map(linhas.map((l) => [l.id, l.name]));
    const categoria = $('categoria').value;

    $('categoria').replaceChildren(
      new Option('Todas as categorias', ''),
      ...linhas.map((l) => new Option(l.name, l.id))
    );

    if (categorias.has(categoria)) $('categoria').value = categoria;
  } catch {
    $('aviso').textContent = 'Não foi possível carregar as categorias.';
  }

  await carregarLista();
}

async function abrirConteudo(id) {
  const atual = ++abertura;

  $('aviso').textContent = '';

  try {
    const item = await lerConteudo(id);

    if (atual !== abertura || $('acervo').hidden) return;
    $('titulo').textContent = item.title || tipoConteudo(item) + ' do TikTok';
    $('dados').textContent = [
      nomeCategoria(item),
      situacoes[item.status],
      recebido(item),
    ].join(' · ');
    $('tags').textContent = palavras(item);
    $('resumo').textContent =
      item.summary || item.error_message || 'Aguardando processamento.';
    const imagem = item.content_type === 'image' || item.content_type === 'carousel';

    $('rotulo-texto').textContent = imagem ? 'Texto extraído' : 'Transcrição completa';
    $('fala').textContent = imagem
      ? item.extracted_text || 'Texto indisponível.'
      : item.transcription || 'Transcrição indisponível.';
    const link = linkOriginal(item.original_url);

    $('original').textContent =
      'Abrir ' + tipoConteudo(item).toLowerCase() + ' original ↗';

    $('original').hidden = !link;

    if (link) $('original').href = link;
    else $('original').removeAttribute('href');
    $('apagar').dataset.armavel = id;
    $('erro').textContent = '';
    $('apagar').disabled = false;
    $('detalhe').showModal();
    $('detalhe').scrollTop = 0;
  } catch {
    if (atual === abertura)
      $('aviso').textContent = 'Não foi possível abrir este conteúdo.';
  }
}

async function excluirAberto() {
  const botao = $('apagar');

  if (!confirmar(botao)) return;
  const id = botao.dataset.armavel;

  botao.disabled = true;

  try {
    await apagarConteudo(id);

    if (botao.dataset.armavel === id) $('detalhe').close();
    await carregarLista();
  } catch {
    if (botao.dataset.armavel === id) {
      $('erro').textContent = 'Falha ao excluir. Tente novamente.';
      botao.disabled = false;
    }
  }
}
