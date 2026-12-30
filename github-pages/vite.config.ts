// Versão estática do painel para o GitHub Pages (provisória).
// Gera dist/github-pages sem servidor: o que só lê o banco roda no navegador, com o login de quem usa.
// Uso: node node_modules/vite/bin/vite.js build --config github-pages/vite.config.ts
// No domínio próprio: MSYS_NO_PATHCONV=1 PAINEL_BASE=/ e o mesmo comando.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "..");
const src = resolve(raiz, "src");
const saida = resolve(raiz, "dist/github-pages");
// Endereço do site dentro do domínio. Na troca para admin.marmarisviagens.com: PAINEL_BASE=/ e um arquivo CNAME na gh-pages
const BASE = process.env["PAINEL_BASE"] ?? "/PainelMarmaris/";

const normal = (p: string) => p.replaceAll("\\", "/").replace(/\?.*$/, "");

// Código que só pode existir no servidor nunca entra no site: é trocado por versões sem chave.
const TROCAS: Array<[sufixo: string, destino: string]> = [
  // estas passam a usar o servidor no Supabase (supabase/functions/painel)
  ["/src/lib/admin-users.functions", "sem-servidor/servidor-supabase.ts"],
  ["/src/lib/activity.functions", "sem-servidor/servidor-supabase.ts"],
  ["/src/lib/googleCalendar.functions", "sem-servidor/servidor-supabase.ts"],
  ["/src/lib/voiceMeeting.functions", "sem-servidor/servidor-supabase.ts"],
  ["/src/lib/kommo-waiting.functions", "sem-servidor/servidor-supabase.ts"],
  ["/src/lib/kommoAutomacoes.functions", "sem-servidor/servidor-supabase.ts"],
  ["/src/lib/open-negotiations.functions", "sem-servidor/negociacoes.ts"],
  ["/src/integrations/supabase/client.server", "sem-servidor/client.server.ts"],
  ["/src/routes/api/public/kommo-sync", "sem-servidor/kommo-sync.ts"],
];

function semServidor(): Plugin {
  return {
    name: "marmaris-sem-servidor",
    enforce: "pre",
    resolveId(origem, quem) {
      if (origem === "@tanstack/react-start") return resolve(aqui, "sem-servidor/react-start.ts");
      if (origem === "@tanstack/react-start/server") return resolve(aqui, "sem-servidor/react-start-server.ts");
      const alvo = origem.startsWith("@/")
        ? resolve(src, origem.slice(2))
        : origem.startsWith(".") && quem
          ? resolve(dirname(normal(quem)), origem)
          : isAbsolute(origem) // o atalho "@/" já chega aqui trocado pelo caminho completo
            ? origem
            : null;
      if (!alvo) return null;
      const limpo = normal(alvo).replace(/\.tsx?$/, "");
      const troca = TROCAS.find(([sufixo]) => limpo === normal(raiz) + sufixo);
      if (!troca) return null;
      const destino = resolve(aqui, troca[1]);
      // a própria versão trocada pode reaproveitar partes do original
      return quem && normal(quem) === normal(destino) ? null : destino;
    },
    generateBundle(_opcoes, pacote) {
      // Trava: se algum módulo de servidor entrar no site, a geração falha.
      for (const item of Object.values(pacote)) {
        if (item.type !== "chunk") continue;
        for (const id of Object.keys(item.modules)) {
          const limpo = normal(id).replace(/\.tsx?$/, "");
          if (limpo.startsWith(normal(src)) && /\.server$/.test(limpo)) this.error(`módulo de servidor no site: ${id}`);
        }
      }
    },
  };
}

// O site fica em /PainelMarmaris/, então caminhos que começam em "/" precisam do prefixo.
function prefixarCaminhos(): Plugin {
  const trocas: Array<[arquivo: string, de: string, para: string]> = [
    ["/src/components/InstallPrompt.tsx", '"/sw.js"', `"${BASE}sw.js"`],
    ["/src/components/InstallPrompt.tsx", '"/icon-192.png"', `"${BASE}icon-192.png"`],
    ["/src/routes/__root.tsx", 'href="/"', `href="${BASE}"`],
    ["/src/assets/marmaris-logo.png.asset.json", '"/__l5e/', `"${BASE}__l5e/`],
  ];
  return {
    name: "marmaris-prefixo",
    enforce: "pre",
    transform(codigo, id) {
      const doArquivo = trocas.filter(([arquivo]) => normal(id) === normal(raiz) + arquivo);
      if (!doArquivo.length) return null;
      let novo = codigo;
      for (const [arquivo, de, para] of doArquivo) {
        if (!novo.includes(de)) this.error(`${arquivo}: não achei ${de}`);
        novo = novo.replaceAll(de, para);
      }
      return { code: novo, map: null };
    },
  };
}

function finalizar(): Plugin {
  return {
    name: "marmaris-finalizar",
    apply: "build",
    writeBundle() {
      // endereços internos (/dashboard, /auth) abrem pelo 404.html; .nojekyll libera a pasta __l5e
      copyFileSync(resolve(saida, "index.html"), resolve(saida, "404.html"));
      writeFileSync(resolve(saida, ".nojekyll"), "");
      const manifesto = resolve(saida, "manifest.webmanifest");
      const m = JSON.parse(readFileSync(manifesto, "utf8"));
      m.start_url = BASE;
      m.scope = BASE;
      for (const i of m.icons) i.src = BASE + i.src.replace(/^\//, "");
      writeFileSync(manifesto, JSON.stringify(m, null, 2) + "\n");
    },
  };
}

export default defineConfig({
  root: aqui,
  base: BASE,
  publicDir: resolve(raiz, "public"),
  // só lê github-pages/.env (valores públicos); o .env.local da raiz, com a chave secreta, fica de fora
  envDir: aqui,
  define: { "process.env": "{}" },
  resolve: {
    alias: { "@": src },
    dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
  },
  plugins: [semServidor(), prefixarCaminhos(), tailwindcss(), react(), finalizar()],
  build: { outDir: saida, emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 4000 },
  preview: { host: "localhost", port: 5184, strictPort: true },
});
