import { useState } from 'react';
import { useFinancialData } from '@/hooks/useFinancialData';
import { Expense, MonthKey, MONTH_KEYS, MONTHS, PaymentCategory, CATEGORIES, ExpenseType } from '@/types/finance';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Plus, Pencil, Trash2, Check, X, Wallet, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const categoryLabels: Record<PaymentCategory, string> = {
  BOLETOS: '📄 Boletos',
  PIX: '⚡ PIX',
  DEBITO: '🏧 Débito',
  CARTAO_CREDITO: '💳 Cartão de Crédito',
  OUTROS: '📋 Outros',
};

const ManageExpenses = () => {
  const finance = useFinancialData();
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<PaymentCategory>('BOLETOS');
  const [newType, setNewType] = useState<ExpenseType>('fixed');
  const [newStartMonthKey, setNewStartMonthKey] = useState<MonthKey>('jan');
  const [newDurationMonths, setNewDurationMonths] = useState('1');
  const [newTargetYear, setNewTargetYear] = useState(() => String(finance.data.year));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<PaymentCategory>('BOLETOS');
  const [editType, setEditType] = useState<ExpenseType>('fixed');
  const [editStartMonthKey, setEditStartMonthKey] = useState<MonthKey>('jan');
  const [editDurationMonths, setEditDurationMonths] = useState('1');
  const [newIncomeName, setNewIncomeName] = useState('');

  if (finance.isLoading) {
    return <div className="min-h-screen bg-background" />;
  }

  const handleAdd = () => {
    if (!newName.trim()) return;
    if (newType === 'temporary') {
      const parsedMonths = parseInt(newDurationMonths, 10);
      if (!Number.isFinite(parsedMonths)) return;
      const parsedYear = parseInt(newTargetYear, 10);
      if (!Number.isFinite(parsedYear)) return;
      const months = Math.min(12, Math.max(1, parsedMonths));
      finance.addExpense(newName.trim(), newCategory, newType, { startMonthKey: newStartMonthKey, months }, parsedYear);
    } else {
      finance.addExpense(newName.trim(), newCategory, newType);
    }
    setNewName('');
  };

  const handleAddIncome = () => {
    if (!newIncomeName.trim()) return;
    finance.addIncome(newIncomeName.trim());
    setNewIncomeName('');
  };

  const handleEditStart = (expense: Expense) => {
    setEditingId(expense.id);
    setEditName(expense.name);
    setEditCategory(expense.category);
    setEditType(expense.type);

    if (expense.type === 'temporary') {
      if (expense.schedule) {
        setEditStartMonthKey(expense.schedule.startMonthKey);
        setEditDurationMonths(String(expense.schedule.months));
        return;
      }

      const activeMonthIndexes = MONTH_KEYS.map((k, i) => {
        const amount = expense.amounts[k] || 0;
        const status = expense.status[k];
        return amount > 0 || status ? i : -1;
      }).filter(i => i >= 0);

      const startIndex = activeMonthIndexes[0] ?? 0;
      const endIndex = activeMonthIndexes[activeMonthIndexes.length - 1] ?? startIndex;
      setEditStartMonthKey(MONTH_KEYS[startIndex] as MonthKey);
      setEditDurationMonths(String(endIndex - startIndex + 1));
      return;
    }

    setEditStartMonthKey('jan');
    setEditDurationMonths('12');
  };

  const handleEditSave = () => {
    if (editingId && editName.trim()) {
      if (editType === 'temporary') {
        const parsedMonths = parseInt(editDurationMonths, 10);
        if (!Number.isFinite(parsedMonths)) return;
        const months = Math.min(12, Math.max(1, parsedMonths));
        finance.updateExpense(editingId, editName.trim(), editCategory, editType, { startMonthKey: editStartMonthKey, months });
      } else {
        finance.updateExpense(editingId, editName.trim(), editCategory, editType);
      }
    }
    setEditingId(null);
  };

  const fixedExpenses = finance.data.expenses.filter(e => e.type === 'fixed');
  const temporaryExpenses = finance.data.expenses.filter(e => e.type === 'temporary');

  const renderExpenseList = (items: typeof finance.data.expenses) => {
    if (items.length === 0) {
      return (
        <p className="text-sm text-muted-foreground text-center py-8">
          Nenhuma despesa cadastrada.
        </p>
      );
    }

    return CATEGORIES.map(cat => {
      const catItems = items.filter(e => e.category === cat);
      if (catItems.length === 0) return null;
      return (
        <div key={cat} className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="px-4 py-2.5 border-b border-border bg-muted/30">
            <h3 className="text-xs font-semibold text-muted-foreground">{categoryLabels[cat]}</h3>
          </div>
          <div className="divide-y divide-border">
            {catItems.map(expense => (
              <div key={expense.id} className="flex items-center justify-between px-4 py-2.5">
                {editingId === expense.id ? (
                  <div className="flex items-center gap-2 flex-1 flex-wrap">
                    <Input
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      className="h-7 text-sm flex-1 min-w-[120px]"
                      autoFocus
                    />
                    <Select value={editCategory} onValueChange={v => setEditCategory(v as PaymentCategory)}>
                      <SelectTrigger className="h-7 w-28 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map(c => (
                          <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={editType} onValueChange={v => setEditType(v as ExpenseType)}>
                      <SelectTrigger className="h-7 w-28 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fixed">Fixa</SelectItem>
                        <SelectItem value="temporary">Temporária</SelectItem>
                      </SelectContent>
                    </Select>
                    {editType === 'temporary' && (
                      <>
                        <Select value={editStartMonthKey} onValueChange={v => setEditStartMonthKey(v as MonthKey)}>
                          <SelectTrigger className="h-7 w-28 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {MONTH_KEYS.map((k, i) => (
                              <SelectItem key={k} value={k}>{MONTHS[i]}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          value={editDurationMonths}
                          onChange={e => setEditDurationMonths(e.target.value)}
                          className="h-7 w-20 text-xs"
                          inputMode="numeric"
                          placeholder="Meses"
                        />
                      </>
                    )}
                    <Button size="icon" className="h-7 w-7" onClick={handleEditSave}>
                      <Check className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(null)}>
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <span className="text-sm">{expense.name}</span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => handleEditStart(expense)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => finance.removeExpense(expense.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
          <Link to="/">
            <Button variant="ghost" size="icon" className="shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <Wallet className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-display">Gerenciar Despesas</h1>
              <div className="flex items-center gap-2">
                <p className="text-xs text-muted-foreground">Adicione, edite ou remova despesas e receitas</p>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => finance.setYear(finance.data.year - 1)}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Select value={String(finance.data.year)} onValueChange={v => finance.setYear(parseInt(v, 10))}>
                    <SelectTrigger className="h-7 w-[92px] text-xs">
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
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => finance.setYear(finance.data.year + 1)}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Add expense */}
        <div className="bg-card rounded-xl border border-border p-4 space-y-4">
          <h2 className="font-display font-semibold text-sm">Adicionar nova despesa</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-1">
              <Label className="text-xs">Nome</Label>
              <Input placeholder="Ex: Conta de água" value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAdd()} />
            </div>
            <div>
              <Label className="text-xs">Categoria</Label>
              <Select value={newCategory} onValueChange={v => setNewCategory(v as PaymentCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => (
                    <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Tipo</Label>
              <Select value={newType} onValueChange={v => setNewType(v as ExpenseType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">Fixa</SelectItem>
                  <SelectItem value="temporary">Temporária</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={handleAdd} className="w-full gap-1.5">
                <Plus className="w-4 h-4" /> Adicionar
              </Button>
            </div>
          </div>
          {newType === 'temporary' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">Mês inicial</Label>
                <Select value={newStartMonthKey} onValueChange={v => setNewStartMonthKey(v as MonthKey)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTH_KEYS.map((k, i) => (
                      <SelectItem key={k} value={k}>{MONTHS[i]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Ano</Label>
                <Input
                  value={newTargetYear}
                  onChange={e => setNewTargetYear(e.target.value)}
                  inputMode="numeric"
                  placeholder="Ex: 2026"
                />
              </div>
              <div>
                <Label className="text-xs">Duração (meses)</Label>
                <Input
                  value={newDurationMonths}
                  onChange={e => setNewDurationMonths(e.target.value)}
                  inputMode="numeric"
                  placeholder="Ex: 3"
                />
              </div>
            </div>
          )}
        </div>

        {/* Add income */}
        <div className="bg-card rounded-xl border border-border p-4 space-y-4">
          <h2 className="font-display font-semibold text-sm text-success">Adicionar nova receita</h2>
          <div className="flex gap-3">
            <Input placeholder="Ex: Salário" value={newIncomeName} onChange={e => setNewIncomeName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddIncome()} className="flex-1" />
            <Button onClick={handleAddIncome} className="gap-1.5">
              <Plus className="w-4 h-4" /> Adicionar
            </Button>
          </div>
          <div className="divide-y divide-border">
            {finance.data.incomes.map(income => (
              <div key={income.id} className="flex items-center justify-between py-2">
                <span className="text-sm font-medium">{income.name}</span>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => finance.removeIncome(income.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Expense tabs */}
        <Tabs defaultValue="fixed">
          <TabsList className="w-full">
            <TabsTrigger value="fixed" className="flex-1">Despesas Fixas ({fixedExpenses.length})</TabsTrigger>
            <TabsTrigger value="temporary" className="flex-1">Temporárias ({temporaryExpenses.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="fixed" className="space-y-3 mt-4">
            {renderExpenseList(fixedExpenses)}
          </TabsContent>
          <TabsContent value="temporary" className="space-y-3 mt-4">
            {renderExpenseList(temporaryExpenses)}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default ManageExpenses;
