'use strict';

// Inicialização: sessão do Supabase, cópia local, dados da nuvem (carregar, de js/banco.js), login (fora do hub) e service
// worker. O login aceita o usuário ou o e-mail, como no hub.
const EMAIL_DESAFIOS = { victor: 'victor.cabrera0209@gmail.com' };

const emailDoLoginDesafios = (texto) => {
  const t = String(texto || '').trim();

  return t.includes('@') ? t : EMAIL_DESAFIOS[t.toLowerCase()] || null;
};

function telaLogin(erro = '') {
  db = null;
  usuario = null;
  base = null;
  fecharFormulario();
  $('v-lista').hidden = true;
  $('v-login').hidden = false;
  $('l-erro').textContent = erro;
  $('l-senha').value = '';
}

// Abre na hora com a cópia local; depois envia o que estava pendente e traz a nuvem (carregar, de js/banco.js).
async function entrar(u) {
  if (u.id !== DONO) {
    try {
      await sb.auth.signOut({ scope: 'local' });
    } catch {
      // erro inesperado ao sair (os de rede voltam em { error }, com a sessão local já limpa): segue mesmo assim
    }

    telaLogin('Esta conta não tem acesso.');

    return;
  }

  $('v-login').hidden = true;
  $('v-lista').hidden = false;
  await carregar(u, mostrar);
}

$('l-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();

  if ($('l-campos').disabled) return;
  const email = emailDoLoginDesafios($('l-usuario').value);

  $('l-erro').textContent = '';

  if (!email) {
    $('l-erro').textContent = 'Usuário ou senha inválidos.';

    return;
  }

  $('l-campos').disabled = true;

  try {
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password: $('l-senha').value,
    });

    if (error) {
      $('l-erro').textContent = /invalid/i.test(error.message)
        ? 'Usuário ou senha inválidos.'
        : 'Não foi possível entrar: ' + error.message;

      return;
    }

    await entrar(data.user);
  } catch {
    $('l-erro').textContent = 'Sem conexão. Tente de novo.';
  } finally {
    $('l-campos').disabled = false;
  }
});

// Dentro do hub (…/desafios/), o login é o da página inicial: sem sessão vai pra lá e, depois de entrar, o hub devolve pra
// cá. Servido fora do hub (testes), usa o login próprio.
function irParaLoginDoHub() {
  if (!/\/desafios\/(index\.html)?$/.test(location.pathname)) return false;
  location.replace(
    '../?volta=' + encodeURIComponent('desafios/' + location.search + location.hash)
  );

  return true;
}

(async () => {
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  const { data } = await sb.auth.getSession(); // sessão salva no aparelho (a do hub): entra direto, mesmo sem internet

  if (data.session) entrar(data.session.user);
  else if (!irParaLoginDoHub()) telaLogin();
})();
