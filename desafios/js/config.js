'use strict';
/*
  Desafios — cada desafio é uma season: fase estrita sem intervalo (fazer algo novo todo dia, ou parar algo) e fase de
  manutenção com limite por semana. Dados no Supabase (tabelas desafios_desafio e desafios_dia), com cópia local para
  funcionar sem internet (js/banco.js); as regras (estado de cada desafio, validação, limpeza do db) em js/regras.js.
*/
// Este módulo: Configuração: Supabase e conta.

// ===== Supabase (chave publicável: pode ficar no código; quem protege os dados é o RLS) =====
const SUPABASE_URL = 'https://yzmyncxoskvqzdczaill.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Fq984qUdQO8mGq4PSYmUiQ_ySaLrmEQ';
const DONO = '32f70255-30a0-4e2b-ad76-31d7a1bf54f7'; // única conta com acesso (a mesma do hub e dos outros apps)
