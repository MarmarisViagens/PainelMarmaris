import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "super_admin" | "admin" | "gestor" | "vendedor" | "convidado";

export type Permission = {
  module_key: string;
  can_view: boolean;
  can_edit: boolean;
};

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  area_id: string | null;
  active: boolean;
};

export function useAuthProfile() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load(currentUser: User | null) {
      if (!currentUser) {
        if (cancelled) return;
        setProfile(null);
        setRole(null);
        setPermissions([]);
        setLoading(false);
        return;
      }

      const [{ data: profileRow }, { data: roleRows }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", currentUser.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", currentUser.id),
      ]);

      const roles = (roleRows ?? []).map((r) => r.role as AppRole);
      const priority: AppRole[] = ["super_admin", "admin", "gestor", "vendedor", "convidado"];
      const mainRole = priority.find((r) => roles.includes(r)) ?? null;

      let perms: Permission[] = [];
      if (mainRole) {
        const { data } = await supabase
          .from("role_permissions")
          .select("module_key, can_view, can_edit")
          .eq("role", mainRole);
        perms = data ?? [];
      }

      if (cancelled) return;
      setProfile((profileRow as Profile) ?? null);
      setRole(mainRole);
      setPermissions(perms);
      setLoading(false);
    }

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setUser(data.session?.user ?? null);
      void load(data.session?.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setUser(session?.user ?? null);
      setLoading(true);
      void load(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isAdmin = role === "admin" || role === "super_admin";
  const can = (moduleKey: string, kind: "view" | "edit" = "view") => {
    const p = permissions.find((x) => x.module_key === moduleKey);
    if (!p) return false;
    return kind === "edit" ? p.can_edit : p.can_view;
  };

  return { user, profile, role, permissions, loading, isAdmin, can };
}
