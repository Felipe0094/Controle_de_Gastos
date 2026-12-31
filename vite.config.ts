import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// Em produção quem responde /api/chat é a função serverless da Vercel (api/chat.ts).
// No dev, este middleware faz o mesmo papel, reaproveitando o MESMO arquivo do servidor,
// para a GEMINI_API_KEY nunca ser enviada ao navegador.
function apiChatDev(): Plugin {
  return {
    name: "api-chat-dev",
    configureServer(server) {
      server.middlewares.use("/api/chat", (req, res, next) => {
        if (req.method !== "POST") {
          next();
          return;
        }

        let corpo = "";
        req.on("data", (parte) => {
          corpo += parte;
        });
        req.on("end", async () => {
          const enviar = (status: number, dados: unknown) => {
            res.statusCode = status;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify(dados));
          };

          try {
            const { runChat } = await server.ssrLoadModule("/api/_lib/ai.ts");
            const entrada = corpo ? JSON.parse(corpo) : {};
            enviar(200, await runChat(entrada));
          } catch (erro) {
            console.error("[api/chat]", erro);
            enviar(500, {
              error: erro instanceof Error ? erro.message : "Falha ao falar com o assistente.",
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
    plugins: [react(), apiChatDev(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
