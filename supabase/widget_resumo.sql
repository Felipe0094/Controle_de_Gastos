-- ============================================================================
-- Resumo para o widget da tela inicial do Android (saldo + fatura atual).
--
-- Rode este script no SQL Editor do Supabase (projeto wehxklmujkjwhcaofesd).
-- Devolve, numa única chamada, o saldo da conta e o total da fatura do mês de
-- vencimento corrente, já com a regra de fechamento (dia 28) aplicada.
--
-- O widget do Android chama esta função via REST:
--   POST {url}/rest/v1/rpc/widget_resumo   (header: apikey <anon>)
-- ============================================================================

-- Chave "AAAA-MM" da fatura a que uma data pertence (mês do vencimento).
-- Fechamento no dia 28: a fatura de dezembro reúne as compras de 28/out a 27/nov.
-- Mesma regra de src/lib/cartao.ts (faturaKey).
create or replace function public.fatura_chave(ts timestamptz)
returns text
language sql
immutable
as $$
  select to_char(
    date_trunc('month', ts)
      + make_interval(months => case when extract(day from ts) >= 28 then 2 else 1 end),
    'YYYY-MM'
  );
$$;

create or replace function public.widget_resumo()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with atual as (select public.fatura_chave(now()) as chave)
  select json_build_object(
    'saldo', (select valor from public.cartao_saldo where id = 1),
    'fatura', coalesce((
      select sum(valor) from public.cartao_lancamentos
      where public.fatura_chave(criado_em) = (select chave from atual)
    ), 0),
    'fatura_mes', (select chave from atual)
  );
$$;

grant execute on function public.widget_resumo() to anon, authenticated;
