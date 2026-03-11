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
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className={`w-8 h-8 rounded-lg ${card.bg} flex items-center justify-center`}>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <span className="text-xs font-medium text-muted-foreground">{card.label}</span>
            </div>
            <p className={`text-lg font-bold font-display ${card.color}`}>
              {formatCurrency(card.value)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
