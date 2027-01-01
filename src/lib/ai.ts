// Cliente HTTP do assistente financeiro.
// O navegador nunca vê a chave do Gemini: só conversa com /api/chat,
// que roda no servidor (função da Vercel em produção, middleware do Vite no dev).

import { supabase } from './supabase';
import { apiUrl } from './apiUrl';

export interface MensagemIA {
  role: 'user' | 'assistant';
  content: string;
}

async function tokenDaSessao(): Promise<string | undefined> {
  if (!supabase) return undefined;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
}

// Envia o histórico e devolve a resposta da IA.
export async function perguntarParaIA(messages: MensagemIA[]): Promise<string> {
  const accessToken = await tokenDaSessao();

  const resposta = await fetch(apiUrl('/api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, accessToken }),
  });

  const dados = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    throw new Error(
      dados?.error || `O assistente não respondeu (código ${resposta.status}). Tente novamente.`,
    );
  }

  return typeof dados?.reply === 'string' ? dados.reply : '';
}
