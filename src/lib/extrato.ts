// Leitura do extrato bancário em PDF no navegador.
//
// O PDF pode vir protegido por senha, então ele é aberto aqui (o servidor não
// consegue abrir PDF criptografado). Do PDF saem o texto e, quando o texto é
// insuficiente (extrato digitalizado), imagens das páginas. Esse conteúdo vai
// para /api/extrato, onde a IA do Gemini organiza data, estabelecimento e valor.

import * as pdfjs from 'pdfjs-dist';
import urlDoWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { apiUrl } from './apiUrl';

pdfjs.GlobalWorkerOptions.workerSrc = urlDoWorker;

export interface LancamentoExtrato {
  data: string;
  descricao: string;
  valor: number;
  tipo: 'debito' | 'credito';
}

export interface ExtratoLido {
  banco: string | null;
  titular: string | null;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  saldo_final: number | null;
  lancamentos: LancamentoExtrato[];
}

// Lançamento do extrato já gravado na tabela `conta_extrato`.
export interface ContaExtratoLancamento {
  id: string | number;
  data: string; // AAAA-MM-DD
  descricao: string;
  valor: number;
  tipo: 'debito' | 'credito';
}

// Item pronto para gravar em `conta_extrato` (sem id).
export type ContaNovoExtrato = Omit<ContaExtratoLancamento, 'id'>;

// Senha dos extratos do banco. É sempre a mesma, então não é pedida ao usuário.
export const SENHA_EXTRATO = '092348';

const MAX_PAGINAS = 5;

// Tipos mínimos do pdf.js usados aqui (evitam o `any` explícito).
interface ItemTexto {
  str?: string;
  transform?: number[];
}

interface PaginaPdf {
  getViewport: (opcoes: { scale: number }) => { width: number; height: number };
  getTextContent: () => Promise<{ items: ItemTexto[] }>;
  render: (opcoes: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
}

interface DocumentoPdf {
  numPages: number;
  getPage: (numero: number) => Promise<PaginaPdf>;
}

// Junta os fragmentos de texto de cada página em linhas, na ordem em que aparecem.
async function extrairTexto(documento: DocumentoPdf): Promise<string> {
  const linhas: string[] = [];

  for (let p = 1; p <= Math.min(documento.numPages, MAX_PAGINAS); p++) {
    const pagina = await documento.getPage(p);
    const conteudo = await pagina.getTextContent();
    const porLinha = new Map<number, { x: number; texto: string }[]>();

    for (const item of conteudo.items) {
      const texto = String(item?.str ?? '').trim();
      if (!texto || !item?.transform) continue;
      const linha = Math.round(item.transform[5] / 3);
      const itens = porLinha.get(linha) ?? [];
      itens.push({ x: item.transform[4], texto });
      porLinha.set(linha, itens);
    }

    [...porLinha.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, itens]) => {
        linhas.push(
          itens
            .sort((a, b) => a.x - b.x)
            .map(i => i.texto)
            .join(' '),
        );
      });
  }

  return linhas.join('\n');
}

// Extrato digitalizado (só imagem): manda as páginas como foto para a IA ler.
async function renderizarPaginas(documento: DocumentoPdf): Promise<string[]> {
  const imagens: string[] = [];

  for (let p = 1; p <= Math.min(documento.numPages, MAX_PAGINAS); p++) {
    const pagina = await documento.getPage(p);
    const viewport = pagina.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    const contexto = canvas.getContext('2d');
    if (!contexto) break;

    await pagina.render({ canvasContext: contexto, viewport }).promise;
    imagens.push(canvas.toDataURL('image/jpeg', 0.85).split(',')[1]);
  }

  return imagens;
}

// Abre o PDF (com a senha padrão do banco), extrai o conteúdo e devolve os
// lançamentos já organizados pela IA.
export async function lerExtratoDoPdf(arquivo: File, senha: string = SENHA_EXTRATO): Promise<ExtratoLido> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());

  let documento: DocumentoPdf;
  try {
    documento = (await pdfjs.getDocument({
      data: bytes,
      password: senha || undefined,
      isEvalSupported: false,
    }).promise) as unknown as DocumentoPdf;
  } catch (erro) {
    const e = erro as { name?: string; message?: string };
    const nome = String(e?.name ?? '');
    if (nome === 'PasswordException' || /password/i.test(String(e?.message))) {
      throw new Error('Não consegui abrir o PDF. Confira a senha do arquivo.');
    }
    throw new Error('Não consegui ler este PDF. Verifique se o arquivo está correto.');
  }

  const texto = await extrairTexto(documento);
  // Com pouco texto o PDF é digitalizado: a leitura visual entra como apoio.
  const imagens = texto.trim().length < 200 ? await renderizarPaginas(documento) : [];

  const resposta = await fetch(apiUrl('/api/extrato'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texto, imagens }),
  });

  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    throw new Error(dados?.error || `Não foi possível analisar o extrato (código ${resposta.status}).`);
  }

  return {
    banco: dados?.banco ?? null,
    titular: dados?.titular ?? null,
    periodo_inicio: dados?.periodo_inicio ?? null,
    periodo_fim: dados?.periodo_fim ?? null,
    saldo_final: dados?.saldo_final ?? null,
    lancamentos: Array.isArray(dados?.lancamentos) ? dados.lancamentos : [],
  };
}
