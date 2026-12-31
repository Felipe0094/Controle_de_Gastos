// Voz do assistente: microfone (fala -> texto) e áudio (texto -> fala).
//
// Usa as APIs nativas do navegador:
//   - SpeechRecognition / webkitSpeechRecognition (ditado em pt-BR; Chrome e Edge)
//   - speechSynthesis (leitura da resposta em voz alta)
// Nenhuma chave de API é necessária para isso.

import { useCallback, useEffect, useRef, useState } from 'react';

interface OpcoesVoz {
  // Texto que está sendo ditado (parcial), para mostrar no campo enquanto a pessoa fala.
  onTextoParcial?: (texto: string) => void;
  // Texto final do ditado, quando a pessoa para de falar.
  onTextoFinal?: (texto: string) => void;
}

// Tipagem mínima da API de ditado: o TypeScript não traz SpeechRecognition no lib.dom
// (traz apenas SpeechRecognitionResultList, usado abaixo). Só declaramos o que usamos.
interface EventoDitado {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface EventoErroDitado {
  error: string;
}

interface ReconhecimentoDitado {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((evento: EventoDitado) => void) | null;
  onerror: ((evento: EventoErroDitado) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type ConstrutorDitado = new () => ReconhecimentoDitado;

function construtorDitado(): ConstrutorDitado | undefined {
  if (typeof window === 'undefined') return undefined;
  const janela = window as unknown as {
    SpeechRecognition?: ConstrutorDitado;
    webkitSpeechRecognition?: ConstrutorDitado;
  };
  return janela.SpeechRecognition || janela.webkitSpeechRecognition;
}

// Deixa o texto mais agradável de ouvir: sem markdown, sem símbolos estranhos.
function limparParaAudio(texto: string): string {
  return texto
    .replace(/`{1,3}/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/(^|\s)[*#>]+\s?/g, '$1')
    .replace(/^\s*[-•]\s*/gm, '')
    .replace(/\|/g, ',')
    .replace(/R\$\s*([\d.]+,\d{2})/g, '$1 reais')
    .replace(/R\$\s*/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function vozesDisponiveis(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}

export function useVoz({ onTextoParcial, onTextoFinal }: OpcoesVoz = {}) {
  const [gravando, setGravando] = useState(false);
  const [falando, setFalando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([]);

  const reconhecimentoRef = useRef<ReconhecimentoDitado | null>(null);
  const finaisRef = useRef('');
  const parcialRef = useRef(onTextoParcial);
  const finalRef = useRef(onTextoFinal);

  parcialRef.current = onTextoParcial;
  finalRef.current = onTextoFinal;

  const suportaMicrofone = typeof window !== 'undefined' && Boolean(construtorDitado());
  const suportaFala = typeof window !== 'undefined' && 'speechSynthesis' in window;

  // No Chrome a lista de vozes chega depois; por isso o listener.
  useEffect(() => {
    if (!suportaFala) return;
    const atualizar = () => setVozes(vozesDisponiveis());
    atualizar();
    window.speechSynthesis.addEventListener('voiceschanged', atualizar);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', atualizar);
  }, [suportaFala]);

  // Fecha microfone e áudio ao sair da tela.
  useEffect(() => {
    return () => {
      try {
        reconhecimentoRef.current?.abort?.();
      } catch {
        /* ignora */
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const iniciarEscuta = useCallback(() => {
    const Construtor = construtorDitado();

    if (!Construtor) {
      setErro('Este navegador não tem ditado por voz. Use o Chrome ou o Edge.');
      return;
    }

    try {
      const reconhecimento = new Construtor();
      reconhecimento.lang = 'pt-BR';
      reconhecimento.continuous = false;
      reconhecimento.interimResults = true;
      reconhecimento.maxAlternatives = 1;
      finaisRef.current = '';

      reconhecimento.onresult = (evento: EventoDitado) => {
        let finais = finaisRef.current;
        let parciais = '';
        for (let i = evento.resultIndex; i < evento.results.length; i++) {
          const resultado = evento.results[i];
          const trecho = resultado[0]?.transcript ?? '';
          if (resultado.isFinal) finais += trecho;
          else parciais += trecho;
        }
        finaisRef.current = finais;
        parcialRef.current?.(`${finais} ${parciais}`.replace(/\s+/g, ' ').trim());
      };

      reconhecimento.onerror = (evento: EventoErroDitado) => {
        const motivo = evento?.error;
        if (motivo === 'not-allowed' || motivo === 'service-not-allowed') {
          setErro('Permita o acesso ao microfone para falar.');
        } else if (motivo === 'no-speech') {
          setErro('Não ouvi nada. Tente falar de novo.');
        } else if (motivo !== 'aborted') {
          setErro('Não consegui ouvir. Tente novamente.');
        }
        setGravando(false);
      };

      reconhecimento.onend = () => {
        setGravando(false);
        const texto = finaisRef.current.replace(/\s+/g, ' ').trim();
        if (texto) finalRef.current?.(texto);
      };

      reconhecimento.start();
      reconhecimentoRef.current = reconhecimento;
      setErro(null);
      setGravando(true);
    } catch {
      setErro('Não consegui abrir o microfone.');
      setGravando(false);
    }
  }, []);

  const pararEscuta = useCallback(() => {
    try {
      reconhecimentoRef.current?.stop();
    } catch {
      /* ignora */
    }
    setGravando(false);
  }, []);

  const alternarEscuta = useCallback(() => {
    if (gravando) pararEscuta();
    else iniciarEscuta();
  }, [gravando, iniciarEscuta, pararEscuta]);

  const pararFala = useCallback(() => {
    if (!suportaFala) return;
    window.speechSynthesis.cancel();
    setFalando(false);
  }, [suportaFala]);

  const falar = useCallback(
    (texto: string) => {
      if (!suportaFala) return;
      const conteudo = limparParaAudio(texto);
      if (!conteudo) return;

      window.speechSynthesis.cancel();

      const fala = new SpeechSynthesisUtterance(conteudo);
      const preferida =
        vozes.find(v => v.lang?.toLowerCase() === 'pt-br') ||
        vozes.find(v => v.lang?.toLowerCase().startsWith('pt'));
      if (preferida) fala.voice = preferida;
      fala.lang = 'pt-BR';
      fala.rate = 1.02;
      fala.pitch = 1;

      fala.onend = () => setFalando(false);
      fala.onerror = () => setFalando(false);

      setFalando(true);
      window.speechSynthesis.speak(fala);
    },
    [suportaFala, vozes],
  );

  return {
    suportaMicrofone,
    suportaFala,
    gravando,
    alternarEscuta,
    pararEscuta,
    falando,
    falar,
    pararFala,
    erro,
    limparErro: () => setErro(null),
  };
}
