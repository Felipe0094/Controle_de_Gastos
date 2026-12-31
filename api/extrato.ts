// Endpoint que lê o extrato bancário (função serverless da Vercel).
// Recebe { texto, imagens } — extraídos do PDF no navegador — e devolve os
// lançamentos organizados pela IA: data, estabelecimento e valor.

import { analisarExtrato } from './_lib/extrato.js';

interface CorpoRequisicao {
  texto?: string;
  imagens?: string[];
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
    res.status(405).json({ error: 'Use POST para enviar o extrato.' });
    return;
  }

  const corpo = lerCorpo(req.body);

  try {
    const extrato = await analisarExtrato({ texto: corpo.texto, imagens: corpo.imagens });
    res.status(200).json(extrato);
  } catch (erro) {
    console.error('[api/extrato]', erro);
    res.status(500).json({
      error: erro instanceof Error ? erro.message : 'Não foi possível analisar o extrato agora.',
    });
  }
}
