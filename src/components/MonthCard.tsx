import { formatCurrency, CATEGORIES, PaymentCategory, PaymentStatus } from '@/types/finance';
import { useFinancialData } from '@/hooks/useFinancialData';
import { Check, Clock, AlertCircle, Trash2, DollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useState } from 'react';

interface MonthCardProps {
  monthKey: string;
  monthName: string;
  finance: ReturnType<typeof useFinancialData>;
}

const statusConfig: Record<PaymentStatus, { icon: React.ElementType; label: string; className: string }> = {
  paid: { icon: Check, label: 'Pago', className: 'bg-paid/15 text-paid border-paid/30' },
  pending: { icon: Clock, label: 'Pendente', className: 'bg-pending/15 text-pending border-pending/30' },
  unpaid: { icon: AlertCircle, label: 'A pagar', className: 'bg-unpaid/15 text-unpaid border-unpaid/30' },
};

export function MonthCard({ monthKey, monthName, finance }: MonthCardProps) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payValue, setPayValue] = useState('');

  const handlePay = (expenseId: string) => {
    setPayingId(expenseId);
    setPayValue('');
  };

  const handlePayConfirm = (expenseId: string) => {
    const num = parseFloat(payValue.replace(',', '.'));
    if (!isNaN(num) && num > 0) {
      finance.payExpense(expenseId, monthKey, num);
    }
    setPayingId(null);
  };

  const handlePayCancel = () => {
    setPayingId(null);
  };

  const categoryLabels: Record<PaymentCategory, string> = {
    BOLETOS: '📄 Boletos',
    PIX: '⚡ PIX',
    OUTROS: '📋 Outros',
  };

  return (
    <div className="space-y-4">
      {/* Receitas */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-success/5">
          <h3 className="font-display font-semibold text-sm text-success">💰 Receitas — {monthName}</h3>
        </div>
        <div className="divide-y divide-border">
          {finance.data.incomes.map(income => {
            const amount = income.amounts[monthKey] || 0;
            return (
              <div key={income.id} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-medium">{income.name}</span>
                <span className="text-sm font-semibold text-success">
                  {amount > 0 ? formatCurrency(amount) : '—'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Despesas por categoria */}
      {CATEGORIES.map(category => {
        // Show all fixed expenses + temporary with amounts for this month
        const expenses = finance.data.expenses.filter(e =>
          e.category === category && (e.type === 'fixed' || (e.amounts[monthKey] && e.amounts[monthKey] > 0))
        );
        if (expenses.length === 0) return null;

        const categoryTotal = expenses.reduce((sum, e) => sum + (e.amounts[monthKey] || 0), 0);

        return (
          <div key={category} className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm">{categoryLabels[category]}</h3>
              <span className="text-xs font-semibold text-muted-foreground">
                {categoryTotal > 0 ? formatCurrency(categoryTotal) : ''}
              </span>
            </div>
            <div className="divide-y divide-border">
              {expenses.map(expense => {
                const amount = expense.amounts[monthKey] || 0;
                const status = expense.status[monthKey] || 'unpaid';
                const config = statusConfig[status];
                const StatusIcon = config.icon;
                const isPaying = payingId === expense.id;
                const isPaid = status === 'paid';

                return (
                  <div key={expense.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${config.className}`}>
                        <StatusIcon className="w-3 h-3" />
                        {config.label}
                      </div>
                      <span className="text-sm truncate">{expense.name}</span>
                      {expense.type === 'temporary' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">temp</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {isPaying ? (
                        <div className="flex items-center gap-1">
                          <Input
                            value={payValue}
                            onChange={e => setPayValue(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') handlePayConfirm(expense.id);
                              if (e.key === 'Escape') handlePayCancel();
                            }}
                            placeholder="Valor pago"
                            className="w-28 h-7 text-sm text-right"
                            autoFocus
                          />
                          <Button size="sm" className="h-7 px-2" onClick={() => handlePayConfirm(expense.id)}>
                            <Check className="w-3 h-3" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handlePayCancel}>
                            ✕
                          </Button>
                        </div>
                      ) : (
                        <>
                          {isPaid && amount > 0 ? (
                            <span className="text-sm font-semibold text-paid">{formatCurrency(amount)}</span>
                          ) : amount > 0 ? (
                            <span className="text-sm font-semibold text-muted-foreground">{formatCurrency(amount)}</span>
                          ) : null}
                          {!isPaid && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground"
                              onClick={() => handlePay(expense.id)}
                            >
                              <DollarSign className="w-3 h-3" />
                              Pagar
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
