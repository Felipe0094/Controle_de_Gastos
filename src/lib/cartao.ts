// Regras de negócio do cartão de crédito (ambiente "Meta Cartão").
// A fatura é identificada pelo mês do seu VENCIMENTO e fecha no dia definido abaixo.
// Com DIA_FECHAMENTO = 28, a "Fatura de dezembro" agrupa as compras de 28/out a 27/nov.
// Use 1 para agrupar pelo mês calendário (1 a 30/31).
export const DIA_FECHAMENTO = 28;

export interface CartaoLancamento {
  id: string | number;
  descricao: string | null;
  valor: number;
  criado_em: string;
  parcela: string | null;
  grupo: string | null;
}

export interface CartaoNovoLancamento {
  valor: number;
  descricao: string | null;
  criado_em: string;
  parcela?: string;
  grupo?: string;
}

export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const MESES_LONGO = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

// Chave "AAAA-MM" da fatura à qual uma data pertence (pelo mês do vencimento).
export function faturaKey(date: Date): string {
  let y = date.getFullYear();
  let m = date.getMonth();
  if (DIA_FECHAMENTO > 1 && date.getDate() >= DIA_FECHAMENTO) {
    m++;
    if (m > 11) { m = 0; y++; }
  }
  m++;
  if (m > 11) { m -= 12; y++; } // vencimento = ciclo + 1 mês
  return y + '-' + String(m + 1).padStart(2, '0');
}

// Intervalo de compras que forma a fatura. Ex.: "2025-12" -> 28/out a 27/nov.
export function cicloDaFatura(chave: string) {
  const [anoF, mesF] = chave.split('-').map(Number);
  let mesFim = mesF - 1;
  let anoFim = anoF; // mês do fechamento = vencimento - 1
  if (mesFim < 1) { mesFim = 12; anoFim = anoF - 1; }
  if (DIA_FECHAMENTO > 1) {
    let mesIni = mesFim - 1;
    let anoIni = anoFim;
    if (mesIni < 1) { mesIni = 12; anoIni = anoFim - 1; }
    return { anoIni, mesIni, diaIni: DIA_FECHAMENTO, anoFim, mesFim, diaFim: DIA_FECHAMENTO - 1 };
  }
  return { anoIni: anoFim, mesIni: mesFim, diaIni: 1, anoFim, mesFim, diaFim: new Date(anoFim, mesFim, 0).getDate() };
}

export function parseValor(s: string): number {
  let str = String(s).trim().replace(/\s/g, '').replace(/^R\$/i, '');
  if (!str) return NaN;
  if (str.includes(',')) str = str.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(str);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// verde (0%) > amarelo (60%) > vermelho (100%)
export function corProgresso(p: number): string {
  const clamped = Math.min(Math.max(p, 0), 1);
  const h = clamped <= 0.6 ? 140 - 92 * (clamped / 0.6) : 48 - 48 * ((clamped - 0.6) / 0.4);
  return 'hsl(' + h.toFixed(0) + ' 72% 42%)';
}

// rótulo curto para caber sobre a barra: 970 -> "970" · 1.240 -> "1,2 mil" · 12.400 -> "12 mil"
export function formataCurto(v: number): string {
  if (v >= 1000000) return (v / 1000000).toFixed(1).replace('.', ',') + ' mi';
  if (v >= 10000) return Math.round(v / 1000) + ' mil';
  if (v >= 1000) return (v / 1000).toFixed(1).replace('.', ',') + ' mil';
  return String(Math.round(v));
}
