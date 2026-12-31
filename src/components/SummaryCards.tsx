import { formatCurrency } from '@/types/finance';
import { useFinancialData } from '@/hooks/useFinancialData';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';

interface SummaryCardsProps {
  monthKey: string;
  monthName: string;
  finance: ReturnType<typeof useFinancialData>;
}

export function SummaryCards({ monthKey, monthName, finance }: SummaryCardsProps) {
  const totalIncome = finance.getTotalIncome(monthKey);
  const totalExpenses = finance.getTotalExpenses(monthKey);
  const balance = finance.getBalance(monthKey);

  const cards = [
    {
      label: 'Receita',
      value: totalIncome,
      icon: TrendingUp,
      color: 'text-success',
      bg: 'bg-success/10',
    },
    {
      label: 'Despesas',
      value: totalExpenses,
      icon: TrendingDown,
      color: 'text-destructive',
      bg: 'bg-destructive/10',
    },
    {
      label: 'Saldo',
      value: balance,
      icon: Wallet,
      color: balance >= 0 ? 'text-success' : 'text-destructive',
      bg: balance >= 0 ? 'bg-success/10' : 'bg-destructive/10',
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="bg-card rounded-xl border border-border p-2.5 sm:p-4 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5 sm:mb-2">
              <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg ${card.bg} flex items-center justify-center shrink-0`}>
                <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${card.color}`} />
              </div>
              <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                {card.label}
              </span>
            </div>
            {/* Fonte fluida: cabe "R$ 25.023,75" na mesma linha mesmo em telas estreitas. */}
            <p
              className={`text-[clamp(0.75rem,3.5vw,1.125rem)] font-bold font-display tabular-nums whitespace-nowrap ${card.color}`}
            >
              {formatCurrency(card.value)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
