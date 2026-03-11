export type PaymentStatus = 'paid' | 'unpaid' | 'pending';

export type PaymentCategory = 'BOLETOS' | 'PIX' | 'OUTROS';

export type ExpenseType = 'fixed' | 'temporary';

export interface IncomeSource {
  id: string;
  name: string;
  amounts: Record<string, number>; // month key -> amount
}

export interface Expense {
  id: string;
  name: string;
  category: PaymentCategory;
  type: ExpenseType;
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

export const CATEGORIES: PaymentCategory[] = ['BOLETOS', 'PIX', 'OUTROS'];

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}
