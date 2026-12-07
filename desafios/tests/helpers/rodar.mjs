// Ajuda dos testes dos Desafios (sem navegador): js/regras.js rodando inteiro em node:vm (é só função pura), e o banco.js
// publicado com os scripts que vêm antes dele na página, sobre a nuvem falsa da raiz (../../tests/nuvem-falsa.mjs), com o
// relógio parado num instante (Date.now e new Date() sem argumento).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { rodarBanco } from '../../../tests/nuvem-falsa.mjs';

export const HUB = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..'
);
export const A = (a) => path.join(HUB, a);
export const json = (x) => JSON.parse(JSON.stringify(x));

export const NOMES_REGRAS = [
  'DESAFIO_DIAS_PADRAO',
  'TEMPORADA_DIAS_PADRAO',
  'DESAFIO_TABELAS',
  'desafioDiaMais',
  'desafioDataOk',
  'desafioDiasEntre',
  'desafioFim',
  'desafioSituacaoNoDia',
  'desafioMarcasPorId',
  'validarDesafio',
  'validarTemporada',
  'limparDadosDesafios',
  'desafiosDeLinhas',
  'estadoDesafio',
  'estadoTemporada',
  'desafiosDeHoje',
  'lerLinhasDesafios',
  'lerDesafiosParaHub',
];

// Relógio parado: o Date da página com o "agora" fixo
export function dataFixa(iso) {
  const agora = Date.parse(iso);

  return class extends Date {
    constructor(...a) {
      super(...(a.length ? a : [agora]));
    }

    static now() {
      return agora;
    }
  };
}

export function regras(extra = {}) {
  const saida = {};

  vm.runInNewContext(
    readFileSync(A('desafios/js/regras.js'), 'utf8') +
      `\n;Object.assign(__saida, { ${NOMES_REGRAS.join(', ')} });`,
    { __saida: saida, ...extra }
  );

  return saida;
}

const SCRIPTS = [
  'base/nucleo.js',
  'desafios/js/config.js',
  'desafios/js/util.js',
  'desafios/js/regras.js',
  'desafios/js/banco.js',
].map(A);

// Um aparelho com o banco.js rodando sobre a nuvem dada (compartilhada entre aparelhos), no instante `agora`
export function aparelho(nuvem, agora = '2026-12-07T15:00:00.000Z') {
  const B = rodarBanco(SCRIPTS, {
    nuvem,
    nomes: [
      'enviar',
      'carregar',
      'preparar',
      'linhas',
      'deLinhas',
      'baseNormal',
      'aplicarNuvem',
      'temPendente',
      'criarTemporada',
      'editarTemporada',
      'arquivarTemporada',
      'apagarTemporada',
      'criarDesafio',
      'editarDesafio',
      'arquivarDesafio',
      'recomecarDesafio',
      'apagarDesafio',
      'marcarDia',
      'desmarcarDia',
    ],
    estado: ['db', 'base', 'usuario', 'erroSync'],
    extra: { Date: dataFixa(agora) },
  });

  return B;
}
