// Assistente financeiro com IA dentro do Planejamento Financeiro.
// A conversa vai para /api/chat (servidor), que consulta os dois bancos do app:
// o planejamento (receitas/despesas) e o Meta Cartão (fatura, meta e saldo em conta).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Mic, Send, Sparkles, Trash2, User, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { perguntarParaIA, type MensagemIA } from '@/lib/ai';
import { useVoz } from '@/hooks/useVoz';
import { cn } from '@/lib/utils';

const SUGESTOES = [
  'Como está meu orçamento neste mês?',
  'Quanto ainda falta pagar e o que devo priorizar?',
  'Minha fatura do cartão está dentro do planejamento?',
];

const AssistenteIA = () => {
  const [mensagens, setMensagens] = useState<MensagemIA[]>([]);
  const [texto, setTexto] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ouvirRespostas, setOuvirRespostas] = useState(true);

  const fimRef = useRef<HTMLDivElement>(null);
  const enviarRef = useRef<(conteudo?: string) => void>(() => {});

  const voz = useVoz({
    onTextoParcial: setTexto,
    onTextoFinal: (ditado) => {
      setTexto(ditado);
      enviarRef.current(ditado);
    },
  });

  const enviar = useCallback(
    async (conteudoDigitado?: string) => {
      const conteudo = (conteudoDigitado ?? texto).trim();
      if (!conteudo || carregando) return;

      if (voz.gravando) voz.pararEscuta();
      voz.pararFala();

      const historico: MensagemIA[] = [...mensagens, { role: 'user', content: conteudo }];
      setMensagens(historico);
      setTexto('');
      setErro(null);
      setCarregando(true);

      try {
        const resposta = await perguntarParaIA(historico);
        setMensagens([...historico, { role: 'assistant', content: resposta }]);
        if (ouvirRespostas) voz.falar(resposta);
      } catch (falha) {
        setErro(falha instanceof Error ? falha.message : 'Não consegui falar com o assistente.');
      } finally {
        setCarregando(false);
      }
    },
    [carregando, mensagens, ouvirRespostas, texto, voz],
  );

  enviarRef.current = enviar;

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [mensagens, carregando]);

  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 sm:px-5 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold font-display leading-tight">Assistente financeiro IA</h2>
            <p className="text-xs text-muted-foreground">
              Analisa seu planejamento e a fatura do cartão para orientar seus gastos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              if (ouvirRespostas) voz.pararFala();
              setOuvirRespostas(v => !v);
            }}
          >
            {ouvirRespostas ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {ouvirRespostas ? 'Áudio ligado' : 'Áudio desligado'}
          </Button>
          {mensagens.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground"
              onClick={() => {
                voz.pararFala();
                setMensagens([]);
                setErro(null);
              }}
            >
              <Trash2 className="h-4 w-4" />
              Nova conversa
            </Button>
          )}
        </div>
      </header>

      <div className="px-4 sm:px-5 py-4 space-y-3">
        {mensagens.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Pergunte sobre seu orçamento, contas pendentes, fatura do cartão ou saldo em conta. Você
              pode falar pelo microfone e ouvir a resposta em áudio.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGESTOES.map(sugestao => (
                <button
                  key={sugestao}
                  type="button"
                  onClick={() => enviar(sugestao)}
                  className="rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  {sugestao}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3 max-h-[420px] overflow-y-auto">
          {mensagens.map((mensagem, indice) => (
            <div
              key={indice}
              className={cn('flex gap-2.5', mensagem.role === 'user' ? 'justify-end' : 'justify-start')}
            >
              {mensagem.role === 'assistant' && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={cn(
                  'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  mensagem.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-sm'
                    : 'bg-secondary text-foreground rounded-bl-sm',
                )}
              >
                {mensagem.content}
              </div>
              {mensagem.role === 'user' && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {carregando && (
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Bot className="h-4 w-4" />
              </div>
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                consultando seus dados...
              </span>
            </div>
          )}
          <div ref={fimRef} />
        </div>

        {(erro || voz.erro) && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {erro || voz.erro}
          </p>
        )}

        <div className="flex items-end gap-2">
          <Textarea
            value={texto}
            onChange={evento => setTexto(evento.target.value)}
            onKeyDown={evento => {
              if (evento.key === 'Enter' && !evento.shiftKey) {
                evento.preventDefault();
                enviar();
              }
            }}
            placeholder="Escreva ou fale sua pergunta sobre o planejamento..."
            rows={2}
            className="min-h-[52px] resize-none"
          />

          {voz.suportaMicrofone && (
            <Button
              type="button"
              variant={voz.gravando ? 'destructive' : 'outline'}
              size="icon"
              title={voz.gravando ? 'Parar de ouvir' : 'Falar pelo microfone'}
              onClick={voz.alternarEscuta}
              className={cn('h-[52px] w-[52px] shrink-0', voz.gravando && 'animate-pulse')}
            >
              <Mic className="h-5 w-5" />
            </Button>
          )}

          <Button
            type="button"
            size="icon"
            title="Enviar"
            disabled={carregando || !texto.trim()}
            onClick={() => enviar()}
            className="h-[52px] w-[52px] shrink-0"
          >
            {carregando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
          </Button>
        </div>

        {!voz.suportaMicrofone && (
          <p className="text-[11px] text-muted-foreground">
            Para entrada por voz, use o Chrome ou o Edge. A leitura em áudio funciona nos principais
            navegadores.
          </p>
        )}
      </div>
    </section>
  );
};

export default AssistenteIA;
