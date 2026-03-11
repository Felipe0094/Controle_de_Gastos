import { useState } from 'react';
import { useFinancialData } from '@/hooks/useFinancialData';
import { PaymentCategory, CATEGORIES, ExpenseType } from '@/types/finance';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Wallet } from 'lucide-react';

const categoryLabels: Record<PaymentCategory, string> = {
  BOLETOS: '📄 Boletos',
  PIX: '⚡ PIX',
  OUTROS: '📋 Outros',
};

const ManageExpenses = () => {
  const finance = useFinancialData();
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<PaymentCategory>('BOLETOS');
  const [newType, setNewType] = useState<ExpenseType>('fixed');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<PaymentCategory>('BOLETOS');
  const [editType, setEditType] = useState<ExpenseType>('fixed');

  // Income state
  const [newIncomeName, setNewIncomeName] = useState('');

  const handleAdd = () => {
    if (!newName.trim()) return;
    finance.addExpense(newName.trim(), newCategory, newType);
    setNewName('');
  };

  const handleAddIncome = () => {
    if (!newIncomeName.trim()) return;
    finance.addIncome(newIncomeName.trim());
    setNewIncomeName('');
  };

  const handleEditStart = (expense: { id: string; name: string; category: PaymentCategory; type: ExpenseType }) => {
    setEditingId(expense.id);
    setEditName(expense.name);
    setEditCategory(expense.category);
    setEditType(expense.type);
  };

  const handleEditSave = () => {
    if (editingId && editName.trim()) {
      finance.updateExpense(editingId, editName.trim(), editCategory, editType);
    }
    setEditingId(null);
  };

  const fixedExpenses = finance.data.expenses.filter(e => e.type === 'fixed');
  const temporaryExpenses = finance.data.expenses.filter(e => e.type === 'temporary');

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
              <p className="text-xs text-muted-foreground">Adicione, edite ou remova despesas e receitas</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Add new */}
        <div className="bg-card rounded-xl border border-border p-4 space-y-4">
          <h2 className="font-display font-semibold text-sm">Adicionar nova despesa</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-1">
              <Label className="text-xs">Nome</Label>
              <Input
                placeholder="Ex: Conta de água"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAdd()}
              />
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
        </div>

        {/* Add income */}
        <div className="bg-card rounded-xl border border-border p-4 space-y-4">
          <h2 className="font-display font-semibold text-sm text-success">Adicionar nova receita</h2>
          <div className="flex gap-3">
            <Input
              placeholder="Ex: Salário"
              value={newIncomeName}
              onChange={e => setNewIncomeName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddIncome()}
              className="flex-1"
            />
            <Button onClick={handleAddIncome} className="gap-1.5">
              <Plus className="w-4 h-4
