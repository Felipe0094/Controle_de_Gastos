// Leitura de extrato bancário com a IA do Gemini.
//
// IMPORTANTE: este arquivo roda SOMENTE no servidor (api/extrato.ts na Vercel e
// middleware do Vite no dev), para a GEMINI_API_KEY nunca chegar ao navegador.
//
// O PDF é aberto e convertido em texto/imagens no navegador (src/lib/extrato.ts) e
// enviado para cá. A IA organiza o conteúdo em lançamentos estruturados:
// data, estabelecimento e valor (negativo para saída, positivo para entrada).

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODELO = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MODELO_RESERVA = process.env.GEMINI_MODEL_RESERVA || 'gemini-3.8-flash';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

export interface LancamentoExtrato {
  data: string; // AAAA-MM-DD
  descricao: string; // nome do estabelecimento
  valor: number; // negativo = saída (gasto), positivo = entrada
  tipo: 'debito' | 'credito';
}

export interface ResultadoExtrato {
  banco: string | null;
  titular: string | null;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  saldo_final: number | null;
  lancamentos: LancamentoExtrato[];
}

class ErroGemini extends Error {
  status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
  }
}

// Esquema da resposta: garante JSON no formato esperado (sem texto solto em volta).
const ESQUEMA: Json = {
  type: 'OBJECT',
  properties: {
    banco: { type: 'STRING', nullable: true, description: 'Nome do banco ou app que gerou o extrato.' },
    titular: { type: 'STRING', nullable: true, description: 'Nome completo do titular da conta.' },
    periodo_inicio: { type: 'STRING', nullable: true, description: 'Primeiro dia do extrato, em AAAA-MM-DD.' },
    periodo_fim: { type: 'STRING', nullable: true, description: 'Último dia do extrato, em AAAA-MM-DD.' },
    saldo_final: {
      type: 'NUMBER',
      nullable: true,
      description: 'Saldo final/extrato informado no documento. Use null quando o documento não informar saldo.',
    },
    lancamentos: {
      type: 'ARRAY',
      description: 'Todos os lançamentos do extrato, na ordem em que aparecem.',
      items: {
        type: 'OBJECT',
        properties: {
          data: { type: 'STRING', description: 'Data do lançamento em AAAA-MM-DD, com o ano completo.' },
          descricao: {
            type: 'STRING',
            description:
              'Nome do estabelecimento ou da operação, curto e legível. Ex.: "CORTES REAL PADARIA", "POSTO ALTEZA MIRACEM", "Devolução PIX", "Pagamento de fatura".',
          },
          valor: {
            type: 'NUMBER',
            description: 'Valor em reais. Negativo para saída (gasto, compra, débito) e positivo para entrada (crédito, devolução, depósito).',
          },
          tipo: { type: 'STRING', description: 'Sempre "debito" para saída e "credito" para entrada.' },
        },
        required: ['data', 'descricao', 'valor', 'tipo'],
        propertyOrdering: ['data', 'descricao', 'valor', 'tipo'],
      },
    },
  },
  required: ['lancamentos'],
  propertyOrdering: ['banco', 'titular', 'periodo_inicio', 'periodo_fim', 'saldo_final', 'lancamentos'],
};

function promptDoSistema(): string {
  const hoje = new Date().toISOString().slice(0, 10);
  return [
    'Você lê extratos bancários brasileiros (PDF ou imagem) e devolve os dados em JSON.',
    '',
    'Regras:',
    '1. Liste TODOS os lançamentos do documento, sem resumir, agrupar ou inventar. Não repita linhas.',
    '2. Cada lançamento tem data, nome do estabelecimento/operação e valor.',
    '3. Valores vermelhos, com "-" ou de compra/pagamento são saída: use valor NEGATIVO e tipo "debito".',
    '4. Valores verdes, com "+" ou de crédito/devolução/depósito são entrada: valor POSITIVO e tipo "credito".',
    '5. A descrição deve ser o nome do estabelecimento, sem ruído. Tire prefixos repetidos como "COMPRA CARTAO VISA", "COMPRA CARTAO", "PIX ENVIADO", "COD. LANC." e números de documento ("Doc. 29367"). Sobrando só ruído, descreva a operação (ex.: "Pagamento", "Tarifa").',
    '6. Datas costumam vir como "24 Dez." ou "28/12". Monte sempre AAAA-MM-DD. Para o ano, use o período do cabeçalho do extrato; sem essa informação, use o ano de hoje.',
    '7. O cabeçalho do extrato costuma trazer período, titular, agência, conta e, às vezes, saldo. Copie o período para periodo_inicio e periodo_fim.',
    '8. Se o documento NÃO mostrar saldo, devolva saldo_final como null. Nunca calcule ou estime saldo.',
    '9. Se o documento não tiver lançamentos legíveis, devolva a lista vazia.',
    `10. Hoje é ${hoje}.`,
  ].join('\n');
}

// Modelos na ordem de preferência: se um estiver sobrecarregado, tentamos o próximo.
const MODELOS = [MODELO, MODELO_RESERVA];
// Tentativas por modelo. 429 (limite) e 5xx (instabilidade) costumam ser passageiros.
const MAX_TENTATIVAS = 3;
const ESPERA_BASE_MS = 500;

