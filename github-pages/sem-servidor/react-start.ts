// Substitui @tanstack/react-start na versão estática: a "função de servidor" roda no navegador,
// usando a sessão de quem está logado. O banco continua aplicando as regras de acesso (RLS).
import { supabase } from "@/integrations/supabase/client";

type Validador = ((entrada: unknown) => unknown) | { parse: (entrada: unknown) => unknown };
type Contexto = { supabase: typeof supabase; userId: string; claims: Record<string, unknown> };
type Tratador = (args: { data: unknown; context: Contexto | Record<string, never> }) => unknown;

async function contextoDoLogin(): Promise<Contexto> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) throw new Error("Sua sessão expirou. Entre de novo.");
  return { supabase, userId: data.claims.sub, claims: data.claims };
}

export function createServerFn(_opcoes?: unknown) {
  let validador: Validador | null = null;
  let exigeLogin = false;
  const construtor = {
    middleware(lista: unknown[]) {
      exigeLogin = lista.length > 0;
      return construtor;
    },
    inputValidator(v: Validador) {
      validador = v;
      return construtor;
    },
    handler(tratador: Tratador) {
      return async (args?: { data?: unknown }) => {
        const data = !validador
          ? args?.data
          : typeof validador === "function"
            ? validador(args?.data)
            : validador.parse(args?.data);
        return tratador({ data, context: exigeLogin ? await contextoDoLogin() : {} });
      };
    },
  };
  return construtor;
}

export function useServerFn<T>(fn: T): T {
  return fn;
}

export function createMiddleware(_opcoes?: unknown) {
  const m = { middleware: () => m, inputValidator: () => m, client: () => m, server: () => m };
  return m;
}
