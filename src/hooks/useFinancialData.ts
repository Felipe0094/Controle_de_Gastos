import { useState, useCallback, useEffect } from 'react';
import { FinancialData, IncomeSource, Expense, PaymentStatus, generateId, MONTH_KEYS, PaymentCategory, ExpenseType } from '@/types/finance';

const STORAGE_KEY = 'expense-tracker-data';

function getDefaultData(): FinancialData {
  return {
    year: new Date().getFullYear(),
    incomes: [
      { id: generateId(), name: 'Felipe', amounts: { jan: 17000 } },
      { id: generateId(), name: 'Gabriela', amounts: { jan: 4000 } },
      { id: generateId(), name: 'Corretora', amounts: { jan: 2980 } },
    ],
    expenses: [
      { id: generateId(), name: 'Condomínio', category: 'BOLETOS', type: 'fixed', amounts: { jan: 1882.61, fev: 2140.47, mar: 2039.02 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'IPTU', category: 'BOLETOS', type: 'fixed', amounts: { fev: 713.23, mar: 713.23 }, status: { fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'Escola - Ana Laura', category: 'BOLETOS', type: 'fixed', amounts: { mar: 1615.27 }, status: { mar: 'paid' } },
      { id: generateId(), name: 'Escola - Artur', category: 'BOLETOS', type: 'fixed', amounts: { mar: 1768.26 }, status: { mar: 'paid' } },
      { id: generateId(), name: 'Luz', category: 'BOLETOS', type: 'fixed', amounts: { jan: 950.45, fev: 656.51 }, status: { jan: 'paid', fev: 'paid' } },
      { id: generateId(), name: 'Gás', category: 'BOLETOS', type: 'fixed', amounts: { jan: 336.58, fev: 236.02, mar: 336.31 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'PredialNet', category: 'BOLETOS', type: 'fixed', amounts: { jan: 124.90, fev: 124.90, mar: 124.90 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'Consórcio', category: 'BOLETOS', type: 'fixed', amounts: { jan: 981.43, fev: 981.43, mar: 980.76 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'Celular Gabi', category: 'BOLETOS', type: 'fixed', amounts: { jan: 65.40 }, status: { jan: 'paid' } },
      { id: generateId(), name: 'Celular Felipe', category: 'BOLETOS', type: 'fixed', amounts: { jan: 60.67, fev: 60.71 }, status: { jan: 'paid', fev: 'paid' } },
      { id: generateId(), name: 'Jaqueline', category: 'PIX', type: 'fixed', amounts: { jan: 290, fev: 140.60, mar: 520.60 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'Plano de Saúde', category: 'PIX', type: 'fixed', amounts: { jan: 1769.01, fev: 1769.01, mar: 1769.01 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'TV', category: 'PIX', type: 'fixed', amounts: { jan: 95, fev: 95, mar: 95 }, status: { jan: 'paid', fev: 'paid', mar: 'paid' } },
      { id: generateId(), name: 'Cross-fit', category: 'PIX', type: 'fixed', amounts: { jan: 450, fev: 450 }, status: { jan: 'paid', fev: 'paid' } },
      { id: generateId(), name: 'Jiu-jitsu Artur', category: 'PIX', type: 'fixed', amounts: { jan: 260, fev: 290 }, status: { jan: 'paid', fev: 'paid' } },
      { id: generateId(), name: 'Apartamento', category: 'OUTROS', type: 'fixed', amounts: { jan: 2324.46 }, status: { jan: 'paid' } },
      { id: generateId(), name: 'Cartão de Crédito', category: 'OUTROS', type: 'fixed', amounts: { jan: 7714.49 }, status: { jan: 'paid' } },
    ],
  };
}

function migrateData(data: FinancialData): FinancialData {
  return {
    ...data,
    expenses: data.expenses.map(e => ({
      ...e,
      type: e.type || 'fixed',
    })),
  };
}

function loadData(): FinancialData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return migrateData(JSON.parse(stored));
  } catch {}
  return getDefaultData();
}

export function useFinancialData() {
  const [data, setData] = useState<FinancialData>(loadData);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const updateExpenseStatus = useCallback((expenseId: string, monthKey: string, status: PaymentStatus) => {
    setData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e =>
        e.id === expenseId ? { ...e, status: { ...e.status, [monthKey]: status } } : e
      ),
    }));
  }, []);

  const updateExpenseAmount = useCallback((expenseId: string, monthKey: string, amount: number) => {
    setData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e =>
        e.id === expenseId ? { ...e, amounts: { ...e.amounts, [monthKey]: amount } } : e
      ),
    }));
  }, []);

  const payExpense = useCallback((expenseId: string, monthKey: string, amount: number) => {
    setData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e =>
        e.id === expenseId
          ? { ...e, amounts: { ...e.amounts, [monthKey]: amount }, status: { ...e.status, [monthKey]: 'paid' as PaymentStatus } }
          : e
      ),
    }));
  }, []);

  const updateIncomeAmount = useCallback((incomeId: string, monthKey: string, amount: number) => {
    setData(prev => ({
      ...prev,
      incomes: prev.incomes.map(i =>
        i.id === incomeId ? { ...i, amounts: { ...i.amounts, [monthKey]: amount } } : i
      ),
    }));
  }, []);

  const addExpense = useCallback((name: string, category: PaymentCategory, type: ExpenseType = 'fixed') => {
    setData(prev => ({
      ...prev,
      expenses: [...prev.expenses, { id: generateId(), name, category, type, amounts: {}, status: {} }],
    }));
  }, []);

  const updateExpense = useCallback((id: string, name: string, category: PaymentCategory, type: ExpenseType) => {
    setData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e =>
        e.id === id ? { ...e, name, category, type } : e
      ),
    }));
  }, []);

  const addIncome = useCallback((name: string) => {
    setData(prev => ({
      ...prev,
      incomes: [...prev.incomes, { id: generateId(), name, amounts: {} }],
    }));
  }, []);

  const removeExpense = useCallback((id: string) => {
    setData(prev => ({ ...prev, expenses: prev.expenses.filter(e => e.id !== id) }));
  }, []);

  const removeIncome = useCallback((id: string) => {
    setData(prev => ({ ...prev, incomes: prev.incomes.filter(i => i.id !== id) }));
  }, []);

  const getTotalIncome = useCallback((monthKey: string) => {
    return data.incomes.reduce((sum, i) => sum + (i.amounts[monthKey] || 0), 0);
  }, [data.incomes]);

  const getTotalExpenses = useCallback((monthKey: string) => {
    return data.expenses.reduce((sum, e) => sum + (e.amounts[monthKey] || 0), 0);
  }, [data.expenses]);

  const getBalance = useCallback((monthKey: string) => {
    return getTotalIncome(monthKey) - getTotalExpenses(monthKey);
  }, [getTotalIncome, getTotalExpenses]);

  const getUnpaidExpenses = useCallback((monthKey: string) => {
    return data.expenses.filter(e => {
      // Fixed expenses are always "unpaid" if no status set for the month
      if (e.type === 'fixed') {
        const status = e.status[monthKey];
        return status !== 'paid';
      }
      const amount = e.amounts[monthKey];
      const status = e.status[monthKey];
      return amount && amount > 0 && status !== 'paid';
    });
  }, [data.expenses]);

  const resetData = useCallback(() => {
    setData(getDefaultData());
  }, []);

  return {
    data,
    updateExpenseStatus,
    updateExpenseAmount,
    updateIncomeAmount,
    addExpense,
    updateExpense,
    addIncome,
    removeExpense,
    removeIncome,
    getTotalIncome,
    getTotalExpenses,
    getBalance,
    getUnpaidExpenses,
    payExpense,
    resetData,
  };
}
