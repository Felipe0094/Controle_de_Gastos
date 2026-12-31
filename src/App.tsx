import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import ManageExpenses from "./pages/ManageExpenses.tsx";
import MetaCartao from "./pages/MetaCartao.tsx";
import NotFound from "./pages/NotFound.tsx";
import { EnvironmentBar } from "@/components/EnvironmentBar";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const queryClient = new QueryClient();

function AuthScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canSubmitEmail = useMemo(() => {
    const trimmed = email.trim();
    return trimmed.includes("@") && trimmed.includes(".");
  }, [email]);

  const canSubmitPassword = useMemo(() => {
    return canSubmitEmail && password.length >= 6;
  }, [canSubmitEmail, password.length]);

  const handleSendLink = async () => {
    if (!supabase) return;
    if (!canSubmitEmail) return;

    setIsSubmitting(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setIsSubmitting(false);

    if (error) {
      toast({ title: "Erro ao enviar link", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Link enviado", description: "Verifique seu e-mail para entrar." });
  };

  const handleLoginWithPassword = async () => {
    if (!supabase) return;
    if (!canSubmitPassword) return;

    setIsSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setIsSubmitting(false);

    if (error) {
      toast({ title: "Erro ao entrar", description: error.message, variant: "destructive" });
      return;
    }
  };

  const handleSignUpWithPassword = async () => {
    if (!supabase) return;
    if (!canSubmitPassword) return;

    setIsSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    setIsSubmitting(false);

    if (error) {
      toast({ title: "Erro ao cadastrar", description: error.message, variant: "destructive" });
      return;
    }

    if (!data.session) {
      toast({ title: "Cadastro criado", description: "Confirme seu e-mail para entrar." });
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-xl p-5 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold font-display">Acessar</h1>
          <p className="text-sm text-muted-foreground">Entre ou crie uma conta.</p>
        </div>
        <Tabs defaultValue="login" className="w-full">
          <TabsList className="w-full">
            <TabsTrigger value="login" className="flex-1">Entrar</TabsTrigger>
            <TabsTrigger value="signup" className="flex-1">Cadastrar</TabsTrigger>
            <TabsTrigger value="link" className="flex-1">Link</TabsTrigger>
          </TabsList>

          <div className="space-y-2 mt-4">
            <Input
              placeholder="seuemail@dominio.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              inputMode="email"
              autoComplete="email"
            />
          </div>

          <TabsContent value="login" className="space-y-2 mt-4">
            <Input
              placeholder="Senha (mín. 6 caracteres)"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            <Button className="w-full" disabled={!canSubmitPassword || isSubmitting} onClick={handleLoginWithPassword}>
              {isSubmitting ? "Entrando..." : "Entrar"}
            </Button>
          </TabsContent>

          <TabsContent value="signup" className="space-y-2 mt-4">
            <Input
              placeholder="Senha (mín. 6 caracteres)"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <Button className="w-full" disabled={!canSubmitPassword || isSubmitting} onClick={handleSignUpWithPassword}>
              {isSubmitting ? "Cadastrando..." : "Criar conta"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Se a confirmação de e-mail estiver ativa, finalize pelo e-mail antes de entrar.
            </p>
          </TabsContent>

          <TabsContent value="link" className="space-y-2 mt-4">
            <Button className="w-full" disabled={!canSubmitEmail || isSubmitting} onClick={handleSendLink}>
              {isSubmitting ? "Enviando..." : "Enviar link de acesso"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Se abrir no celular, finalize o login no mesmo dispositivo/navegador.
            </p>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function SupabaseNotConfiguredScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-card border border-border rounded-xl p-5 space-y-2">
        <h1 className="text-lg font-bold font-display">Supabase não configurado</h1>
        <p className="text-sm text-muted-foreground">
          Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env.local para buscar os dados do banco.
        </p>
      </div>
    </div>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!supabase) return;

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setIsLoading(false);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  if (!isSupabaseConfigured()) return <SupabaseNotConfiguredScreen />;
  if (isLoading) return <div className="min-h-screen bg-background" />;
  if (!session) return <AuthScreen />;

  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <EnvironmentBar />
        <Routes>
          <Route path="/" element={<MetaCartao />} />
          <Route path="/cartao" element={<Navigate to="/" replace />} />
          <Route
            path="/planejamento"
            element={
              <AuthGate>
                <Index />
              </AuthGate>
            }
          />
          <Route
            path="/planejamento/despesas"
            element={
              <AuthGate>
                <ManageExpenses />
              </AuthGate>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
