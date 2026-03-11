import { MONTH_KEYS, MONTHS, formatCurrency } from '@/types/finance';
import { useFinancialData } from '@/hooks/useFinancialData';
import { MonthCard } from '@/components/MonthCard';
import { SummaryCards } from '@/components/SummaryCards';
import { AddExpenseDialog } from '@/components/AddExpenseDialog';
import { useState } from 'react';
import { Wallet } from 'lucide-react';

const Index = () => {
  const finance = useFinancialData();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return MONTH_KEYS[now.getMonth()];
  });

  const selectedMonthIndex = MONTH_KEYS.indexOf(selectedMonth);
  const monthName = MONTHS[selectedMonthIndex];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <Wallet className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-display">Controle de Gastos</h1>
              <p className="text-xs text-muted-foreground">{finance.data.year}</p>
            </div>
          </div>
          <AddExpenseDialog
            onAddExpense={finance.addExpense}
            onAddIncome={finance.addIncome}
          />
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Month selector */}
        <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-hide">
          {MONTH_KEYS.map((key, i) => {
            const hasExpenses = finance.data.expenses.some(e => e.amounts[key] > 0);
            const unpaid = finance.getUnpaidExpenses(key);
            return (
              <button
                key={key}
                onClick={() => setSelectedMonth(key)}
                className={`
                  px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all
                  ${selectedMonth === key
                    ? 'bg-primary text-primary-foreground shadow-md'
                    : hasExpenses
                      ? 'bg-card text-foreground hover:bg-secondary border border-border'
                      : 'bg-muted text-muted-foreground hover:bg-secondary'
                  }
                `}
              >
                {MONTHS[i].substring(0, 3)}
                {unpaid.length > 0 && selectedMonth !== key && (
                  <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold rounded-full bg-unpaid text-destructive-foreground">
                    {unpaid.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Summary */}
        <SummaryCards
          monthKey={selectedMonth}
          monthName={monthName}
          finance={finance}
        />

        {/* Expense details */}
        <MonthCard
          monthKey={selectedMonth}
          monthName={monthName}
          finance={finance}
        />
      </main>
    </div>
  );
};

export default Index;
