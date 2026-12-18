import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const UNDOABLE = [
  "task_boards",
  "task_board_members",
  "content_items",
  "content_comments",
  "meetings",
  "meeting_participants",
  "notes",
  "kommo_issues",
  "kommo_issue_comments",
  "kommo_issue_occurrences",
  "area_maturity",
  "areas",
  "profiles",
  "user_roles",
  "role_permissions",
] as const;

const schema = z.object({
  log_id: z.string().uuid(),
  force: z.boolean().optional(),
});

function stripVolatile(row: Record<string, unknown> | null) {
  if (!row) return null;
  const { updated_at: _u, ...rest } = row as Record<string, unknown>;
  return rest;
}

export const undoActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => schema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: log, error: logErr } = await supabaseAdmin
      .from("activity_log")
      .select("*")
      .eq("id", data.log_id)
      .maybeSingle();
    if (logErr || !log) throw new Error("Ação não encontrada.");
    if (log.undone_at) throw new Error("Esta ação já foi desfeita.");

    if (log.actor_id !== context.userId) {
      const { data: isAdmin } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (isAdmin !== true) throw new Error("Sem permissão para desfazer ações de outro usuário.");
    }

    const table = log.table_name as (typeof UNDOABLE)[number];
    if (!UNDOABLE.includes(table)) throw new Error("Esta ação não pode ser desfeita.");
    if (!log.record_id) throw new Error("Esta ação não pode ser desfeita.");

    const before = (log.before ?? null) as Record<string, unknown> | null;
    const after = (log.after ?? null) as Record<string, unknown> | null;

    const { data: current } = await supabaseAdmin
      .from(table)
      .select("*")
      .eq("id", log.record_id)
      .maybeSingle();

    if (log.action === "insert") {
      if (!current) throw new Error("O registro já não existe mais.");
      const { error } = await supabaseAdmin.from(table).delete().eq("id", log.record_id);
      if (error) throw new Error(error.message);
    } else if (log.action === "delete") {
      if (current) throw new Error("Já existe um registro com esse identificador.");
      const { error } = await supabaseAdmin.from(table).insert(before as never);
      if (error) throw new Error(error.message);
    } else {
      if (!current) throw new Error("O registro já não existe mais.");
      if (
        !data.force &&
        JSON.stringify(stripVolatile(current as Record<string, unknown>)) !==
          JSON.stringify(stripVolatile(after))
      ) {
        return { ok: false as const, conflict: true as const };
      }
      const patch = { ...(before as Record<string, unknown>) };
      delete patch['id'];
      delete patch['created_at'];
      const { error } = await supabaseAdmin.from(table).update(patch as never).eq("id", log.record_id);
      if (error) throw new Error(error.message);
    }

    await supabaseAdmin
      .from("activity_log")
      .update({ undone_at: new Date().toISOString(), undone_by: context.userId })
      .eq("id", log.id);

    return { ok: true as const, conflict: false as const };
  });
