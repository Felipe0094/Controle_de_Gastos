import { formatCurrency, CATEGORIES, PaymentCategory, PaymentStatus, MONTH_KEYS } from '@/types/finance';
import { useFinancialData } from '@/hooks/useFinancialData';
import { Check, Clock, AlertCircle, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useState } from 'react';

interface MonthCardProps {
  monthKey: string;
  monthName: string;
  finance: ReturnType<typeof useFinancialData>;
}

const statusConfig: Record<PaymentStatus, { icon: React.ElementType; label: string; className: string; next: PaymentStatus }> = {
  paid: { icon: Check, label: 'Pago', className: 'bg-paid/15 text-paid border-paid/30', next: 'unpaid' },
  pending: { icon: Clock, label: 'Pendente', className: 'bg-pending/15 text-pending border-pending/30', next: 'paid' },
  unpaid: { icon: AlertCircle, label: 'Não pago', className: 'bg-unpaid/15 text-unpaid border-unpaid/30', next: 'pending' },
};

export function MonthCard({ monthKey, monthName, finance }: MonthCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const handleStatusToggle = (expenseId: string) => {
    const expense = finance.data.expenses.find(e => e.id === expenseId);
    if (!expense) return;
    const currentStatus = expense.status[monthKey] || 'unpaid';
    finance.updateExpenseStatus(expenseId, monthKey, statusConfig[currentStatus].next);
  };

  const handleAmountEdit = (expenseId: string, currentAmount: number) => {
    setEditingId(expenseId);
    setEditValue(currentAmount.toString());
  };

  const handleAmountSave = (expenseId: string) => {
    const num = parseFloat(editValue.replace(',', '.'));
    if (!isNaN(num)) {
      finance.updateExpenseAmount(expenseId, monthKey, num);
    }
    setEditingId(null);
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
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-success">
                    {amount > 0 ? formatCurrency(amount) : '—'}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => finance.removeIncome(income.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Despesas por categoria */}
      {CATEGORIES.map(category => {
        const expenses = finance.data.expenses.filter(e => e.category === category);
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

                if (amount === 0 && !editingId) return (
                  <div key={expense.id} className="flex items-center justify-between px-4 py-2.5 opacity-40">
                    <span className="text-sm">{expense.name}</span>
                    <span className="text-xs text-muted-foreground">—</span>
                  </div>
                );

                return (
                  <div key={expense.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <button
                        onClick={() => handleStatusToggle(expense.id)}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-all ${config.className}`}
                      >
                        <StatusIcon className="w-3 h-3" />
                        {config.label}
                      </button>
                      <span className="text-sm truncate">{expense.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {editingId === expense.id ? (
                        <Input
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          onBlur={() => handleAmountSave(expense.id)}
                          onKeyDown={e => e.key === 'Enter' && handleAmountSave(expense.id)}
                          className="w-28 h-7 text-sm text-right"
                          autoFocus
                        />
                      ) : (
                        <button
                          onClick={() => handleAmountEdit(expense.id, amount)}
                          className="text-sm font-semibold hover:text-primary transition-colors"
                        >
                          {formatCurrency(amount)}
                        </button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-destructive"
                        onClick={() => finance.removeExpense(expense.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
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
