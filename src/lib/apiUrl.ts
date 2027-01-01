import { Capacitor } from '@capacitor/core';

// No navegador o app chama o próprio domínio, então basta o caminho relativo
// (ex.: /api/chat). Dentro do app Android os arquivos são servidos localmente,
// então o caminho relativo apontaria para o próprio aparelho: nesse caso
// usamos a URL do backend publicado, definida em VITE_API_BASE_URL.
const BASE = Capacitor.isNativePlatform()
  ? String(import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  : '';

export function apiUrl(caminho: string): string {
  return `${BASE}${caminho}`;
}