const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function chamarGemini(apiKey: string, partes: Json[]): Promise<Json> {
  const payload = {
    systemInstruction: { parts: [{ text: promptDoSistema() }] },
    contents: [{ role: 'user', parts: partes }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 16384,
      responseMimeType: 'application/json',
      responseSchema: ESQUEMA,
    },
  };

  const chamar = async (modelo: string): Promise<Json> => {
    const resposta = await fetch(`${ENDPOINT}/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(90000),
    });

    if (!resposta.ok) {
      throw new ErroGemini(resposta.status, `Gemini ${resposta.status}: ${await resposta.text()}`);
    }
    return (await resposta.json()) as Json;
  };

  let ultimoErro: unknown;

  for (const modelo of MODELOS) {
    for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
      try {
        return await chamar(modelo);
      } catch (erro) {
        ultimoErro = erro;
        const status = erro instanceof ErroGemini ? erro.status : 0;
        const passageiro = status === 429 || status >= 500;
        // Erro definitivo (ex.: chave inválida, requisição malformada): não insiste.
        if (!passageiro) throw erro;
        if (tentativa < MAX_TENTATIVAS) {
          await esperar(ESPERA_BASE_MS * 2 ** (tentativa - 1));
        }
      }
    }
    console.warn(`[extrato] ${modelo} indisponível; tentando o modelo seguinte`);
  }

  const status = ultimoErro instanceof ErroGemini ? ultimoErro.status : 0;
  if (status === 429 || status >= 500) {
    throw new Error('A IA está sobrecarregada agora. Aguarde alguns instantes e importe o extrato de novo.');
  }
  throw ultimoErro instanceof Error ? ultimoErro : new Error('Falha ao falar com a IA.');
}

const numero = (valor: unknown): number => {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
};

// Normaliza o que a IA devolveu: só lançamentos com data e valor numérico entram.
function limparLancamentos(brutos: unknown): LancamentoExtrato[] {
  if (!Array.isArray(brutos)) return [];

  return brutos
    .map(bruto => {
      const item = (bruto ?? {}) as Json;
      const data = String(item.data ?? '').slice(0, 10);
      const brutoValor = numero(item.valor);
      const credito = item.tipo === 'credito' || brutoValor > 0;
      return {
        data: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : '',
        descricao: String(item.descricao ?? '').trim().slice(0, 120),
        valor: credito ? Math.abs(brutoValor) : -Math.abs(brutoValor),
        tipo: credito ? ('credito' as const) : ('debito' as const),
      };
    })
    .filter(l => l.data && l.valor !== 0 && l.descricao);
}

// A IA às vezes embrulha o JSON em texto/cercas markdown (```json ... ```).
// Aqui isolamos o objeto JSON de dentro da resposta bruta.
function extrairJson(bruto: string): string {
  const semCerca = bruto.replace(/```[a-z]*\s*/gi, '').trim();
  const inicio = semCerca.indexOf('{');
  const fim = semCerca.lastIndexOf('}');
  return inicio !== -1 && fim > inicio ? semCerca.slice(inicio, fim + 1) : semCerca;
}

export async function analisarExtrato(entrada: {
  texto?: string;
  imagens?: string[];
}): Promise<ResultadoExtrato> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY não está configurada no servidor.');

  const texto = typeof entrada?.texto === 'string' ? entrada.texto.trim() : '';
  const imagens = Array.isArray(entrada?.imagens) ? entrada.imagens.slice(0, 5) : [];

  if (!texto && !imagens.length) {
    throw new Error('Nenhum conteúdo do extrato foi recebido.');
  }

  // Quando o texto extraído é curto, o PDF provavelmente é digitalizado:
  // as imagens entram como apoio para a leitura visual.
  const partes: Json[] = [];
  if (texto) {
    partes.push({
      text: `Conteúdo textual extraído do extrato (${texto.length} caracteres):\n\n${texto.slice(0, 120000)}`,
    });
  }
  imagens.forEach((base64, i) => {
    partes.push({ text: `Página ${i + 1} do extrato:` });
    partes.push({ inlineData: { mimeType: 'image/jpeg', data: base64 } });
  });

  const resposta = await chamarGemini(apiKey, partes);
  const candidato = resposta?.candidates?.[0];
  const motivo = typeof candidato?.finishReason === 'string' ? candidato.finishReason : '';
  const conteudo = candidato?.content?.parts
    ?.filter((p: Json) => typeof p?.text === 'string')
    .map((p: Json) => p.text)
    .join('');

  if (!conteudo) {
    console.error('[extrato] a IA não devolveu texto', { motivo, resposta });
    throw new Error('A IA não devolveu os dados do extrato. Tente novamente.');
  }

  let dados: Json;
  try {
    dados = JSON.parse(extrairJson(conteudo)) as Json;
  } catch {
    console.error('[extrato] resposta inesperada da IA', { motivo, bruto: conteudo.slice(0, 3000) });
    if (motivo === 'MAX_TOKENS') {
      throw new Error(
        'O extrato tem lançamentos demais e a resposta da IA foi cortada. Importe um PDF com um período menor.',
      );
    }
    throw new Error(
      `A IA devolveu uma resposta inesperada para o extrato${motivo ? ` (${motivo})` : ''}. Tente novamente.`,
    );
  }

  return {
    banco: dados.banco ? String(dados.banco) : null,
    titular: dados.titular ? String(dados.titular) : null,
    periodo_inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(dados.periodo_inicio)) ? String(dados.periodo_inicio) : null,
    periodo_fim: /^\d{4}-\d{2}-\d{2}$/.test(String(dados.periodo_fim)) ? String(dados.periodo_fim) : null,
    saldo_final: dados.saldo_final == null ? null : numero(dados.saldo_final),
    lancamentos: limparLancamentos(dados.lancamentos),
  };
}
