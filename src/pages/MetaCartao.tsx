import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, CreditCard, Pencil, Plus, Upload, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatCurrency } from '@/types/finance';
import { useCartaoData } from '@/hooks/useCartaoData';
import { lerExtratoDoPdf, type ContaExtratoLancamento } from '@/lib/extrato';
import { cn } from '@/lib/utils';
import {
  DIA_FECHAMENTO,
  MESES,
  MESES_LONGO,
  cicloDaFatura,
  corProgresso,
  faturaKey,
  formataCurto,
  parseValor,
  type CartaoNovoLancamento,
} from '@/lib/cartao';

// Janela de exibição dos lançamentos do extrato de saldo, em dias.
const DIAS_EXTRATO = 35;

function GraficoMeses({
  porMes,
  ano,
  sel,
  onSelect,
}: {
  porMes: Record<string, number>;
  ano: number;
  sel: string;
  onSelect: (k: string) => void;
}) {
  const meses = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(ano, i, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { k, m: i, v: porMes[k] || 0, atual: k === sel };
  });
  const max = Math.max(...meses.map(x => x.v), 1);
  const W = 360;
  const base = 160;
  const top = 22;
  const h = base - top;
  const slot = W / 12;
  const bw = slot * 0.62;

  return (
    <svg
      className="w-full h-auto"
      viewBox="0 0 360 190"
      role="img"
      aria-label="Gráfico de barras com o total gasto em cada mês"
    >
      <line x1={0} x2={W} y1={base} y2={base} stroke="hsl(var(--border))" strokeWidth={1} />
      {meses.map((x, i) => {
        const bh = x.v > 0 ? Math.max((h * x.v) / max, 2) : 0;
        const cx = i * slot + slot / 2;
        return (
          <g key={x.k}>
            <rect
              x={i * slot}
              y={0}
              width={slot}
              height={base + 22}
              fill="transparent"
              className="cursor-pointer"
              onClick={() => onSelect(x.k)}
            />
            {bh > 0 && (
              <rect
                x={cx - bw / 2}
                y={base - bh}
                width={bw}
                height={bh}
                rx={3}
                fill={x.atual ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'}
                fillOpacity={x.atual ? 1 : 0.35}
              />
            )}
            <text
              x={cx}
              y={base + 16}
              textAnchor="middle"
              fontSize={10}
              fill="hsl(var(--muted-foreground))"
              fontWeight={x.atual ? 600 : 400}
            >
              {MESES[x.m]}
            </text>
            {bh > 0 && (
              <text
                x={Math.min(Math.max(cx, 16), W - 16)}
                y={base - bh - 6}
                textAnchor="middle"
                fontSize={8}
                fill="hsl(var(--foreground))"
                fontWeight={600}
              >
                {formataCurto(x.v)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const MetaCartao = () => {
  const { lancamentos, metas, saldo, extrato, isLoading, add, remove, removeGrupo, setMeta, setSaldoValue, importarExtrato, removeExtrato } = useCartaoData();

  const [viewKey, setViewKey] = useState<string | null>(null);
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [parcelas, setParcelas] = useState('1');
  const [metaInput, setMetaInput] = useState('');
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [listaAberta, setListaAberta] = useState(false);
  const [extratoAberto, setExtratoAberto] = useState(false);
  const [compraAberta, setCompraAberta] = useState(false);
  const [extratoDialogoAberto, setExtratoDialogoAberto] = useState(false);
  const [metaAberta, setMetaAberta] = useState(false);
  const [lendoExtrato, setLendoExtrato] = useState(false);
  const [erroExtrato, setErroExtrato] = useState<string | null>(null);
  const [avisoExtrato, setAvisoExtrato] = useState<string | null>(null);
  const metaInputRef = useRef<HTMLInputElement>(null);
  const arquivoExtratoRef = useRef<HTMLInputElement>(null);

  const hoje = new Date();
  const chave = viewKey ?? faturaKey(hoje);
  const [ano, mes] = chave.split('-').map(Number);

  const porMes = useMemo(() => {
    const acc: Record<string, number> = {};
    lancamentos.forEach(l => {
      const k = faturaKey(new Date(l.criado_em));
      acc[k] = (acc[k] || 0) + l.valor;
    });
    return acc;
  }, [lancamentos]);

  const doMes = useMemo(
    () =>
      lancamentos
        .filter(l => faturaKey(new Date(l.criado_em)) === chave)
        .sort((a, b) => new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime()),
    [lancamentos, chave],
  );

  // Exibimos apenas os lançamentos dos últimos 35 dias, a contar da data atual.
  const extratoVisivel = useMemo(() => {
    const agora = new Date();
    const limite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - DIAS_EXTRATO);
    const limiteKey = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, '0')}-${String(limite.getDate()).padStart(2, '0')}`;
    return extrato.filter(e => e.data >= limiteKey);
  }, [extrato]);

  // Lançamentos visíveis do extrato agrupados por mês (mês mais recente primeiro).
  const extratoPorMes = useMemo(() => {
    const grupos = new Map<string, ContaExtratoLancamento[]>();
    extratoVisivel.forEach(e => {
      const mesKey = e.data.slice(0, 7);
      const lista = grupos.get(mesKey) ?? [];
      lista.push(e);
      grupos.set(mesKey, lista);
    });

    return [...grupos.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([mesKey, itens]) => {
        const ordenados = [...itens].sort((a, b) => b.data.localeCompare(a.data));
        const [ano, mes] = mesKey.split('-').map(Number);
        return {
          mesKey,
          rotulo: `${MESES_LONGO[mes - 1]} de ${ano}`,
          itens: ordenados,
          gastos: ordenados.filter(i => i.valor < 0).reduce((s, i) => s + Math.abs(i.valor), 0),
        };
      });
  }, [extratoVisivel]);

  const total = porMes[chave] || 0;
  const meta = metas[chave] || 0;
  const ciclo = cicloDaFatura(chave);
  // Período de compras que forma a fatura, em formato curto para caber no card.
  const periodo =
    DIA_FECHAMENTO > 1
      ? `${ciclo.diaIni} ${MESES[ciclo.mesIni - 1]} – ${ciclo.diaFim} ${MESES[ciclo.mesFim - 1]}`
      : `1 – ${ciclo.diaFim} ${MESES[ciclo.mesFim - 1]}`;

  useEffect(() => {
    if (document.activeElement !== metaInputRef.current) {
      setMetaInput(meta > 0 ? meta.toFixed(2).replace('.', ',') : '');
    }
  }, [chave, meta]);

  const shift = (n: number) => {
    const d = new Date(ano, mes - 1 + n, 1);
    setViewKey(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setConfirmando(null);
  };

  const parcelasNum = Math.min(Math.max(parseInt(parcelas, 10) || 1, 1), 48);
  const valorNum = parseValor(valor);
  const parcInfo =
    parcelasNum <= 1
      ? 'Compra à vista. Para parcelar, informe o valor de cada parcela.'
      : valorNum > 0
        ? `${parcelasNum}x de ${formatCurrency(valorNum)} = ${formatCurrency(valorNum * parcelasNum)}, uma por mês`
        : `${parcelasNum} parcelas: informe o valor de cada uma`;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = parseValor(valor);
    if (!(v > 0)) return;

    const cicloAtual = cicloDaFatura(chave);
    const agora = new Date();
    let base =
      faturaKey(agora) === chave
        ? new Date(agora)
        : new Date(cicloAtual.anoIni, cicloAtual.mesIni - 1, cicloAtual.diaIni, agora.getHours(), agora.getMinutes(), agora.getSeconds());
    if (faturaKey(base) !== chave) {
      base = new Date(cicloAtual.anoIni, cicloAtual.mesIni - 1, cicloAtual.diaIni, 12, 0, 0);
    }

    const grupo = parcelasNum > 1 ? 'g' + Date.now().toString(36) : undefined;
    const itens: CartaoNovoLancamento[] = [];
    for (let i = 0; i < parcelasNum; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() + i, 1, base.getHours(), base.getMinutes(), base.getSeconds());
      d.setDate(Math.min(base.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
      const it: CartaoNovoLancamento = {
        valor: v,
        descricao: descricao.trim() || null,
        criado_em: d.toISOString(),
      };
      if (parcelasNum > 1) {
        it.parcela = `${i + 1}/${parcelasNum}`;
        it.grupo = grupo;
      }
      itens.push(it);
    }

    await add(itens);
    setValor('');
    setDescricao('');
    setParcelas('1');
  };

  const handleMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = parseValor(metaInput);
    if (!(v > 0)) return;
    await setMeta(chave, v);
    setMetaAberta(false);
  };

  // Lê o PDF do extrato (IA), grava os gastos do mês corrente e atualiza o saldo.
  const handleArquivoExtrato = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;

    setErroExtrato(null);
    setAvisoExtrato(null);
    setLendoExtrato(true);
    try {
      const lido = await lerExtratoDoPdf(arquivo);

      if (lido.lancamentos.length === 0) {
        setErroExtrato('Não encontrei lançamentos neste extrato.');
        return;
      }

      await importarExtrato(
        lido.lancamentos.map(l => ({ data: l.data, descricao: l.descricao, valor: l.valor, tipo: l.tipo })),
      );

      let mensagem = `${lido.lancamentos.length} lançamentos importados.`;
      if (lido.saldo_final != null) {
        await setSaldoValue(lido.saldo_final);
        mensagem += ` Saldo atualizado para ${formatCurrency(lido.saldo_final)}.`;
      } else {
        mensagem += ' O extrato não trouxe o saldo final, então o saldo não foi alterado.';
      }

      setAvisoExtrato(mensagem);
      setExtratoAberto(true);
    } catch (erro) {
      setErroExtrato(erro instanceof Error ? erro.message : 'Não foi possível ler o extrato.');
    } finally {
      setLendoExtrato(false);
    }
  };

  const confirmarAcao = async (key: string, acao: () => Promise<void>) => {
    if (confirmando === key) {
      setConfirmando(null);
      await acao();
      return;
    }
    setConfirmando(key);
    setTimeout(() => setConfirmando(c => (c === key ? null : c)), 4000);
  };

  if (isLoading) {
    return <div className="min-h-screen bg-background" />;
  }

  const pct = meta > 0 ? total / meta : 0;

  return (
    <div className="min-h-screen bg-background">
      <main className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <header>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 sm:p-4 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CreditCard className="w-3.5 h-3.5 shrink-0 text-destructive" />
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Fatura do cartão
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCompraAberta(true)}
                  aria-label="Lançar compra no cartão"
                  title="Lançar compra"
                  className="shrink-0 rounded-md p-1 text-destructive transition-colors hover:bg-destructive/10"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 text-[clamp(0.9rem,4.3vw,1.5rem)] font-bold font-display tabular-nums whitespace-nowrap leading-none text-destructive">
                {formatCurrency(total)}
              </div>
              <div className="mt-1 truncate text-[10px] tabular-nums text-muted-foreground">{periodo}</div>
            </div>

            <div
              className={cn(
                'rounded-xl border p-3 sm:p-4 min-w-0',
                saldo == null
                  ? 'border-border bg-card'
                  : saldo < 0
                    ? 'border-destructive/20 bg-destructive/5'
                    : 'border-success/20 bg-success/5',
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Wallet
                    className={cn(
                      'w-3.5 h-3.5 shrink-0',
                      saldo == null ? 'text-muted-foreground' : saldo < 0 ? 'text-destructive' : 'text-success',
                    )}
                  />
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Saldo em conta
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExtratoDialogoAberto(true)}
                  aria-label="Importar extrato"
                  title="Importar extrato"
                  className={cn(
                    'shrink-0 rounded-md p-1 transition-colors hover:bg-foreground/5',
                    saldo == null ? 'text-muted-foreground' : saldo < 0 ? 'text-destructive' : 'text-success',
                  )}
                >
                  <Upload className="w-4 h-4" />
                </button>
              </div>
              <div
                className={cn(
                  'mt-2 text-[clamp(0.9rem,4.3vw,1.5rem)] font-bold font-display tabular-nums whitespace-nowrap leading-none',
                  saldo == null ? 'text-muted-foreground' : saldo < 0 ? 'text-destructive' : 'text-success',
                )}
              >
                {saldo != null ? formatCurrency(saldo) : '—'}
              </div>
            </div>
          </div>
        </header>

        <Dialog open={extratoDialogoAberto} onOpenChange={setExtratoDialogoAberto}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Saldo em conta corrente</DialogTitle>
            </DialogHeader>

          <div className="space-y-3">
            <Button
              type="button"
              variant="outline"
              className="w-full gap-1.5"
              disabled={lendoExtrato}
              onClick={() => arquivoExtratoRef.current?.click()}
            >
              <Upload className="w-4 h-4" />
              {lendoExtrato ? 'Lendo o extrato…' : 'Importar extrato'}
            </Button>
            <input
              ref={arquivoExtratoRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={handleArquivoExtrato}
            />

            {erroExtrato && <p className="text-xs text-destructive">{erroExtrato}</p>}
            {avisoExtrato && <p className="text-xs text-success">{avisoExtrato}</p>}

            <div className="space-y-1">
              <button
                type="button"
                aria-expanded={extratoAberto}
                onClick={() => setExtratoAberto(a => !a)}
                className="flex w-full items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
              >
                <span className="flex items-center gap-1.5">
                  <ChevronDown className={cn('w-4 h-4 transition-transform', extratoAberto && 'rotate-180')} />
                  Gastos do extrato
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                    {extratoVisivel.length}
                  </span>
                </span>
                <span className="text-[11px] font-medium normal-case tracking-normal">
                  {extratoAberto ? 'Ocultar' : 'Mostrar'}
                </span>
              </button>

              {extratoAberto &&
                (extratoPorMes.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-2">
                    {extrato.length === 0
                      ? 'Nenhum gasto importado. Use "Importar extrato" para trazer os lançamentos do PDF.'
                      : `Nenhum gasto nos últimos ${DIAS_EXTRATO} dias.`}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {extratoPorMes.map(grupo => (
                      <div key={grupo.mesKey} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {grupo.rotulo}
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                            {formatCurrency(grupo.gastos)}
                          </span>
                        </div>
                        <ul className="divide-y divide-border">
                          {grupo.itens.map(l => {
                            const [a, m, d] = l.data.split('-');
                            return (
                              <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <span className="font-semibold break-words">{l.descricao}</span>
                                  <span className="text-xs text-muted-foreground tabular-nums">
                                    {d}/{m}/{a}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={cn(
                                      'font-semibold tabular-nums',
                                      l.valor < 0 ? 'text-destructive' : 'text-success',
                                    )}
                                  >
                                    {formatCurrency(l.valor)}
                                  </span>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className={confirmando === `e:${l.id}` ? 'border-destructive text-destructive' : ''}
                                    onClick={() => confirmarAcao(`e:${l.id}`, () => removeExtrato(l.id))}
                                  >
                                    {confirmando === `e:${l.id}` ? 'Confirmar?' : 'Excluir'}
                                  </Button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                ))}
            </div>
          </div>
          </DialogContent>
        </Dialog>

        <Dialog open={compraAberta} onOpenChange={setCompraAberta}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Nova compra no cartão</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdd} className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">R$</span>
              <Input
                value={valor}
                onChange={e => setValor(e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                aria-label="Valor da compra"
                className="pl-10 text-base tabular-nums"
              />
            </div>
            <Button type="submit" className="gap-1.5">
              <Plus className="w-4 h-4" />
              Adicionar
            </Button>
          </div>
          <Input
            value={descricao}
            onChange={e => setDescricao(e.target.value)}
            placeholder="Identificação (ex.: Mercado, Farmácia)"
            aria-label="Identificação da compra"
            maxLength={60}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground" htmlFor="parcelas">
              Parcelas
            </label>
            <Input
              id="parcelas"
              value={parcelas}
              onChange={e => setParcelas(e.target.value)}
              inputMode="numeric"
              aria-label="Número de parcelas"
              className="w-20 text-center"
            />
            <span className="text-xs text-muted-foreground tabular-nums">{parcInfo}</span>
          </div>

          <div className="border-t border-border pt-3 space-y-1">
            <button
              type="button"
              aria-expanded={listaAberta}
              onClick={() => setListaAberta(a => !a)}
              className="flex w-full items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="flex items-center gap-1.5">
                <ChevronDown className={cn('w-4 h-4 transition-transform', listaAberta && 'rotate-180')} />
                Lançamentos do mês
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
                  {doMes.length}
                </span>
              </span>
              <span className="text-[11px] font-medium normal-case tracking-normal">
                {listaAberta ? 'Ocultar' : 'Mostrar'}
              </span>
            </button>

            {listaAberta &&
              (doMes.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">Nenhuma compra lançada neste mês.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {doMes.map(l => {
                    const d = new Date(l.criado_em);
                    const dia = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
                    const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    const grupo = l.grupo;
                    return (
                      <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          {l.descricao && <span className="font-semibold break-words">{l.descricao}</span>}
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {dia} · {hora}
                            {l.parcela ? ` · parcela ${l.parcela}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums">{formatCurrency(l.valor)}</span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={confirmando === String(l.id) ? 'border-destructive text-destructive' : ''}
                            onClick={() => confirmarAcao(String(l.id), () => remove(l.id))}
                          >
                            {confirmando === String(l.id) ? 'Confirmar?' : 'Excluir'}
                          </Button>
                          {grupo && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className={confirmando === `g:${grupo}` ? 'border-destructive text-destructive' : ''}
                              onClick={() => confirmarAcao(`g:${grupo}`, () => removeGrupo(grupo))}
                            >
                              {confirmando === `g:${grupo}` ? 'Confirmar?' : 'Todas'}
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ))}
          </div>
            </form>
          </DialogContent>
        </Dialog>

        <section className="bg-card rounded-xl border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Meta do mês</span>
            <div className="flex items-center gap-1.5">
              <span className="text-lg font-bold font-display tabular-nums">{meta > 0 ? `${Math.round(pct * 100)}%` : '0%'}</span>
              <button
                type="button"
                onClick={() => setMetaAberta(true)}
                aria-label="Editar meta do mês"
                title="Editar meta"
                className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-foreground/5"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div
            className="h-4 rounded-full bg-muted border border-border overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={meta > 0 ? Math.round(Math.min(pct, 1) * 100) : 0}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: meta > 0 ? `${Math.min(pct, 1) * 100}%` : '0%', backgroundColor: corProgresso(pct) }}
            />
          </div>
          <div className="text-xs tabular-nums">
            {meta > 0 ? (
              total > meta ? (
                <span className="text-destructive font-semibold">Meta ultrapassada em {formatCurrency(total - meta)}</span>
              ) : (
                <span className="text-muted-foreground">
                  Restam {formatCurrency(meta - total)} de {formatCurrency(meta)}
                </span>
              )
            ) : (
              <span className="text-muted-foreground">Defina uma meta para acompanhar.</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={() => shift(-1)}
              aria-label="Mês anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {MESES_LONGO[mes - 1]}
              {ano !== hoje.getFullYear() ? ` ${ano}` : ''}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={() => shift(1)}
              aria-label="Próximo mês"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </section>

        <Dialog open={metaAberta} onOpenChange={setMetaAberta}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Meta do mês</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleMeta} className="flex gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">R$</span>
                <Input
                  ref={metaInputRef}
                  value={metaInput}
                  onChange={e => setMetaInput(e.target.value)}
                  inputMode="decimal"
                  placeholder="Meta de gastos"
                  aria-label="Meta de gastos do mês"
                  className="pl-10 tabular-nums"
                  autoFocus
                />
              </div>
              <Button type="submit" variant="outline">
                Salvar
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        <section className="bg-card rounded-xl border border-border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shift(-12)} aria-label="Ano anterior">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Gasto por mês em <span className="tabular-nums">{ano}</span>
            </span>
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shift(12)} aria-label="Próximo ano">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <GraficoMeses porMes={porMes} ano={ano} sel={chave} onSelect={setViewKey} />
        </section>

      </main>
    </div>
  );
};

export default MetaCartao;
