// Núcleo do assistente financeiro com IA.
//
// IMPORTANTE: este arquivo roda SOMENTE no servidor.
//   - Em produção: função serverless da Vercel (api/chat.ts).
//   - Em desenvolvimento: middleware do Vite (vite.config.ts).
// Assim a GEMINI_API_KEY nunca chega ao navegador.
//
// A IA conversa com o usuário e consulta os DOIS bancos do app:
//   - Planejamento Financeiro (finance_year_data) -> exige o token do usuário (RLS).
//   - Meta Cartão (cartao_lancamentos / cartao_metas / cartao_saldo) -> acesso anon.

// As extensões .js são exigidas pelo runtime ESM da Vercel; o conteúdo continua sendo os .ts abaixo.
import { DIA_FECHAMENTO, MESES, MESES_LONGO, cicloDaFatura, faturaKey } from '../../src/lib/cartao.js';
import { MONTHS, MONTH_KEYS } from '../../src/types/finance.js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://wehxklmujkjwhcaofesd.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY || 'sb_publishable__QQ1JlP1c2iy6sZEIkIXpQ_ZcV2Wvl_';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
// gemini-3.5-flash-lite é o padrão: responde rápido, conversa bem e é o modelo com a
// cota gratuita mais folgada. O 3.8-flash entra só como reserva (mais forte, cota menor).
const MODELO = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MODELO_RESERVA = process.env.GEMINI_MODEL_RESERVA || 'gemini-3.8-flash';

// JSON dinâmico (respostas do Gemini e do Supabase).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

