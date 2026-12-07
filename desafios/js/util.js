'use strict';
// Utilidades: o elemento pelo id e o armazenamento local (que não quebra sem localStorage, como na aba privada).
// O toque duplo para confirmar e o toque repetido vêm do núcleo comum (../base/nucleo.js, carregado antes).
const $ = (id) => document.getElementById(id);

const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);

      return true;
    } catch {
      return false;
    }
  },
};
