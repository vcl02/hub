'use strict';

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: { fetch: fetchComTeto },
});

const tamanhoPagina = 20;

const campos =
  'id,content_type,title,category_id,summary,keywords,created_at,status,error_message';

async function consultar(pedido) {
  const { data, error } = await pedido;

  if (error) throw error;

  return data;
}

function listarConteudos(termo, categoria, inicio) {
  let pedido = sb.from('knowledge_contents').select(campos).eq('user_id', DONO);

  if (termo.trim())
    pedido = pedido.textSearch('search', termo.trim(), {
      config: 'portuguese',
      type: 'websearch',
    });

  if (categoria) pedido = pedido.eq('category_id', categoria);

  return consultar(
    pedido
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(inicio, inicio + tamanhoPagina)
  );
}

async function lerConteudo(id) {
  const ler = (colunas) =>
    consultar(
      sb
        .from('knowledge_contents')
        .select(colunas)
        .eq('user_id', DONO)
        .eq('id', id)
        .single()
    );

  const detalhes = campos + ',original_url,transcription';

  try {
    return await ler(detalhes + ',extracted_text');
  } catch (erro) {
    // Antes da migration 01 a coluna nova ainda não existe. Vídeos continuam acessíveis.
    if (erro.code !== '42703') throw erro;

    return ler(detalhes);
  }
}

function apagarConteudo(id) {
  return consultar(
    sb
      .from('knowledge_contents')
      .delete()
      .eq('user_id', DONO)
      .eq('id', id)
      .select('id')
      .single()
  );
}
