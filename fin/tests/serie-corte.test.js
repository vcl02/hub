// Migration 44 (fin_serie_corte): formato DataGrip e o que ela cria. SQL é texto, então regex vale aqui.
const assert = require('./helpers/assert-tolerante');
const fs = require('node:fs');
const test = require('node:test');

const sql = fs.readFileSync('migrations/44-serie-corte.sql', 'utf8');

test('migration 44: tabela, RLS só do dono, histórico, sem bloco anônimo', () => {
  assert.match(sql, /create table if not exists public\.fin_serie_corte/);
  assert.match(sql, /unique \(chave, data, fim\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.fin_serie_corte from anon/);

  for (const op of ['leitura', 'insercao', 'atualizacao', 'exclusao'])
    assert.match(sql, new RegExp(`fin_serie_corte_${op}_somente_dono`));
  assert.match(sql, /execute function public\.registrar_historico\(\)/);
  assert.doesNotMatch(sql, /do \$\$|language plpgsql/i);
  assert.match(sql.trim(), /commit;$/);
  assert.match(sql, /^begin;$/m);
  // ponto e vírgula em comentário quebra o DataGrip
  assert.ok(
    sql
      .split('\n')
      .filter((l) => l.startsWith('--'))
      .every((l) => !l.includes(';'))
  );
  // não mexe nas linhas de fin
  assert.doesNotMatch(sql, /\b(update|delete from|insert into)\s+public\.fin\b/i);
});
