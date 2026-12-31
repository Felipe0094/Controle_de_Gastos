import { useCallback, useEffect, useState } from 'react';
import { supabaseCartao } from '@/lib/supabase';
import type { CartaoLancamento, CartaoNovoLancamento } from '@/lib/cartao';
import type { ContaExtratoLancamento, ContaNovoExtrato } from '@/lib/extrato';

// Camada de dados do ambiente "Meta Cartão" (tabelas cartao_lancamentos / cartao_metas).
// Acesso aberto via chave anon (sem login), com atualização em tempo real.
// Usa o cliente `supabaseCartao`, que ignora a sessão do Controle de Gastos:
// as tabelas do cartão liberam acesso para o papel `anon` (não para `authenticated`).
export function useCartaoData() {
  const [lancamentos, setLancamentos] = useState<CartaoLancamento[]>([]);
  const [metas, setMetas] = useState<Record<string, number>>({});
  const [saldo, setSaldo] = useState<number | null>(null);
  const [extrato, setExtrato] = useState<ContaExtratoLancamento[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    if (!supabaseCartao) {
      setIsLoading(false);
      return;
    }

    const [lancs, metasRes, saldoRes, extratoRes] = await Promise.all([
      supabaseCartao.from('cartao_lancamentos').select('id,descricao,valor,criado_em,parcela,grupo'),
      supabaseCartao.from('cartao_metas').select('mes,valor'),
      supabaseCartao.from('cartao_saldo').select('valor').eq('id', 1).maybeSingle(),
      supabaseCartao.from('conta_extrato').select('id,data,descricao,valor,tipo').order('data', { ascending: false }),
    ]);

    if (lancs.data) {
      setLancamentos(lancs.data.map(r => ({ ...r, valor: Number(r.valor) })) as CartaoLancamento[]);
    }
    if (metasRes.data) {
      const m: Record<string, number> = {};
      metasRes.data.forEach(r => { m[r.mes] = Number(r.valor); });
      setMetas(m);
    }
    if (saldoRes.data) setSaldo(Number(saldoRes.data.valor));
    if (extratoRes.data) {
      setExtrato(extratoRes.data.map(r => ({ ...r, valor: Number(r.valor) })) as ContaExtratoLancamento[]);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!supabaseCartao) {
      setIsLoading(false);
      return;
    }

    load();
    const channel = supabaseCartao
      .channel('cartao')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cartao_lancamentos' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cartao_metas' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cartao_saldo' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conta_extrato' }, () => load())
      .subscribe();

    return () => {
      supabaseCartao?.removeChannel(channel);
    };
  }, [load]);

  const add = useCallback(async (itens: CartaoNovoLancamento[]) => {
    if (!supabaseCartao) return;
    const rows = itens.map(i => ({
      descricao: i.descricao ?? null,
      valor: i.valor,
      criado_em: i.criado_em,
      parcela: i.parcela ?? null,
      grupo: i.grupo ?? null,
    }));
    await supabaseCartao.from('cartao_lancamentos').insert(rows);
    await load();
  }, [load]);

  const remove = useCallback(async (id: string | number) => {
    if (!supabaseCartao) return;
    await supabaseCartao.from('cartao_lancamentos').delete().eq('id', id);
    await load();
  }, [load]);

  const removeGrupo = useCallback(async (grupo: string) => {
    if (!supabaseCartao) return;
    await supabaseCartao.from('cartao_lancamentos').delete().eq('grupo', grupo);
    await load();
  }, [load]);

  const setMeta = useCallback(async (mes: string, valor: number) => {
    if (!supabaseCartao) return;
    await supabaseCartao
      .from('cartao_metas')
      .upsert({ mes, valor, atualizado_em: new Date().toISOString() }, { onConflict: 'mes' });
    await load();
  }, [load]);

  // Saldo da conta corrente: valor único informativo, sem histórico.
  // Mantém sempre a mesma linha (id = 1) e apenas sobrescreve o valor.
  const setSaldoValue = useCallback(async (valor: number) => {
    if (!supabaseCartao) return;
    await supabaseCartao
      .from('cartao_saldo')
      .upsert({ id: 1, valor, atualizado_em: new Date().toISOString() }, { onConflict: 'id' });
    await load();
  }, [load]);

  // Importa os lançamentos de um mês, substituindo o que já existia nesse mês.
  // Assim, reimportar o mesmo extrato não duplica os gastos.
  const importarExtrato = useCallback(async (mes: string, itens: ContaNovoExtrato[]) => {
    if (!supabaseCartao) return;
    const [ano, m] = mes.split('-').map(Number);
    const ultimoDia = new Date(ano, m, 0).getDate();
    await supabaseCartao
      .from('conta_extrato')
      .delete()
      .gte('data', `${mes}-01`)
      .lte('data', `${mes}-${String(ultimoDia).padStart(2, '0')}`);

    if (itens.length) {
      await supabaseCartao.from('conta_extrato').insert(itens);
    }
    await load();
  }, [load]);

  const removeExtrato = useCallback(async (id: string | number) => {
    if (!supabaseCartao) return;
    await supabaseCartao.from('conta_extrato').delete().eq('id', id);
    await load();
  }, [load]);

  return { lancamentos, metas, saldo, extrato, isLoading, add, remove, removeGrupo, setMeta, setSaldoValue, importarExtrato, removeExtrato };
}
