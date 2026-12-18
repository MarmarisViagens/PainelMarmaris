import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  adminCreateUser,
  adminUpdateUserAccount,
  adminDeleteUser,
} from "@/lib/admin-users.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile, type AppRole } from "@/hooks/useAuthProfile";
import IntegracaoGoogleAgenda from "@/components/IntegracaoGoogleAgenda";
import AcoesUsuario from "@/components/AcoesUsuario";
import SincronizacaoKommo from "@/components/SincronizacaoKommo";

const C = {
  turquesa: "#D62839",
  areia: "#FAF6F4",
  ink: "#26181C",
  inkSoft: "#84706F",
  card: "#FFFFFF",
  line: "#F0E2DF",
  good: "#1E8A5A",
  grad: "linear-gradient(115deg, #FFFDFC 0%, #FBEAE7 42%, #F3B7BC 74%, #D62839 110%)",
  gradInk: "#7A1226",
};

const MODULE_LABELS: Record<string, string> = {
  overview: "Visão Geral",
  tempo_etapas: "Tempo por Etapa",
  funnel: "Funil de Vendas",
  sellers: "Vendas",
  leads: "Leads e Origens",
  loss: "Motivos de Perda",
  marketing: "Marketing & Anúncios",
  goals: "Metas",
  maturidade: "Maturidade",
  okrs: "OKRs & KPIs",
  tasks: "Tarefas",
  chat: "Chat",
  conteudo: "Conteúdo",
  grupos: "Viagens em Grupo",
  org: "Organograma",
  kommo: "Conexão Kommo",
  kommo_ajustes: "Kommo ajustes",
  kommo_automacoes: "Automações Kommo",
  financeiro: "Gestão Financeira",
  settings: "Configurações",
};

const ROLES: { key: AppRole; label: string; hint: string }[] = [
  { key: "super_admin", label: "Super Admin", hint: "Controle geral do sistema, acima de todos os perfis" },
  { key: "admin", label: "Admin", hint: "Acesso total, inclusive configurações" },
  { key: "gestor", label: "Gestor", hint: "Acompanha e edita a operação comercial" },
  { key: "vendedor", label: "Vendedor", hint: "Consulta indicadores e gerencia tarefas" },
  { key: "convidado", label: "Convidado", hint: "Prestador de serviço externo, acesso restrito a demandas específicas" },
];

type AreaRow = { id: string; name: string; description: string | null };
type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  area_id: string | null;
  active: boolean;
  created_at: string;
};
type PermRow = { id: string; role: AppRole; module_key: string; can_view: boolean; can_edit: boolean };

const card: React.CSSProperties = {
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 14,
  padding: 18,
  marginBottom: 18,
};
const inputStyle: React.CSSProperties = {
  padding: "9px 11px",
  borderRadius: 9,
  border: `1px solid ${C.line}`,
  fontSize: 13.5,
  color: C.ink,
  background: "#fff",
  outline: "none",
};
const th: React.CSSProperties = {
  textAlign: "left",
  fontSize: 11.5,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: C.inkSoft,
  padding: "10px 10px",
  borderBottom: `1px solid ${C.line}`,
  whiteSpace: "nowrap",
};
const td: React.CSSProperties = {
  padding: "10px 10px",
  borderBottom: `1px solid ${C.line}`,
  fontSize: 13.5,
  color: C.ink,
};