// Erro vindo do Gemini, com o código HTTP para decidir se vale tentar o modelo reserva.
class ErroGemini extends Error {
  status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Acesso aos dados no Supabase (REST)
// ---------------------------------------------------------------------------

async function restGet(caminho: string, token?: string): Promise<Json[]> {
  const headers: Record<string, string> = { apikey: SUPABASE_ANON_KEY, Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!resposta.ok) {
    throw new Error(`Supabase respondeu ${resposta.status}: ${await resposta.text()}`);
  }
  return (await resposta.json()) as Json[];
}

// Para consultas opcionais (ex.: tabela que pode não existir ainda).
async function restGetSeguro(caminho: string, token?: string): Promise<Json[]> {
  try {
    return await restGet(caminho, token);
  } catch {
    return [];
  }
}

const numero = (valor: unknown): number => {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
};

// ---------------------------------------------------------------------------
// Ferramentas: cada uma devolve dados reais dos bancos para a IA
// ---------------------------------------------------------------------------

async function resumoPlanejamento(ano: number, token?: string): Promise<Json> {
  const linhas = await restGet(`finance_year_data?select=year,data&year=eq.${ano}`, token);

  if (!linhas.length) {
    const todos = await restGetSeguro('finance_year_data?select=year&order=year', token);
    return {
      ano,
      aviso: `Não há dados de planejamento cadastrados para ${ano}.`,
      anos_disponiveis: todos.map(l => l.year),
    };
  }

  const dados = linhas[0].data ?? {};
  const receitas = Array.isArray(dados.incomes) ? dados.incomes : [];
  const despesas = Array.isArray(dados.expenses) ? dados.expenses : [];

  const meses = MONTH_KEYS.map((chave, i) => {
    const totalReceitas = receitas.reduce((s, r) => s + numero(r.amounts?.[chave]), 0);
    const totalDespesas = despesas.reduce((s, d) => s + numero(d.amounts?.[chave]), 0);
    const pendentes = despesas.filter(d => {
      const situacao = d.status?.[chave];
      return situacao !== 'paid' && situacao !== 'exempt';
    }).length;
    return {
      mes: i + 1,
      nome: MONTHS[i],
      receitas: totalReceitas,
      despesas: totalDespesas,
      saldo: totalReceitas - totalDespesas,
      contas_pendentes: pendentes,
    };
  });

  const somaReceitas = meses.reduce((s, m) => s + m.receitas, 0);
  const somaDespesas = meses.reduce((s, m) => s + m.despesas, 0);

  return {
    ano,
    moeda: 'BRL',
    meses,
    totais_do_ano: {
      receitas: somaReceitas,
      despesas: somaDespesas,
      saldo: somaReceitas - somaDespesas,
    },
  };
}

async function detalheMesPlanejamento(ano: number, mes: number, token?: string): Promise<Json> {
  const linhas = await restGet(`finance_year_data?select=data&year=eq.${ano}`, token);
  const nomeMes = MONTHS[mes - 1];

  if (!linhas.length) {
    return { ano, mes, nome_mes: nomeMes, aviso: `Não há dados de planejamento cadastrados para ${ano}.` };
  }

  const dados = linhas[0].data ?? {};
  const chave = MONTH_KEYS[mes - 1];

  const receitas = (Array.isArray(dados.incomes) ? dados.incomes : []).map((r: Json) => ({
    nome: r.name,
    valor_no_mes: numero(r.amounts?.[chave]),
  }));

  const despesas = (Array.isArray(dados.expenses) ? dados.expenses : []).map((d: Json) => ({
    nome: d.name,
    categoria: d.category,
    tipo: d.type === 'variable' ? 'variável' : 'fixa',
    valor_no_mes: numero(d.amounts?.[chave]),
    situacao:
      d.status?.[chave] === 'paid' ? 'paga' : d.status?.[chave] === 'exempt' ? 'isenta' : 'pendente',
  }));

  const totalReceitas = receitas.reduce((s, r) => s + r.valor_no_mes, 0);
  const totalDespesas = despesas.reduce((s, d) => s + d.valor_no_mes, 0);

  return {
    ano,
    mes,
    nome_mes: nomeMes,
    moeda: 'BRL',
    receitas,
    despesas,
    total_receitas: totalReceitas,
    total_despesas: totalDespesas,
    saldo: totalReceitas - totalDespesas,
    despesas_pendentes: despesas.filter(d => d.situacao === 'pendente').map(d => d.nome),
  };
}

async function resumoCartao(mesPedido: string | undefined): Promise<Json> {
  const [lancamentos, metas, saldo] = await Promise.all([
    restGetSeguro('cartao_lancamentos?select=descricao,valor,criado_em,parcela,grupo'),
    restGetSeguro('cartao_metas?select=mes,valor'),
    restGetSeguro('cartao_saldo?select=valor,atualizado_em&id=eq.1'),
  ]);

  const chave =
    mesPedido && /^\d{4}-\d{2}$/.test(mesPedido) ? mesPedido : faturaKey(new Date());
  const ciclo = cicloDaFatura(chave);
  const nomeMes = `${MESES_LONGO[Number(chave.slice(5, 7)) - 1]} de ${chave.slice(0, 4)}`;

  const doCiclo = lancamentos
    .filter(l => faturaKey(new Date(l.criado_em)) === chave)
    .map(l => ({
      descricao: l.descricao ?? 'sem identificação',
      valor: numero(l.valor),
      data: String(l.criado_em).slice(0, 10),
      parcela: l.parcela ?? null,
    }));

  const total = doCiclo.reduce((s, l) => s + l.valor, 0);
  const meta = numero(metas.find(m => m.mes === chave)?.valor);

  return {
    fatura: {
      mes: chave,
      nome_mes: nomeMes,
      periodo_do_ciclo: `de ${ciclo.diaIni} de ${MESES_LONGO[ciclo.mesIni - 1]} a ${ciclo.diaFim} de ${MESES_LONGO[ciclo.mesFim - 1]}`,
      dia_de_fechamento: DIA_FECHAMENTO,
      total_da_fatura: total,
      meta_do_mes: meta > 0 ? meta : null,
      percentual_da_meta: meta > 0 ? Math.round((total / meta) * 100) : null,
      quantidade_de_lancamentos: doCiclo.length,
      lancamentos: doCiclo,
    },
    saldo_conta_corrente: saldo.length
      ? {
          valor: numero(saldo[0].valor),
          atualizado_em: saldo[0].atualizado_em ?? null,
          observacao: 'Valor informativo, atualizado manualmente pelo usuário; não há histórico.',
        }
      : null,
  };
}

async function executarFerramenta(nome: string, args: Json, token?: string): Promise<Json> {
  const anoAtual = new Date().getFullYear();

  switch (nome) {
    case 'resumo_planejamento':
      return resumoPlanejamento(Number(args?.ano) || anoAtual, token);

    case 'detalhe_mes_planejamento': {
      const mes = Math.min(Math.max(Number(args?.mes) || new Date().getMonth() + 1, 1), 12);
      return detalheMesPlanejamento(Number(args?.ano) || anoAtual, mes, token);
    }

    case 'resumo_cartao':
      return resumoCartao(typeof args?.mes === 'string' ? args.mes : undefined);

    default:
      return { erro: `Ferramenta desconhecida: ${nome}` };
  }
}

// ---------------------------------------------------------------------------
// Declaração das ferramentas para o Gemini (function calling)
// ---------------------------------------------------------------------------

const FERRAMENTAS = [
  {
    name: 'resumo_planejamento',
    description:
      'Resumo do planejamento financeiro de um ano: receitas, despesas, saldo e quantidade de contas pendentes mês a mês, além dos totais do ano. Use sempre que a pergunta envolver orçamento, gastos do mês, sobra, economia ou comparação entre meses.',
    parameters: {
      type: 'OBJECT',
      properties: {
        ano: {
          type: 'INTEGER',
          description: 'Ano do planejamento, por exemplo 2026. Se não for informado, usa o ano atual.',
        },
      },
    },
  },
  {
    name: 'detalhe_mes_planejamento',
    description:
      'Detalha um mês do planejamento: cada receita e cada conta (despesa) com valor, categoria, se é fixa ou variável, e se já está paga. Use para responder perguntas sobre contas específicas, o que ainda falta pagar ou onde dá para cortar.',
    parameters: {
      type: 'OBJECT',
      properties: {
        ano: { type: 'INTEGER', description: 'Ano, por exemplo 2026. Se não for informado, usa o ano atual.' },
        mes: { type: 'INTEGER', description: 'Mês de 1 a 12. Se não for informado, usa o mês atual.' },
      },
    },
  },
  {
    name: 'resumo_cartao',
    description:
      'Fatura do cartão de crédito no ciclo de fechamento (fecha no dia 28): total da fatura, meta do mês, percentual usado, lista de lançamentos e o saldo atual da conta corrente. Use para perguntas sobre cartão, fatura, parcelas e saldo em conta.',
    parameters: {
      type: 'OBJECT',
      properties: {
        mes: {
          type: 'STRING',
          description: 'Mês da fatura no formato AAAA-MM, por exemplo "2026-12". Se não for informado, usa a fatura atual.',
        },
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Prompt do sistema
// ---------------------------------------------------------------------------

function promptDoSistema(): string {
  const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  return [
    'Você é o assistente financeiro do app "Controle de Gastos".',
    '',
    'Você orienta o usuário sobre o planejamento financeiro pessoal dele usando SEMPRE os dados reais que vêm das ferramentas:',
    '- Planejamento Financeiro: receitas e despesas de cada mês (fixas e variáveis) e quais contas já foram pagas.',
    '- Meta Cartão: fatura do cartão de crédito (a fatura fecha no dia 28), meta mensal de gastos e o saldo atual da conta corrente.',
    '',
    'Regras que você deve seguir sempre:',
    '1. Nunca invente números. Se a resposta depende de valores, chame as ferramentas antes de responder.',
    '2. Se um dado não existir, diga o que você consultou e o que não encontrou — não preencha com suposições.',
    '3. A fatura do cartão é identificada pelo mês de VENCIMENTO, que costuma estar à frente do mês atual (fecha no dia 28). Só informe o parâmetro "mes" de resumo_cartao quando o usuário citar uma fatura específica; caso contrário, deixe vazio para a ferramenta buscar a fatura atual.',
    '4. Responda em português do Brasil, direto ao ponto e sem jargão.',
    '5. Escreva dinheiro no formato R$ 1.234,56.',
    '6. Use parágrafos curtos ou listas curtas. Evite tabelas grandes, porque a resposta também pode ser ouvida em áudio.',
    '7. Termine com 1 a 3 sugestões práticas e concretas (o que ajustar, quanto dá para economizar, qual conta priorizar).',
    '8. Você orienta orçamento e organização financeira pessoal. Não recomende investimentos específicos nem prometa ganhos.',
    `9. Hoje é ${hoje}. Quando o usuário não disser o período, considere o mês e o ano atuais.`,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Chamada ao Gemini + laço de function calling
// ---------------------------------------------------------------------------

async function chamarGemini(apiKey: string, contents: Json[]): Promise<Json> {
  const payload = {
    systemInstruction: { parts: [{ text: promptDoSistema() }] },
    contents,
    tools: [{ functionDeclarations: FERRAMENTAS }],
    toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
  };

  const tentar = async (modelo: string): Promise<Json> => {
    const resposta = await fetch(`${ENDPOINT}/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000),
    });

    if (!resposta.ok) {
      throw new ErroGemini(resposta.status, `Gemini ${resposta.status}: ${await resposta.text()}`);
    }
    return (await resposta.json()) as Json;
  };

  try {
    return await tentar(MODELO);
  } catch (erro) {
    const status = erro instanceof ErroGemini ? erro.status : 0;
    if (status === 429 || status >= 500) {
      console.warn(`[ia] ${MODELO} respondeu ${status}; tentando ${MODELO_RESERVA}`);
      return tentar(MODELO_RESERVA);
    }
    throw erro;
  }
}

export interface MensagemIA {
  role: 'user' | 'assistant';
  content: string;
}

export async function runChat(entrada: { messages?: MensagemIA[]; accessToken?: string }): Promise<{ reply: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não está configurada no servidor.');
  }

  const historico = Array.isArray(entrada?.messages) ? entrada.messages : [];
  const token = typeof entrada?.accessToken === 'string' && entrada.accessToken ? entrada.accessToken : undefined;

  const contents: Json[] = historico
    .filter(m => m && typeof m.content === 'string' && m.content.trim())
    .map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.trim() }],
    }));

  if (!contents.length) throw new Error('Nenhuma mensagem foi recebida.');

  // Laço de function calling: no máximo 6 idas ao modelo para evitar loop infinito.
  for (let passo = 0; passo < 6; passo++) {
    const resposta = await chamarGemini(apiKey, contents);
    const partes: Json[] = resposta?.candidates?.[0]?.content?.parts ?? [];
    const chamadas = partes.filter(p => p?.functionCall);
    const texto = partes
      .filter(p => typeof p?.text === 'string')
      .map(p => p.text)
      .join('\n')
      .trim();

    if (!chamadas.length) {
      return { reply: texto || 'Não consegui montar uma resposta agora. Pode reformular a pergunta?' };
    }

    contents.push({ role: 'model', parts: partes });

    const respostas: Json[] = [];
    for (const chamada of chamadas) {
      const nome = chamada.functionCall?.name;
      const args = chamada.functionCall?.args ?? {};
      let resultado: Json;
      try {
        resultado = await executarFerramenta(nome, args, token);
      } catch (erro) {
        resultado = { erro: erro instanceof Error ? erro.message : 'Falha ao consultar os dados.' };
      }
      respostas.push({ functionResponse: { name: nome, response: { resultado } } });
    }

    contents.push({ role: 'user', parts: respostas });
  }

  return { reply: 'A consulta ficou longa demais. Tente pedir algo mais específico.' };
}
