import { useState, useCallback, useEffect, useRef } from 'react';
import { ExpenseSchedule, FinancialData, PaymentStatus, generateId, MonthKey, PaymentCategory, ExpenseType, isExpenseActiveForMonth } from '@/types/finance';
import { supabase } from '@/lib/supabase';
import { toast } from '@/hooks/use-toast';

const STORAGE_KEY = 'expense-tracker-data';

function getDefaultData(): FinancialData {
  return {
    year: new Date().getFullYear(),
    incomes: [],
    expenses: [],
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

type FinancialDataStore = {
  selectedYear: number;
  byYear: Record<string, FinancialData>;
};

function createYearData(template: FinancialData, year: number): FinancialData {
  return {
    year,
    incomes: template.incomes.map(i => ({ ...i, amounts: {} })),
    expenses: template.expenses.map(e => ({ ...e, amounts: {}, status: {} })),
  };
}

function loadStore(): FinancialDataStore {
  try {
    if (supabase) {
      const year = new Date().getFullYear();
      const empty: FinancialData = { year, incomes: [], expenses: [] };
      return { selectedYear: year, byYear: { [String(year)]: empty } };
    }

    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      const data = getDefaultData();
      return { selectedYear: data.year, byYear: { [String(data.year)]: data } };
    }

    const parsed = JSON.parse(stored) as unknown;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'byYear' in parsed &&
      'selectedYear' in parsed
    ) {
      const store = parsed as FinancialDataStore;
      const migratedByYear: Record<string, FinancialData> = {};
      for (const [key, value] of Object.entries(store.byYear ?? {})) {
        migratedByYear[key] = migrateData(value);
      }
      const selectedKey = String(store.selectedYear);
      if (migratedByYear[selectedKey]) {
        return { selectedYear: store.selectedYear, byYear: migratedByYear };
      }
      const firstYearKey = Object.keys(migratedByYear)[0];
      if (firstYearKey) {
        const fallback = migratedByYear[firstYearKey];
        return { selectedYear: fallback.year, byYear: migratedByYear };
      }
      const data = getDefaultData();
      return { selectedYear: data.year, byYear: { [String(data.year)]: data } };
    }

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'year' in parsed &&
      'incomes' in parsed &&
      'expenses' in parsed
    ) {
      const legacy = migrateData(parsed as FinancialData);
      return { selectedYear: legacy.year, byYear: { [String(legacy.year)]: legacy } };
    }

    const data = getDefaultData();
    return { selectedYear: data.year, byYear: { [String(data.year)]: data } };
  } catch {
    const data = getDefaultData();
    return { selectedYear: data.year, byYear: { [String(data.year)]: data } };
  }
}

