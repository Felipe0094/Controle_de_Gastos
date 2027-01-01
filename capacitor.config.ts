import type { CapacitorConfig } from '@capacitor/cli';

// Empacota o app web (build em `dist`) como aplicativo Android nativo.
// O widget de tela inicial é implementado no projeto gerado em `android/`.
const config: CapacitorConfig = {
  appId: 'com.felipe.controledegastos',
  appName: 'Controle de Gastos',
  webDir: 'dist',
  plugins: {
    // As chamadas HTTP saem pela camada nativa do Android, o que evita o
    // bloqueio de CORS ao falar com as funções /api/* publicadas na Vercel.
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
