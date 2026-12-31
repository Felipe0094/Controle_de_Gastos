import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// Em produção quem responde /api/* são as funções serverless da Vercel
// (api/chat.ts e api/extrato.ts). No dev, este middleware faz o mesmo papel
// reaproveitando os MESMOS arquivos do servidor, para a GEMINI_API_KEY nunca ser
// enviada ao navegador.
const ROTAS_API = ["/api/chat", "/api/extrato"];

function apiDev(): Plugin {
  return {
    name: "api-dev",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rota = (req.url || "").split("?")[0];
        if (!ROTAS_API.includes(rota)) {
          next();
          return;
        }

        let corpo = "";
        req.on("data", (parte) => {
          corpo += parte;
        });
        req.on("end", async () => {
          const responder = {
            statusCode: 200,
            status(codigo: number) {
              this.statusCode = codigo;
              return this;
            },
            json(dados: unknown) {
              res.statusCode = this.statusCode;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify(dados));
            },
          };

          try {
            const modulo = await server.ssrLoadModule(`${rota}.ts`);
            const entrada = corpo ? JSON.parse(corpo) : undefined;
            await modulo.default({ method: req.method, body: entrada }, responder);
          } catch (erro) {
            console.error(`[${rota}]`, erro);
            responder.status(500).json({
              error: erro instanceof Error ? erro.message : "Falha no servidor de desenvolvimento.",
            });
          }
        });
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Carrega o .env.local para dentro de process.env, que é onde o servidor lê a chave.
  const env = loadEnv(mode, process.cwd(), "");
  if (!process.env.GEMINI_API_KEY && env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }

  return {
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), apiDev(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