export default function Configuracoes() {
  const { isAdmin, user, loading: authLoading } = useAuthProfile();
  const [tab, setTab] = useState<"users" | "areas" | "perms" | "integracoes" | "kommo">("users");
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [roles, setRoles] = useState<Record<string, AppRole>>({});
  const [perms, setPerms] = useState<PermRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [newArea, setNewArea] = useState({ name: "", description: "" });
  const [editingArea, setEditingArea] = useState<{ id: string; name: string; description: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [showNewUser, setShowNewUser] = useState(false);
  const [newUser, setNewUser] = useState<{
    full_name: string;
    email: string;
    password: string;
    role: AppRole;
    area_id: string;
  }>({ full_name: "", email: "", password: "", role: "vendedor", area_id: "" });
  const [editing, setEditing] = useState<
    { id: string; full_name: string; email: string; password: string } | null
  >(null);
  const [acoesDe, setAcoesDe] = useState<{ id: string; name: string } | null>(null);

  const createUserFn = useServerFn(adminCreateUser);
  const updateAccountFn = useServerFn(adminUpdateUserAccount);
  const deleteUserFn = useServerFn(adminDeleteUser);

  const notify = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const [a, p, r, rp] = await Promise.all([
      supabase.from("areas").select("*").order("name"),
      supabase.from("profiles").select("*").order("created_at"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("role_permissions").select("*"),
    ]);
    setAreas((a.data as AreaRow[]) ?? []);
    setProfiles((p.data as ProfileRow[]) ?? []);
    const map: Record<string, AppRole> = {};
    for (const row of r.data ?? []) map[row.user_id as string] = row.role as AppRole;
    setRoles(map);
    setPerms((rp.data as PermRow[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const moduleKeys = useMemo(
    () => Array.from(new Set(perms.map((p) => p.module_key).filter((k) => k !== "kommo"))).sort(
      (x, y) => Object.keys(MODULE_LABELS).indexOf(x) - Object.keys(MODULE_LABELS).indexOf(y),
    ),
    [perms],
  );

  async function updateProfile(id: string, patch: Partial<ProfileRow>) {
    const { error } = await supabase.from("profiles").update(patch).eq("id", id);
    if (error) return notify("Erro ao salvar: " + error.message);
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    notify("Usuário atualizado.");
  }

  async function changeRole(userId: string, role: AppRole) {
    const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (delErr) return notify("Erro ao alterar papel: " + delErr.message);
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
    if (error) return notify("Erro ao alterar papel: " + error.message);
    setRoles((prev) => ({ ...prev, [userId]: role }));
    notify("Papel atualizado.");
  }

  async function submitNewUser(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!newUser.full_name.trim() || !newUser.email.trim() || newUser.password.length < 8) {
      return notify("Preencha nome, e-mail e uma senha com pelo menos 8 caracteres.");
    }
    setBusy(true);
    try {
      await createUserFn({
        data: {
          full_name: newUser.full_name.trim(),
          email: newUser.email.trim(),
          password: newUser.password,
          role: newUser.role,
          area_id: newUser.area_id || null,
        },
      });
      setNewUser({ full_name: "", email: "", password: "", role: "vendedor", area_id: "" });
      setShowNewUser(false);
      await load();
      notify("Usuário criado.");
    } catch (err) {
      notify("Erro ao criar usuário: " + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || busy) return;
    if (editing.password && editing.password.length < 8) {
      return notify("A nova senha precisa ter pelo menos 8 caracteres.");
    }
    setBusy(true);
    try {
      const original = profiles.find((p) => p.id === editing.id);
      await updateAccountFn({
        data: {
          user_id: editing.id,
          ...(editing.email && editing.email !== original?.email ? { email: editing.email } : {}),
          ...(editing.password ? { password: editing.password } : {}),
        },
      });
      if (editing.full_name && editing.full_name !== original?.full_name) {
        await updateProfile(editing.id, { full_name: editing.full_name });
      }
      setProfiles((prev) =>
        prev.map((p) => (p.id === editing.id ? { ...p, email: editing.email || p.email } : p)),
      );
      setEditing(null);
      notify("Dados de acesso atualizados.");
    } catch (err) {
      notify("Erro ao atualizar: " + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeUser(id: string, name: string) {
    if (busy) return;
    if (!window.confirm(`Excluir definitivamente o usuário ${name}?`)) return;
    setBusy(true);
    try {
      await deleteUserFn({ data: { user_id: id } });
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      notify("Usuário excluído.");
    } catch (err) {
      notify("Erro ao excluir: " + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }



  async function addArea(e: React.FormEvent) {
    e.preventDefault();
    if (!newArea.name.trim()) return;
    const { data, error } = await supabase
      .from("areas")
      .insert({ name: newArea.name.trim(), description: newArea.description.trim() || null })
      .select()
      .single();
    if (error) return notify("Erro ao criar área: " + error.message);
    setAreas((prev) => [...prev, data as AreaRow].sort((a, b) => a.name.localeCompare(b.name)));
    setNewArea({ name: "", description: "" });
    notify("Área criada.");
  }

  async function saveAreaEdit() {
    if (!editingArea) return;
    const name = editingArea.name.trim();
    if (!name) return notify("Informe o nome da área.");
    const description = editingArea.description.trim() || null;
    const { error } = await supabase
      .from("areas")
      .update({ name, description })
      .eq("id", editingArea.id);
    if (error) return notify("Erro ao salvar área: " + error.message);
    setAreas((prev) =>
      prev
        .map((a) => (a.id === editingArea.id ? { ...a, name, description } : a))
        .sort((x, y) => x.name.localeCompare(y.name)),
    );
    setEditingArea(null);
    notify("Área atualizada.");
  }

  async function removeArea(id: string) {

    const { error } = await supabase.from("areas").delete().eq("id", id);
    if (error) return notify("Erro ao excluir área: " + error.message);
    setAreas((prev) => prev.filter((a) => a.id !== id));
    setProfiles((prev) => prev.map((p) => (p.area_id === id ? { ...p, area_id: null } : p)));
    notify("Área excluída.");
  }

  async function togglePerm(row: PermRow, field: "can_view" | "can_edit") {
    const next = !row[field];
    const patch: Partial<PermRow> = { [field]: next } as Partial<PermRow>;
    if (field === "can_view" && !next) patch.can_edit = false;
    if (field === "can_edit" && next) patch.can_view = true;
    const { error } = await supabase.from("role_permissions").update(patch).eq("id", row.id);
    if (error) return notify("Erro ao salvar permissão: " + error.message);
    setPerms((prev) => prev.map((p) => (p.id === row.id ? { ...p, ...patch } : p)));
  }

  if (authLoading || loading) {
    return <div style={{ color: C.inkSoft, fontSize: 14 }}>Carregando configurações…</div>;
  }

  const tabs = [
    { key: "users" as const, label: `Usuários (${profiles.length})` },
    { key: "areas" as const, label: `Áreas (${areas.length})` },
    { key: "perms" as const, label: "Permissões por perfil" },
    { key: "integracoes" as const, label: "Integrações" },
    { key: "kommo" as const, label: "Sincronização Kommo" },
  ];

  return (
    <div>
      {!isAdmin && (
        <div
          style={{
            ...card,
            background: "#FEF3C7",
            borderColor: "#FDE68A",
            color: "#92400E",
            fontSize: 13.5,
          }}
        >
          Você está vendo as configurações em modo leitura. Apenas administradores podem alterar
          usuários, áreas e permissões.
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: "9px 14px",
              borderRadius: 10,
              border: `1px solid ${tab === t.key ? "transparent" : C.line}`,
              background: tab === t.key ? C.grad : "#fff",
              color: tab === t.key ? C.gradInk : C.ink,
              fontWeight: tab === t.key ? 800 : 600,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "integracoes" && <IntegracaoGoogleAgenda />}
      {tab === "kommo" && <SincronizacaoKommo isAdmin={isAdmin} />}

      {tab === "users" && (
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: 15, color: C.ink, marginBottom: 4 }}>
            Usuários do sistema
          </div>
          <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 14 }}>
            Cadastre novos usuários direto por aqui (o acesso já entra confirmado) ou edite nome,
            e-mail, senha, área, perfil e status dos existentes.
          </div>

          {isAdmin && (
            <div style={{ marginBottom: 16 }}>
              <button
                onClick={() => setShowNewUser((v) => !v)}
                style={{
                  padding: "9px 15px",
                  borderRadius: 10,
                  border: "none",
                  background: C.grad,
                  color: C.gradInk,
                  fontWeight: 800,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                {showNewUser ? "Cancelar" : "+ Novo usuário"}
              </button>

              {showNewUser && (
                <form
                  onSubmit={submitNewUser}
                  style={{
                    marginTop: 12,
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    alignItems: "center",
                    background: C.areia,
                    border: `1px solid ${C.line}`,
                    borderRadius: 12,
                    padding: 12,
                  }}
                >
                  <input
                    style={{ ...inputStyle, width: 180 }}
                    placeholder="Nome completo"
                    maxLength={120}
                    value={newUser.full_name}
                    onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                  />
                  <input
                    style={{ ...inputStyle, width: 220 }}
                    placeholder="E-mail"
                    type="email"
                    maxLength={255}
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  />
                  <input
                    style={{ ...inputStyle, width: 170 }}
                    placeholder="Senha (mín. 8)"
                    type="text"
                    maxLength={72}
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  />
                  <select
                    style={{ ...inputStyle, width: 140 }}
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value as AppRole })}
                  >
                    {ROLES.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <select
                    style={{ ...inputStyle, width: 150 }}
                    value={newUser.area_id}
                    onChange={(e) => setNewUser({ ...newUser, area_id: e.target.value })}
                  >
                    <option value="">— sem área —</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={busy}
                    style={{
                      padding: "9px 16px",
                      borderRadius: 9,
                      border: "none",
                      background: C.turquesa,
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: 13.5,
                      cursor: busy ? "wait" : "pointer",
                    }}
                  >
                    {busy ? "Criando…" : "Criar usuário"}
                  </button>
                </form>
              )}
            </div>
          )}

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={th}>Nome</th>
                  <th style={th}>E-mail</th>
                  <th style={th}>Área</th>
                  <th style={th}>Perfil</th>
                  <th style={th}>Status</th>
                  {isAdmin && <th style={th}>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.id}>
                    <td style={td}>
                      <input
                        style={{ ...inputStyle, width: 170 }}
                        defaultValue={p.full_name}
                        disabled={!isAdmin}
                        onBlur={(e) => {
                          if (e.target.value !== p.full_name)
                            void updateProfile(p.id, { full_name: e.target.value });
                        }}
                      />
                      {p.id === user?.id && (
                        <span style={{ marginLeft: 8, fontSize: 11.5, color: C.turquesa, fontWeight: 700 }}>
                          você
                        </span>
                      )}
                    </td>
                    <td style={{ ...td, color: C.inkSoft }}>{p.email}</td>
                    <td style={td}>
                      <select
                        style={{ ...inputStyle, width: 150 }}
                        value={p.area_id ?? ""}
                        disabled={!isAdmin}
                        onChange={(e) => void updateProfile(p.id, { area_id: e.target.value || null })}
                      >
                        <option value="">— sem área —</option>
                        {areas.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={td}>
                      <select
                        style={{ ...inputStyle, width: 130 }}
                        value={roles[p.id] ?? "vendedor"}
                        disabled={!isAdmin}
                        onChange={(e) => void changeRole(p.id, e.target.value as AppRole)}
                      >
                        {ROLES.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={td}>
                      <button
                        disabled={!isAdmin}
                        onClick={() => void updateProfile(p.id, { active: !p.active })}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 999,
                          border: "none",
                          cursor: isAdmin ? "pointer" : "default",
                          fontSize: 12,
                          fontWeight: 700,
                          background: p.active ? "#E8F5EF" : "#FDECEE",
                          color: p.active ? C.good : "#9E1B2E",
                        }}
                      >
                        {p.active ? "Ativo" : "Inativo"}
                      </button>
                    </td>
                    {isAdmin && (
                      <td style={td}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onClick={() => setAcoesDe({ id: p.id, name: p.full_name || p.email })}
                            style={{
                              padding: "6px 12px",
                              borderRadius: 8,
                              border: `1px solid ${C.line}`,
                              background: "#fff",
                              color: C.ink,
                              fontSize: 12.5,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Ações
                          </button>
                          <button
                            onClick={() =>
                              setEditing({ id: p.id, full_name: p.full_name, email: p.email, password: "" })
                            }
                            style={{
                              padding: "6px 12px",
                              borderRadius: 8,
                              border: `1px solid ${C.line}`,
                              background: "#fff",
                              color: C.ink,
                              fontSize: 12.5,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Editar acesso
                          </button>
                          {p.id !== user?.id && (
                            <button
                              onClick={() => void removeUser(p.id, p.full_name || p.email)}
                              style={{
                                padding: "6px 12px",
                                borderRadius: 8,
                                border: `1px solid ${C.line}`,
                                background: "#fff",
                                color: "#9E1B2E",
                                fontSize: 12.5,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              Excluir
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {profiles.length === 0 && (
                  <tr>
                    <td style={{ ...td, color: C.inkSoft }} colSpan={6}>
                      Nenhum usuário cadastrado ainda.
                    </td>
                  </tr>
                )}

              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "areas" && (
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: 15, color: C.ink, marginBottom: 14 }}>
            Áreas da empresa
          </div>
          {isAdmin && (
            <form onSubmit={addArea} style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
              <input
                style={{ ...inputStyle, flex: "0 0 200px" }}
                placeholder="Nome da área"
                value={newArea.name}
                onChange={(e) => setNewArea({ ...newArea, name: e.target.value })}
              />
              <input
                style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                placeholder="Descrição (opcional)"
                value={newArea.description}
                onChange={(e) => setNewArea({ ...newArea, description: e.target.value })}
              />
              <button
                type="submit"
                style={{
                  padding: "9px 16px",
                  borderRadius: 9,
                  border: "none",
                  background: C.grad,
                  color: C.gradInk,
                  fontWeight: 800,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                Adicionar
              </button>
            </form>
          )}
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>Área</th>
                <th style={th}>Descrição</th>
                <th style={th}>Pessoas</th>
                {isAdmin && <th style={th}></th>}
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => {
                const editing = editingArea?.id === a.id;
                return (
                <tr key={a.id}>
                  <td style={{ ...td, fontWeight: 700 }}>
                    {editing ? (
                      <input
                        style={{ ...inputStyle, width: "100%" }}
                        value={editingArea!.name}
                        onChange={(e) => setEditingArea({ ...editingArea!, name: e.target.value })}
                      />
                    ) : (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {a.name}
                        {isAdmin && (
                          <button
                            type="button"
                            title="Editar área"
                            aria-label={`Editar área ${a.name}`}
                            onClick={() =>
                              setEditingArea({ id: a.id, name: a.name, description: a.description ?? "" })
                            }
                            style={{
                              border: "none",
                              background: "transparent",
                              padding: 2,
                              lineHeight: 0,
                              cursor: "pointer",
                              color: C.inkSoft,
                            }}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                  <td style={{ ...td, color: C.inkSoft }}>
                    {editing ? (
                      <input
                        style={{ ...inputStyle, width: "100%" }}
                        value={editingArea!.description}
                        onChange={(e) => setEditingArea({ ...editingArea!, description: e.target.value })}
                      />
                    ) : (
                      (a.description ?? "—")
                    )}
                  </td>
                  <td style={td}>{profiles.filter((p) => p.area_id === a.id).length}</td>
                  {isAdmin && (
                    <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                      {editing ? (
                        <>
                          <button
                            onClick={() => void saveAreaEdit()}
                            style={{
                              padding: "6px 12px",
                              borderRadius: 8,
                              border: "none",
                              background: C.grad,
                              color: C.gradInk,
                              fontSize: 12.5,
                              fontWeight: 800,
                              cursor: "pointer",
                              marginRight: 8,
                            }}
                          >
                            Salvar
                          </button>
                          <button
                            onClick={() => setEditingArea(null)}
                            style={{
                              padding: "6px 12px",
                              borderRadius: 8,
                              border: `1px solid ${C.line}`,
                              background: "#fff",
                              color: C.inkSoft,
                              fontSize: 12.5,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => void removeArea(a.id)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 8,
                            border: `1px solid ${C.line}`,
                            background: "#fff",
                            color: "#9E1B2E",
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          Excluir
                        </button>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}

            </tbody>
          </table>
        </div>
      )}

      {tab === "perms" && (
        <div>
          {ROLES.map((r) => (
            <div key={r.key} style={card}>
              <div style={{ fontWeight: 800, fontSize: 15, color: C.ink }}>{r.label}</div>
              <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 12 }}>{r.hint}</div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={th}>Módulo</th>
                    <th style={{ ...th, width: 110 }}>Visualizar</th>
                    <th style={{ ...th, width: 110 }}>Editar</th>
                  </tr>
                </thead>
                <tbody>
                  {moduleKeys.map((key) => {
                    const row = perms.find((p) => p.role === r.key && p.module_key === key);
                    if (!row) return null;
                    return (
                      <tr key={key}>
                        <td style={td}>{MODULE_LABELS[key] ?? key}</td>
                        <td style={td}>
                          <input
                            type="checkbox"
                            checked={row.can_view}
                            disabled={!isAdmin}
                            onChange={() => void togglePerm(row, "can_view")}
                            style={{ width: 17, height: 17, accentColor: C.turquesa, cursor: isAdmin ? "pointer" : "default" }}
                          />
                        </td>
                        <td style={td}>
                          <input
                            type="checkbox"
                            checked={row.can_edit}
                            disabled={!isAdmin}
                            onChange={() => void togglePerm(row, "can_edit")}
                            style={{ width: 17, height: 17, accentColor: C.turquesa, cursor: isAdmin ? "pointer" : "default" }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(28,14,18,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 60,
            padding: 20,
          }}
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={saveAccount}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 16,
              padding: 22,
              width: "min(420px, 100%)",
              border: `1px solid ${C.line}`,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 16, color: C.ink }}>Editar acesso</div>
            <label style={{ fontSize: 12, color: C.inkSoft }}>Nome</label>
            <input
              style={inputStyle}
              maxLength={120}
              value={editing.full_name}
              onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
            />
            <label style={{ fontSize: 12, color: C.inkSoft }}>E-mail</label>
            <input
              style={inputStyle}
              type="email"
              maxLength={255}
              value={editing.email}
              onChange={(e) => setEditing({ ...editing, email: e.target.value })}
            />
            <label style={{ fontSize: 12, color: C.inkSoft }}>
              Nova senha (deixe em branco para manter)
            </label>
            <input
              style={inputStyle}
              type="text"
              maxLength={72}
              value={editing.password}
              onChange={(e) => setEditing({ ...editing, password: e.target.value })}
            />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button
                type="button"
                onClick={() => setEditing(null)}
                style={{
                  padding: "9px 14px",
                  borderRadius: 9,
                  border: `1px solid ${C.line}`,
                  background: "#fff",
                  color: C.ink,
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                style={{
                  padding: "9px 16px",
                  borderRadius: 9,
                  border: "none",
                  background: C.turquesa,
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: busy ? "wait" : "pointer",
                }}
              >
                {busy ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {acoesDe && (
        <AcoesUsuario userId={acoesDe.id} userName={acoesDe.name} onClose={() => setAcoesDe(null)} />
      )}

      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 22,
            right: 22,
            background: "#221317",
            color: "#fff",
            padding: "11px 16px",
            borderRadius: 10,
            fontSize: 13,
            boxShadow: "0 10px 26px rgba(0,0,0,.25)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
