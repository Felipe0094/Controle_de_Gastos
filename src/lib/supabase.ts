import { createClient } from '@supabase/supabase-js';

// Projeto Supabase compartilhado (Controle de Gastos + Meta Cartão).
// Use SOMENTE a chave publicável/anon. A chave secreta nunca deve ficar no front.
// Os valores ficam fixos como fallback para funcionar no deploy mesmo sem env vars.
const FALLBACK_SUPABASE_URL = 'https://wehxklmujkjwhcaofesd.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable__QQ1JlP1c2iy6sZEIkIXpQ_ZcV2Wvl_';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || FALLBACK_SUPABASE_URL;
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || FALLBACK_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

// Cliente dedicado ao ambiente "Meta Cartão".
// As tabelas cartao_* liberam acesso para o papel `anon`. Como o app também faz
// login (Controle de Gastos) no mesmo projeto, o cliente principal passa a enviar
// o JWT do usuário (papel `authenticated`) e o RLS bloqueia as tabelas do cartão.
// Este cliente nunca guarda sessão, para as consultas ao cartão seguirem como `anon`.
const semSessao = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const supabaseCartao =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: semSessao,
          storageKey: 'cartao-anon',
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      })
    : null;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}
