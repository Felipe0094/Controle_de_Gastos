import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency } from '@/types/finance';
import { useCartaoData } from '@/hooks/useCartaoData';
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
  const { lancamentos, metas, saldo, isLoading, add, remove, removeGrupo, setMeta, setSaldoValue } = useCartaoData();

  const [viewKey, setViewKey] = useState<string | null>(null);
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [parcelas, setParcelas] = useState('1');
  const [metaInput, setMetaInput] = useState('');
  const [saldoInput, setSaldoInput] = useState('');
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const metaInputRef = useRef<HTMLInputElement>(null);
  const saldoInputRef = useRef<HTMLInputElement>(null);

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

  const total = porMes[chave] || 0;
  const meta = metas[chave] || 0;
  const ciclo = cicloDaFatura(chave);
  const periodo =
    DIA_FECHAMENTO > 1
      ? `De ${ciclo.diaIni} de ${MESES_LONGO[ciclo.mesIni - 1]} a ${ciclo.diaFim} de ${MESES_LONGO[ciclo.mesFim - 1]}`
      : `De 1 a ${ciclo.diaFim} de ${MESES_LONGO[ciclo.mesFim - 1]}`;

  useEffect(() => {
    if (document.activeElement !== metaInputRef.current) {
      setMetaInput(meta > 0 ? meta.toFixed(2).replace('.', ',') : '');
    }
  }, [chave, meta]);

  useEffect(() => {
    if (document.activeElement !== saldoInputRef.current) {
      setSaldoInput(saldo != null ? saldo.toFixed(2).replace('.', ',') : '');
    }
  }, [saldo]);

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
    metaInputRef.current?.blur();
  };

  const handleSaldo = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = parseValor(saldoInput);
    if (!isFinite(v) || v < 0) return;
    await setSaldoValue(v);
    saldoInputRef.current?.blur();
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
        <header className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="Mês anterior">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Fatura de {MESES_LONGO[mes - 1]}
              {ano !== hoje.getFullYear() ? ` ${ano}` : ''}
            </span>
            <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="Próximo mês">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fatura do cartão</span>
              <div className="text-4xl sm:text-5xl font-bold font-display tabular-nums text-destructive">
                {formatCurrency(total)}
              </div>
            </div>
            <div className="space-y-1 text-right">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saldo em conta</span>
              <div
                className={cn(
                  'text-4xl sm:text-5xl font-bold font-display tabular-nums',
                  saldo == null ? 'text-muted-foreground' : saldo < 0 ? 'text-destructive' : 'text-success',
                )}
              >
                {saldo != null ? formatCurrency(saldo) : '—'}
              </div>
            </div>
          </div>
          <div className="text-sm text-muted-foreground">{periodo}</div>
        </header>

        <section className="bg-card rounded-xl border border-border p-4 space-y-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Atualizar saldo em conta corrente
          </span>
          <form onSubmit={handleSaldo} className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">R$</span>
              <Input
                ref={saldoInputRef}
                value={saldoInput}
                onChange={e => setSaldoInput(e.target.value)}
                inputMode="decimal"
                placeholder="Saldo atual"
                aria-label="Saldo em conta corrente"
                className="pl-10 tabular-nums"
              />
            </div>
            <Button type="submit" variant="outline">
              Salvar
            </Button>
          </form>
        </section>

        <form onSubmit={handleAdd} className="bg-card rounded-xl border border-border p-4 space-y-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nova compra no cartão de crédito</span>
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
        </form>

        <section className="bg-card rounded-xl border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Meta do mês</span>
            <span className="text-lg font-bold font-display tabular-nums">{meta > 0 ? `${Math.round(pct * 100)}%` : '0%'}</span>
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
              />
            </div>
            <Button type="submit" variant="outline">
              Salvar
            </Button>
          </form>
        </section>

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

        <section className="bg-card rounded-xl border border-border p-4 space-y-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Lançamentos do mês</span>
          {doMes.length === 0 ? (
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
                        variant="outline"
                        size="sm"
                        className={confirmando === String(l.id) ? 'border-destructive text-destructive' : ''}
                        onClick={() => confirmarAcao(String(l.id), () => remove(l.id))}
                      >
                        {confirmando === String(l.id) ? 'Confirmar?' : 'Excluir'}
                      </Button>
                      {grupo && (
                        <Button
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
          )}
        </section>
      </main>
    </div>
  );
};

export default MetaCartao;
