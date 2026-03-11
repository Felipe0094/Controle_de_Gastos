export type PaymentStatus = 'paid' | 'unpaid' | 'pending' | 'exempt';

export type PaymentCategory = 'BOLETOS' | 'PIX' | 'DEBITO' | 'CARTAO_CREDITO' | 'OUTROS';

export type ExpenseType = 'fixed' | 'temporary';

export type MonthKey = 'jan' | 'fev' | 'mar' | 'abr' | 'mai' | 'jun' | 'jul' | 'ago' | 'set' | 'out' | 'nov' | 'dez';

export interface IncomeSource {
  id: string;
  name: string;
  amounts: Record<string, number>; // month key -> amount
}

export interface ExpenseSchedule {
  startMonthKey: MonthKey;
  months: number;
}

export interface Expense {
  id: string;
  name: string;
  category: PaymentCategory;
  type: ExpenseType;
  schedule?: ExpenseSchedule;
  amounts: Record<string, number>; // month key -> amount
  status: Record<string, PaymentStatus>; // month key -> status
}

export interface FinancialData {
  incomes: IncomeSource[];
  expenses: Expense[];
  year: number;
}

export const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const MONTH_KEYS = [
  'jan', 'fev', 'mar', 'abr', 'mai', 'jun',
  'jul', 'ago', 'set', 'out', 'nov', 'dez'
];

export const CATEGORIES: PaymentCategory[] = ['BOLETOS', 'PIX', 'DEBITO', 'CARTAO_CREDITO', 'OUTROS'];

export function isMonthInRange(monthKey: MonthKey, startMonthKey: MonthKey, months: number): boolean {
  const startIndex = MONTH_KEYS.indexOf(startMonthKey);
  const index = MONTH_KEYS.indexOf(monthKey);
  if (startIndex < 0 || index < 0) return false;
  if (!Number.isFinite(months) || months <= 0) return false;
  return index >= startIndex && index < startIndex + Math.floor(months);
}

export function isExpenseActiveForMonth(expense: Expense, monthKey: MonthKey): boolean {
  if (expense.type === 'fixed') {
    if (!expense.schedule) return true;
    return isMonthInRange(monthKey, expense.schedule.startMonthKey, expense.schedule.months);
  }

  if (expense.schedule) {
    return isMonthInRange(monthKey, expense.schedule.startMonthKey, expense.schedule.months);
  }

  const amount = expense.amounts[monthKey] || 0;
  return amount > 0;
}

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}
