import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { PaymentCategory, CATEGORIES } from '@/types/finance';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface AddExpenseDialogProps {
  onAddExpense: (name: string, category: PaymentCategory) => void;
  onAddIncome: (name: string) => void;
}

export function AddExpenseDialog({ onAddExpense, onAddIncome }: AddExpenseDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PaymentCategory>('BOLETOS');

  const categoryLabels: Record<PaymentCategory, string> = {
    BOLETOS: 'Boletos',
    PIX: 'PIX',
    DEBITO: 'Débito',
    CARTAO_CREDITO: 'Cartão de Crédito',
    OUTROS: 'Outros',
  };

  const handleAddExpense = () => {
    if (!name.trim()) return;
    onAddExpense(name.trim(), category);
    setName('');
    setOpen(false);
  };

  const handleAddIncome = () => {
    if (!name.trim()) return;
    onAddIncome(name.trim());
    setName('');
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <Plus className="w-4 h-4" />
          Adicionar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">Adicionar item</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="expense" className="w-full">
          <TabsList className="w-full">
            <TabsTrigger value="expense" className="flex-1">Despesa</TabsTrigger>
            <TabsTrigger value="income" className="flex-1">Receita</TabsTrigger>
          </TabsList>
          <TabsContent value="expense" className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                placeholder="Ex: Conta de água"
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddExpense()}
              />
            </div>
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={category} onValueChange={v => setCategory(v as PaymentCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => (
                    <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleAddExpense} className="w-full">Adicionar despesa</Button>
          </TabsContent>
          <TabsContent value="income" className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                placeholder="Ex: Salário"
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddIncome()}
              />
            </div>
            <Button onClick={handleAddIncome} className="w-full">Adicionar receita</Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
