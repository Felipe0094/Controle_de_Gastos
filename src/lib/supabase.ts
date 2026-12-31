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

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}
