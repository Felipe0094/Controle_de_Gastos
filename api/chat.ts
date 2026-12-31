// Endpoint do assistente financeiro (função serverless da Vercel).
// Recebe { messages, accessToken } do front e devolve { reply }.
// A GEMINI_API_KEY fica apenas aqui no servidor.

import { runChat, type MensagemIA } from './_lib/ai.js';

interface CorpoRequisicao {
  messages?: MensagemIA[];
  accessToken?: string;
}

interface Requisicao {
  method?: string;
  body?: unknown;
}

interface Resposta {
  status: (codigo: number) => Resposta;
  json: (dados: unknown) => void;
}

function lerCorpo(body: unknown): CorpoRequisicao {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as CorpoRequisicao;
    } catch {
      return {};
    }
  }
  return body as CorpoRequisicao;
}

export default async function handler(req: Requisicao, res: Resposta) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST para falar com o assistente.' });
    return;
  }

  const corpo = lerCorpo(req.body);

  try {
    const { reply } = await runChat({ messages: corpo.messages, accessToken: corpo.accessToken });
    res.status(200).json({ reply });
  } catch (erro) {
    console.error('[api/chat]', erro);
    res.status(500).json({
      error: erro instanceof Error ? erro.message : 'Não foi possível falar com o assistente agora.',
    });
  }
}
