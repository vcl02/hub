'use strict';

function sairDoApp() {
  location.href = '../';
}

function loginHub() {
  $('acervo').hidden = true;
  $('detalhe').close();
  $('lista').replaceChildren();
  location.replace(
    '../?volta=' + encodeURIComponent('biblioteca/' + location.search + location.hash)
  );
}

let atraso;

$('busca').oninput = () => {
  consulta++;
  clearTimeout(atraso);
  $('mais').hidden = true;
  atraso = setTimeout(() => carregarLista(), 300);
};

$('categoria').onchange = () => carregarLista();
$('atualizar').onclick = atualizar;
$('mais').onclick = () => carregarLista(true);
$('apagar').onclick = excluirAberto;
$('fechar').onclick = () => $('detalhe').close();
$('detalhe').onclose = () => {
  desarmar($('apagar').dataset.armavel);
  history.replaceState(null, '', location.pathname);
};

document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || ev.defaultPrevented || $('detalhe').open) return;
  ev.preventDefault();

  if (ev.target.matches('input,select')) ev.target.blur();
  else sairDoApp();
});
(async () => {
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  const { data } = await sb.auth.getSession();

  if (!data.session) return loginHub();

  if (data.session.user.id !== DONO) {
    await sb.auth.signOut({ scope: 'local' });

    return loginHub();
  }

  sb.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'SIGNED_OUT' || (sessao && sessao.user.id !== DONO)) loginHub();
  });
  $('acervo').hidden = false;
  await atualizar();
  const id = new URLSearchParams(location.search).get('id');

  if (id) await abrirConteudo(id);
})().catch(() => {
  $('aviso').textContent = 'Falha ao iniciar a Biblioteca. Recarregue a página.';
});
