'use strict';
const $ = (id) => document.getElementById(id);

const situacoes = {
  pending: 'Na fila',
  processing: 'Processando',
  completed: 'Concluído',
  failed: 'Falhou',
};

function linkOriginal(url) {
  try {
    const u = new URL(url);

    return u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^(?:(?:www|m|vm|vt)\.)?tiktok\.com$/.test(u.hostname)
      ? u.href
      : null;
  } catch {
    return null;
  }
}

function palavras(item) {
  return (item.keywords || []).map((p) => '#' + p).join('  ');
}

function tipoConteudo(item) {
  if (item.content_type === 'image') return 'Foto';

  if (item.content_type === 'carousel') return 'Carrossel';

  return 'Vídeo';
}

function recebido(item) {
  return (
    tipoConteudo(item) +
    ' · TikTok · ' +
    new Date(item.created_at).toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    })
  );
}
