// A chave secreta do banco nunca vai para o site. Quem depende dela recebe um aviso claro.
const aviso = () => {
  throw new Error("Esta função ainda não funciona na versão do GitHub Pages.");
};

export const supabaseAdmin = new Proxy({} as Record<string, never>, { get: aviso });
