import { useLocation, useNavigate } from 'react-router-dom';
import { CreditCard, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';

// Ambientes do app. O principal ("Controle de Gastos", do cartão) fica na rota raiz.
const AMBIENTES = [
  { key: 'cartao', label: 'Controle de Gastos', icon: CreditCard, path: '/' },
  { key: 'gastos', label: 'Planejamento Financeiro', icon: Wallet, path: '/planejamento' },
] as const;

// Seletor de ambiente sempre visível, em forma de dois botões.
export function EnvironmentBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const env = location.pathname.startsWith('/planejamento') ? 'gastos' : 'cartao';

  return (
    <div className="sticky top-0 z-20 border-b border-border bg-card">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2">
        {AMBIENTES.map(a => {
          const ativo = env === a.key;
          return (
            <button
              key={a.key}
              type="button"
              onClick={() => navigate(a.path)}
              aria-current={ativo ? 'page' : undefined}
              className={cn(
                'flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg border px-4 h-9 text-sm font-semibold transition-colors',
                ativo
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <a.icon className="w-4 h-4" />
              {a.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
