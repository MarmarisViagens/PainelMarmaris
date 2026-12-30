// Na versão estática, estas funções chamam o servidor do painel no Supabase
// (supabase/functions/painel) em vez do servidor do Lovable. Os nomes são os mesmos do original.
import { supabase } from "@/integrations/supabase/client";
import type { KommoAutomacoes } from "@/lib/kommoAutomacoes.functions";
import type { WaitingResult } from "@/lib/kommo-waiting.functions";

type Args<T> = { data?: T };

export async function servidor<R>(acao: string, dados: unknown = {}): Promise<R> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sua sessão expirou. Entre de novo.");
  let res: Response;
  try {
    res = await fetch(`${import.meta.env["VITE_SUPABASE_URL"]}/functions/v1/painel`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ acao, dados }),
    });
  } catch {
    throw new Error("Não consegui falar com o servidor. Confira a internet e tente de novo.");
  }
  const corpo = (await res.json().catch(() => null)) as (R & { erro?: string }) | null;
  if (!res.ok || !corpo) throw new Error(corpo?.erro ?? `O servidor não respondeu direito (erro ${res.status}).`);
  return corpo;
}

const acao = <E, R>(nome: string) => (args?: Args<E>) => servidor<R>(nome, args?.data);

type Ok = { ok: true };

// src/lib/admin-users.functions.ts
export const adminCreateUser = acao<Record<string, unknown>, Ok & { user_id: string }>("usuarios.criar");
export const adminUpdateUserAccount = acao<Record<string, unknown>, Ok>("usuarios.atualizar");
export const adminDeleteUser = acao<{ user_id: string }, Ok>("usuarios.excluir");

// src/lib/activity.functions.ts
export const undoActivity = acao<{ log_id: string; force?: boolean }, { ok: boolean; conflict: boolean }>("acoes.desfazer");

// src/lib/googleCalendar.functions.ts
export const startGoogleCalendarConnect = () =>
  servidor<{ authorizationUrl: string }>("agenda.iniciar", {
    endereco: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
  });
export const completeGoogleCalendarConnection = acao<{ code: string }, Ok>("agenda.concluir");
export const getGoogleCalendarStatus = acao<
  never,
  { connected: boolean; reconnectRequired: boolean; email: string | null; aviso: string | null }
>("agenda.situacao");
export const disconnectGoogleCalendar = acao<never, Ok>("agenda.desconectar");
export const syncGoogleCalendar = acao<
  never,
  { connected: boolean; reunioes: number; tarefas: number; reconnectRequired: boolean }
>("agenda.sincronizar");
export const listGoogleCalendarEvents = acao<
  never,
  { connected: boolean; reconnectRequired?: boolean; events: Record<string, unknown>[] }
>("agenda.listar");

// src/lib/voiceMeeting.functions.ts
export const interpretarReuniaoPorVoz = acao<Record<string, unknown>, Record<string, unknown>>("voz.interpretar");

// src/lib/kommo-waiting.functions.ts
export const getWaitingConversations = (args: { data: { since: string } }) =>
  servidor<WaitingResult>("kommo.atendimentos", args.data);

// src/lib/kommoAutomacoes.functions.ts
export const listarAutomacoesKommo = () => servidor<KommoAutomacoes>("kommo.automacoes");
