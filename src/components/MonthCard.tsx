import { formatCurrency, MONTH_KEYS, PaymentCategory, PaymentStatus, ExpenseType, EXPENSE_TYPES } from '@/types/finance';
import { useFinancialData } from '@/hooks/useFinancialData';
import { Check, Clock, AlertCircle, Trash2, DollarSign, X } from 'lucide-react';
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
  exempt: { icon: Check, label: 'Isento', className: 'bg-muted text-muted-foreground border-border' },
};

export function MonthCard({ monthKey, monthName, finance }: MonthCardProps) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payValue, setPayValue] = useState('');
  const [editingPaidId, setEditingPaidId] = useState<string | null>(null);
  const [editPaidValue, setEditPaidValue] = useState('');
  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [incomeValue, setIncomeValue] = useState('');

  const handlePay = (expenseId: string) => {
    setEditingPaidId(null);
    setPayingId(expenseId);
    setPayValue('');
  };

  const handlePayConfirm = (expenseId: string) => {
    const num = parseFloat(payValue.replace(',', '.'));
    if (!isNaN(num) && num >= 0) {
      finance.payExpense(expenseId, monthKey, num);
    }
    setPayingId(null);
  };

  const handlePayCancel = () => {
    setPayingId(null);
  };

  const handleEditPaidStart = (expenseId: string, currentAmount: number) => {
    setPayingId(null);
    setEditingPaidId(expenseId);
    setEditPaidValue(currentAmount > 0 ? String(currentAmount).replace('.', ',') : '0');
  };

  const handleEditPaidConfirm = (expenseId: string) => {
    const normalized = editPaidValue.trim();
    if (!normalized) {
      finance.updateExpenseAmount(expenseId, monthKey, 0);
      finance.updateExpenseStatus(expenseId, monthKey, 'unpaid');
      setEditingPaidId(null);
      return;
    }

    const num = parseFloat(normalized.replace(',', '.'));

    if (Number.isFinite(num) && num >= 0) {
      finance.payExpense(expenseId, monthKey, num);
      setEditingPaidId(null);
      return;
    }

    setEditingPaidId(null);
  };

  const handleEditPaidCancel = () => {
    setEditingPaidId(null);
  };

  const handleIncomeEditStart = (incomeId: string, currentAmount: number) => {
    setPayingId(null);
    setEditingPaidId(null);
    setEditingIncomeId(incomeId);
    setIncomeValue(currentAmount > 0 ? String(currentAmount).replace('.', ',') : '');
  };

  const handleIncomeEditConfirm = (incomeId: string) => {
    const normalized = incomeValue.trim();
    const num = normalized ? parseFloat(normalized.replace(',', '.')) : 0;
    finance.updateIncomeAmount(incomeId, monthKey, Number.isFinite(num) && num > 0 ? num : 0);
    setEditingIncomeId(null);
  };

  const handleIncomeEditCancel = () => {
    setEditingIncomeId(null);
  };

  const paymentLabels: Record<PaymentCategory, string> = {
    BOLETOS: '📄 Boletos',
    PIX: '⚡ PIX',
    DEBITO: '🏧 Débito',
    CARTAO_CREDITO: '💳 Cartão',
    OUTROS: '📋 Outros',
  };

  const sectionLabels: Record<ExpenseType, string> = {
    fixed: '📌 Despesas Fixas',
    variable: '🔄 Despesas Variáveis',
  };

  const totalIncome = finance.getTotalIncome(monthKey);

  return (
    <div className="space-y-4">
      {/* Receitas */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-success/5 flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-success">💰 Receitas — {monthName}</h3>
          <span className="text-xs font-semibold text-success">
            {totalIncome > 0 ? formatCurrency(totalIncome) : ''}
          </span>
        </div>
        <div className="divide-y divide-border">
          {finance.data.incomes.map(income => {
            const amount = income.amounts[monthKey] || 0;
            const isEditingIncome = editingIncomeId === income.id;
            const monthIndex = MONTH_KEYS.indexOf(monthKey);
            const prevMonthKey = monthIndex > 0 ? MONTH_KEYS[monthIndex - 1] : null;
            const prevAmount = prevMonthKey ? (income.amounts[prevMonthKey] || 0) : 0;
            return (
              <div
                key={income.id}
                className="flex items-center justify-between px-4 py-3"
                onDoubleClick={() => {
                  if (!isEditingIncome) handleIncomeEditStart(income.id, amount);
                }}
              >
                <span className="text-sm font-medium">{income.name}</span>
                <div className="flex items-center gap-2">
                  {isEditingIncome ? (
                    <div className="flex items-center gap-1">
                      <Input
                        value={incomeValue}
                        onChange={e => setIncomeValue(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleIncomeEditConfirm(income.id);
                          if (e.key === 'Escape') handleIncomeEditCancel();
                        }}
                        placeholder="Valor"
                        className="w-28 h-7 text-sm text-right"
                        autoFocus
                      />
                      <Button size="sm" className="h-7 px-2" onClick={() => handleIncomeEditConfirm(income.id)}>
                        <Check className="w-3 h-3" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handleIncomeEditCancel}>
                        <X className="w-3 h-3" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm font-semibold text-success">
                        {amount > 0 ? formatCurrency(amount) : '—'}
                      </span>
                      {amount <= 0 && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-success/30 text-success hover:bg-success hover:text-success-foreground"
                            onClick={() => handleIncomeEditStart(income.id, amount)}
                          >
                            Adicionar
                          </Button>
                          {prevMonthKey && prevAmount > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs text-muted-foreground"
                              onClick={() => finance.updateIncomeAmount(income.id, monthKey, prevAmount)}
                            >
                              Repetir mês anterior
                            </Button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Despesas por tipo (Fixa / Variável) */}
      {EXPENSE_TYPES.map(type => {
        const expenses = finance.data.expenses.filter(e => e.type === type);
        if (expenses.length === 0) return null;

        const sectionTotal = expenses.reduce((sum, e) => sum + (e.amounts[monthKey] || 0), 0);

        return (
          <div key={type} className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm">{sectionLabels[type]}</h3>
              <span className="text-xs font-semibold text-muted-foreground">
                {sectionTotal > 0 ? formatCurrency(sectionTotal) : ''}
              </span>
            </div>
            <div className="divide-y divide-border">
              {expenses.map(expense => {
                const amount = expense.amounts[monthKey] || 0;
                const status = expense.status[monthKey] || 'unpaid';
                const config = statusConfig[status];
                const StatusIcon = config.icon;
                const isPaying = payingId === expense.id;
                const isEditingPaid = editingPaidId === expense.id;
                const isPaid = status === 'paid' || status === 'exempt';

                return (
                  <div
                    key={expense.id}
                    className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors"
                    onDoubleClick={() => {
                      if (isPaid && !isPaying && !isEditingPaid) handleEditPaidStart(expense.id, amount);
                    }}
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${config.className}`}>
                        <StatusIcon className="w-3 h-3" />
                        {config.label}
                      </div>
                      <span className="text-sm truncate">{expense.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                        {paymentLabels[expense.category]}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isPaying || isEditingPaid ? (
                        <div className="flex items-center gap-1">
                          <Input
                            value={isPaying ? payValue : editPaidValue}
                            onChange={e => (isPaying ? setPayValue(e.target.value) : setEditPaidValue(e.target.value))}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                if (isPaying) handlePayConfirm(expense.id);
                                else handleEditPaidConfirm(expense.id);
                              }
                              if (e.key === 'Escape') {
                                if (isPaying) handlePayCancel();
                                else handleEditPaidCancel();
                              }
                            }}
                            placeholder={isPaying ? "Valor pago" : "Editar valor"}
                            className="w-28 h-7 text-sm text-right"
                            autoFocus
                          />
                          <Button
                            size="sm"
                            className="h-7 px-2"
                            onClick={() => (isPaying ? handlePayConfirm(expense.id) : handleEditPaidConfirm(expense.id))}
                          >
                            <Check className="w-3 h-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            onClick={() => (isPaying ? handlePayCancel() : handleEditPaidCancel())}
                          >
                            <X className="w-3 h-3" />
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
