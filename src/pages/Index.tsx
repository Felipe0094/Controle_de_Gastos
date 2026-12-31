import { MONTH_KEYS, MONTHS } from '@/types/finance';
import { useFinancialData } from '@/hooks/useFinancialData';
import { MonthCard } from '@/components/MonthCard';
import { SummaryCards } from '@/components/SummaryCards';
import AssistenteIA from '@/components/AssistenteIA';
import { useState } from 'react';
import { Wallet, Settings, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const Index = () => {
  const finance = useFinancialData();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return MONTH_KEYS[now.getMonth()];
  });

  if (finance.isLoading) {
    return <div className="min-h-screen bg-background" />;
  }

  const selectedMonthIndex = MONTH_KEYS.indexOf(selectedMonth);
  const monthName = MONTHS[selectedMonthIndex];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <Wallet className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-1.5 py-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground"
                  onClick={() => finance.setYear(finance.data.year - 1)}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-[11px] font-semibold text-primary px-1">Ano</span>
                <Select value={String(finance.data.year)} onValueChange={v => finance.setYear(parseInt(v, 10))}>
                  <SelectTrigger className="h-8 w-[112px] text-sm font-semibold border-primary/30">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {finance.availableYears.map(y => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground"
                  onClick={() => finance.setYear(finance.data.year + 1)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
                <h1 className="text-xl font-bold font-display">Controle de Gastos</h1>
              </div>
            </div>
          </div>
          <Link to="/planejamento/despesas">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Settings className="w-4 h-4" />
              Gerenciar
            </Button>
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Month selector */}
        <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-hide">
          {MONTH_KEYS.map((key, i) => {
            const unpaid = finance.getUnpaidExpenses(key);
            return (
              <button
                key={key}
                onClick={() => setSelectedMonth(key)}
                className={`
                  px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all
                  ${selectedMonth === key
                    ? 'bg-primary text-primary-foreground shadow-md'
                    : 'bg-card text-foreground hover:bg-secondary border border-border'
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

        <SummaryCards monthKey={selectedMonth} monthName={monthName} finance={finance} />
        <AssistenteIA />
        <MonthCard key={`${finance.data.year}-${selectedMonth}`} monthKey={selectedMonth} monthName={monthName} finance={finance} />
      </main>
    </div>
  );
};

export default Index;