export function useFinancialData() {
  const [store, setStore] = useState<FinancialDataStore>(loadStore);
  const [remoteStatus, setRemoteStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [userId, setUserId] = useState<string | null>(null);
  const storeRef = useRef(store);
  const userIdRef = useRef<string | null>(null);
  const dirtyYearsRef = useRef<Set<number>>(new Set());
  const syncTimeoutRef = useRef<number | null>(null);
  const isHydratingRef = useRef(true);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const data =
    store.byYear[String(store.selectedYear)] ??
    store.byYear[Object.keys(store.byYear)[0] ?? ''] ??
    getDefaultData();

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }, [store]);

  useEffect(() => {
    if (!supabase) return;

    let cancelled = false;
    setRemoteStatus('loading');

    (async () => {
      const { data: userResult, error: userError } = await supabase.auth.getUser();
      if (cancelled) return;
      if (userError || !userResult.user) {
        setRemoteStatus('idle');
        isHydratingRef.current = false;
        return;
      }

      const uid = userResult.user.id;
      setUserId(uid);

      const [profileRes, yearsRes] = await Promise.all([
        supabase.from('profiles').select('selected_year').eq('id', uid).maybeSingle(),
        supabase.from('finance_year_data').select('year,data').eq('user_id', uid).order('year', { ascending: true }),
      ]);

      if (cancelled) return;

      if (yearsRes.error) {
        setRemoteStatus('error');
        toast({ title: 'Erro ao carregar dados', description: yearsRes.error.message, variant: 'destructive' });
        isHydratingRef.current = false;
        return;
      }

      const rows = yearsRes.data ?? [];
      if (rows.length === 0) {
        const seedYear = profileRes.data?.selected_year ?? new Date().getFullYear();
        const seed: FinancialData = { year: seedYear, incomes: [], expenses: [] };
        setStore({ selectedYear: seedYear, byYear: { [String(seedYear)]: seed } });
        setRemoteStatus('ready');
        isHydratingRef.current = false;

        const { error } = await supabase
          .from('finance_year_data')
          .upsert([{ user_id: uid, year: seedYear, schema_version: 1, data: seed }], { onConflict: 'user_id,year' });
        if (error) toast({ title: 'Erro ao salvar dados', description: error.message, variant: 'destructive' });

        if (!profileRes.error) {
          await supabase.from('profiles').update({ selected_year: seedYear }).eq('id', uid);
        }
        return;
      }

      const byYear: Record<string, FinancialData> = {};
      for (const row of rows) {
        const year = row.year;
        const incoming = row.data as FinancialData;
        const normalized = migrateData({ ...incoming, year });
        byYear[String(year)] = normalized;
      }

      const profileYear = profileRes.data?.selected_year;
      const selectedYear =
        (typeof profileYear === 'number' && byYear[String(profileYear)] ? profileYear : undefined) ??
        (byYear[String(storeRef.current.selectedYear)] ? storeRef.current.selectedYear : undefined) ??
        (rows[0]?.year ?? new Date().getFullYear());

      setStore({ selectedYear, byYear });
      setRemoteStatus('ready');
      isHydratingRef.current = false;
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const scheduleSync = useCallback(() => {
    if (!supabase) return;
    if (!userIdRef.current) return;
    if (remoteStatus !== 'ready') return;
    if (isHydratingRef.current) return;

    if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = window.setTimeout(async () => {
      const uid = userIdRef.current;
      if (!uid) return;
      const years = Array.from(dirtyYearsRef.current);
      dirtyYearsRef.current.clear();
      if (years.length === 0) return;

      const current = storeRef.current;
      const payload = years
        .map(year => {
          const yearData = current.byYear[String(year)];
          if (!yearData) return null;
          return { user_id: uid, year, schema_version: 1, data: yearData };
        })
        .filter(Boolean) as Array<{ user_id: string; year: number; schema_version: number; data: FinancialData }>;

      if (payload.length === 0) return;

      const { error } = await supabase.from('finance_year_data').upsert(payload, { onConflict: 'user_id,year' });
      if (error) toast({ title: 'Erro ao sincronizar', description: error.message, variant: 'destructive' });
    }, 500);
  }, [remoteStatus]);

  const markDirty = useCallback((year: number) => {
    dirtyYearsRef.current.add(year);
    scheduleSync();
  }, [scheduleSync]);

  useEffect(() => {
    if (remoteStatus === 'ready') scheduleSync();
  }, [remoteStatus, scheduleSync]);

  const setYear = useCallback((year: number) => {
    const normalizedYear = Math.max(1970, Math.min(9999, Math.floor(year)));
    setStore(prev => {
      const key = String(normalizedYear);
      if (prev.byYear[key]) return { ...prev, selectedYear: normalizedYear };

      const template = prev.byYear[String(prev.selectedYear)] ?? getDefaultData();
      const newYearData = createYearData(template, normalizedYear);
      return {
        selectedYear: normalizedYear,
        byYear: { ...prev.byYear, [key]: newYearData },
      };
    });

    if (supabase && userIdRef.current) {
      supabase.from('profiles').update({ selected_year: normalizedYear }).eq('id', userIdRef.current);
    }
    markDirty(normalizedYear);
  }, [markDirty]);

  const availableYears = Object.keys(store.byYear)
    .map(y => parseInt(y, 10))
    .filter(y => Number.isFinite(y))
    .sort((a, b) => a - b);

  const updateYearData = useCallback((year: number, updater: (current: FinancialData) => FinancialData) => {
    const normalizedYear = Math.max(1970, Math.min(9999, Math.floor(year)));
    setStore(prev => {
      const key = String(normalizedYear);
      const current =
        prev.byYear[key] ??
        createYearData(prev.byYear[String(prev.selectedYear)] ?? getDefaultData(), normalizedYear);
      const updated = updater(current);
      return { ...prev, byYear: { ...prev.byYear, [key]: updated } };
    });
    markDirty(normalizedYear);
  }, [markDirty]);

  const updateSelectedYearData = useCallback((updater: (current: FinancialData) => FinancialData) => {
    const yearToMark = storeRef.current.selectedYear;
    setStore(prev => {
      const key = String(prev.selectedYear);
      const current =
        prev.byYear[key] ??
        createYearData(prev.byYear[Object.keys(prev.byYear)[0] ?? ''] ?? getDefaultData(), prev.selectedYear);
      const updated = updater(current);
      return { ...prev, byYear: { ...prev.byYear, [key]: updated } };
    });
    markDirty(yearToMark);
  }, [markDirty]);

  const updateExpenseStatus = useCallback((expenseId: string, monthKey: string, status: PaymentStatus) => {
    updateSelectedYearData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e => (e.id === expenseId ? { ...e, status: { ...e.status, [monthKey]: status } } : e)),
    }));
  }, [updateSelectedYearData]);

  const updateExpenseAmount = useCallback((expenseId: string, monthKey: string, amount: number) => {
    updateSelectedYearData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e => (e.id === expenseId ? { ...e, amounts: { ...e.amounts, [monthKey]: amount } } : e)),
    }));
  }, [updateSelectedYearData]);

  const payExpense = useCallback((expenseId: string, monthKey: string, amount: number) => {
    const normalizedAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
    const status: PaymentStatus = normalizedAmount > 0 ? 'paid' : 'exempt';
    updateSelectedYearData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e =>
        e.id === expenseId
          ? { ...e, amounts: { ...e.amounts, [monthKey]: normalizedAmount }, status: { ...e.status, [monthKey]: status } }
          : e
      ),
    }));
  }, [updateSelectedYearData]);

  const updateIncomeAmount = useCallback((incomeId: string, monthKey: string, amount: number) => {
    updateSelectedYearData(prev => ({
      ...prev,
      incomes: prev.incomes.map(i => (i.id === incomeId ? { ...i, amounts: { ...i.amounts, [monthKey]: amount } } : i)),
    }));
  }, [updateSelectedYearData]);

  const addExpense = useCallback((name: string, category: PaymentCategory, type: ExpenseType = 'fixed', schedule?: ExpenseSchedule, targetYear?: number) => {
    const normalizedSchedule: ExpenseSchedule =
      type === 'temporary'
        ? {
            startMonthKey: (schedule?.startMonthKey ?? 'jan') as MonthKey,
            months: schedule?.months ?? 1,
          }
        : {
            startMonthKey: 'jan',
            months: 12,
          };
    const year = typeof targetYear === 'number' ? targetYear : store.selectedYear;
    updateYearData(year, prev => ({
      ...prev,
      expenses: [...prev.expenses, { id: generateId(), name, category, type, schedule: normalizedSchedule, amounts: {}, status: {} }],
    }));
  }, [store.selectedYear, updateYearData]);

  const updateExpense = useCallback((id: string, name: string, category: PaymentCategory, type: ExpenseType, schedule?: ExpenseSchedule) => {
    const normalizedSchedule: ExpenseSchedule =
      type === 'temporary'
        ? {
            startMonthKey: (schedule?.startMonthKey ?? 'jan') as MonthKey,
            months: schedule?.months ?? 1,
          }
        : {
            startMonthKey: 'jan',
            months: 12,
          };
    updateSelectedYearData(prev => ({
      ...prev,
      expenses: prev.expenses.map(e => (e.id === id ? { ...e, name, category, type, schedule: normalizedSchedule } : e)),
    }));
  }, [updateSelectedYearData]);

  const addIncome = useCallback((name: string) => {
    updateSelectedYearData(prev => ({
      ...prev,
      incomes: [...prev.incomes, { id: generateId(), name, amounts: {} }],
    }));
  }, [updateSelectedYearData]);

  const removeExpense = useCallback((id: string) => {
    updateSelectedYearData(prev => ({ ...prev, expenses: prev.expenses.filter(e => e.id !== id) }));
  }, [updateSelectedYearData]);

  const removeIncome = useCallback((id: string) => {
    updateSelectedYearData(prev => ({ ...prev, incomes: prev.incomes.filter(i => i.id !== id) }));
  }, [updateSelectedYearData]);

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
    const mk = monthKey as MonthKey;
    return data.expenses.filter(e => {
      if (!isExpenseActiveForMonth(e, mk)) return false;
      const status = e.status[monthKey];
      return status !== 'paid' && status !== 'exempt';
    });
  }, [data.expenses]);

  const resetData = useCallback(() => {
    const next = getDefaultData();
    setStore(prev => {
      return {
        ...prev,
        selectedYear: next.year,
        byYear: { [String(next.year)]: next },
      };
    });
    if (supabase && userIdRef.current) {
      supabase.from('profiles').update({ selected_year: next.year }).eq('id', userIdRef.current);
    }
    markDirty(next.year);
  }, [markDirty]);

  return {
    isLoading: remoteStatus === 'loading',
    availableYears,
    setYear,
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
