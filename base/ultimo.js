'use strict';
// Botão do app anterior, ao lado do ícone do hub (#i-hub) em todos os apps (docs/REGRAS.md, "App anterior"). Script clássico,
// carregado por cada app (a página inicial não o carrega) e guardado no service worker dele. Sem dependências: o Fin, que
// ainda não usa o núcleo (base/nucleo.js), carrega este também.
// O app registra a visita ao abrir: `hub-atual` é o app aberto agora e `hub-anterior` o de onde se veio. Com um valor só, o
// botão mostraria o próprio app. Recarregar, ou ir ao hub e voltar ao mesmo app, não muda nada.

const ULTIMO_APPS = {
  tr: { nome: 'Treino', cor: '#6e9bff', icone: 'tr/icon-192.png' },
  al: { nome: 'Alimentação', cor: '#ffd43b', icone: 'al/icons/al-192.png' },
  corpo: { nome: 'Corpo', cor: '#3dd6b5', icone: 'corpo/icons/corpo-192.png' },
  agua: { nome: 'Água', cor: '#4cc9f0', icone: 'agua/icons/agua-192.png' },
  fin: { nome: 'Fin', cor: '#a78bfa', icone: 'fin/icons/fin-192.png' },
  notas: { nome: 'Anotações', cor: '#f2b544', icone: 'notas/icons/notas-192.png' },
  biblioteca: {
    nome: 'Biblioteca',
    cor: '#69dccf',
    icone: 'biblioteca/icons/biblioteca-192.png',
  },
  desafios: {
    nome: 'Desafios',
    cor: '#f783ac',
    icone: 'desafios/icons/desafios-192.png',
  },
};

// A pasta do app no endereço (`/hub/al/`, `/al/index.html`); null fora de um app (a página inicial)
function ultimoPastaDoEndereco(caminho) {
  const partes = String(caminho)
      .split('/')
      .filter((p) => p && !p.includes('.')),
    pasta = partes[partes.length - 1];

  return Object.hasOwn(ULTIMO_APPS, pasta) ? pasta : null;
}

// O estado depois de abrir `pasta`: outro app vira o atual e o que era atual passa a anterior; o mesmo app não muda nada
function ultimoRegistrar(estado, pasta) {
  const atual = Object.hasOwn(ULTIMO_APPS, estado?.atual) ? estado.atual : null,
    anterior = Object.hasOwn(ULTIMO_APPS, estado?.anterior) ? estado.anterior : null;

  if (!Object.hasOwn(ULTIMO_APPS, pasta) || atual === pasta) return { atual, anterior };

  return { atual: pasta, anterior: atual };
}

// A pasta que o botão leva, ou null (primeira abertura, valor desconhecido ou igual ao app aberto)
function ultimoParaMostrar(estado, pasta) {
  const anterior = estado?.anterior;

  return Object.hasOwn(ULTIMO_APPS, anterior) && anterior !== pasta ? anterior : null;
}

(function () {
  if (typeof document === 'undefined' || typeof location === 'undefined') return;

  const pasta = ultimoPastaDoEndereco(location.pathname);

  if (!pasta) return;

  let estado;

  try {
    estado = ultimoRegistrar(
      {
        atual: localStorage.getItem('hub-atual'),
        anterior: localStorage.getItem('hub-anterior'),
      },
      pasta
    );
    localStorage.setItem('hub-atual', estado.atual);

    if (estado.anterior) localStorage.setItem('hub-anterior', estado.anterior);
  } catch {
    return; // localStorage indisponível: sem botão
  }

  const destino = ultimoParaMostrar(estado, pasta);

  if (!destino) return;

  function pintar() {
    const hub = document.getElementById('i-hub');

    if (!hub || document.getElementById('i-ultimo')) return;

    const app = ULTIMO_APPS[destino],
      a = document.createElement('a'),
      img = document.createElement('img');

    a.className = 'bt-ic';
    a.id = 'i-ultimo';
    a.href = `../${destino}/`;
    a.title = app.nome;
    a.setAttribute('aria-label', app.nome);
    a.style.borderColor = app.cor;
    a.style.background = app.cor;
    img.src = `../${app.icone}`;
    img.alt = '';
    img.width = 24;
    img.height = 24;
    img.style.borderRadius = '6px';
    img.addEventListener('error', () => img.remove()); // sem o ícone (offline), fica só a cor do app
    a.appendChild(img);
    hub.after(a);
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', pintar);
  else pintar();
})();
