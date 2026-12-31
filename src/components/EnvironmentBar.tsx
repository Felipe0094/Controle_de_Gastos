import { useLocation, useNavigate } from 'react-router-dom';
import { CreditCard, Wallet } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// Seletor de ambiente no topo do app: alterna entre "Controle de Gastos" e "Meta Cartão".
export function EnvironmentBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const env = location.pathname.startsWith('/cartao') ? 'cartao' : 'gastos';

  return (
    <div className="border-b border-border bg-card">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ambiente</span>
        <Select value={env} onValueChange={v => navigate(v === 'cartao' ? '/cartao' : '/')}>
          <SelectTrigger className="h-9 w-[220px] text-sm font-semibold">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="gastos">
              <span className="flex items-center gap-2">
                <Wallet className="w-4 h-4" />
                Controle de Gastos
              </span>
            </SelectItem>
            <SelectItem value="cartao">
              <span className="flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Meta Cartão
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
