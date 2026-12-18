import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Send,
  MessageSquare,
  ArrowLeft,
  Plus,
  ChevronRight,
  ChevronDown,
  Paperclip,
  Smile,
  X,
  Pin,
  Star,
  Reply,
  Forward,
  Users,
  Image as ImageIcon,
  FileText,
  Bold,
  Italic,
  MoreVertical,
  Hash,
  Mic,
  Square,


} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthProfile } from "@/hooks/useAuthProfile";
import { usePresence } from "@/hooks/usePresence";

const C = {
  turquesa: "#D62839",
  turquesaDark: "#9E1B2E",
  ink: "#26181C",
  inkSoft: "#84706F",
  card: "#FFFFFF",
  line: "#F0E2DF",
  areia: "#FAF6F4",
};

type Contact = { id: string; full_name: string };
type Group = { id: string; name: string; created_by: string };
type Reactions = Record<string, string[]>;
type Message = {
  id: string;
  sender_id: string;
  recipient_id: string | null;
  group_id: string | null;
  content: string;
  read_at: string | null;
  created_at: string;
  reply_to: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  reactions: Reactions | null;
  forwarded: boolean;
  thread_id?: string | null;
};
type Flag = { message_id: string; favorite: boolean; pinned: boolean };
type Pin = { id: string; peer_id: string | null; group_id: string | null };
type Thread = {
  id: string;
  title: string;
  created_by: string;
  peer_id: string | null;
  group_id: string | null;
  created_at: string;
};
type Active = { type: "user" | "group" | "thread"; id: string } | null;

const AVATAR_COLORS = ["#D62839", "#9E1B2E", "#1E8A5A", "#B45309", "#3B5BA5", "#7A4E9E", "#0E7490"];
const EMOJIS = ["😀", "😂", "😍", "😅", "👍", "🙏", "🎉", "🔥", "❤️", "😢", "😮", "✅"];
const REACOES = ["👍", "❤️", "😂", "🎉", "😮", "🙏"];

function avatarColor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 9973;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1] ?? "") : "";
  return (first.charAt(0) + last.charAt(0)).toUpperCase() || "?";
}

function timeLabel(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) +
        " " +
        d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function Avatar({ name, size = 28, square = false }: { name: string; size?: number; square?: boolean }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: square ? 8 : "50%",
        background: avatarColor(name),
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: size * 0.4,
        flexShrink: 0,
      }}
    >
      {initials(name)}
    </div>
  );
}

function Attachment({ path, name, type }: { path: string; name: string | null; type: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.storage.from("chat-files").createSignedUrl(path, 3600);
      if (alive) setUrl(data?.signedUrl ?? null);
    })();
    return () => {
      alive = false;
    };
  }, [path]);
  const isImg = (type ?? "").startsWith("image/");
  const isAudio = (type ?? "").startsWith("audio/");
  if (!url) return <div style={{ fontSize: 12, color: C.inkSoft }}>Carregando anexo...</div>;
  if (isAudio)
    return <audio controls src={url} style={{ width: 230, maxWidth: "100%", display: "block" }} />;
  if (isImg)
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img src={url} alt={name ?? "Imagem"} style={{ maxWidth: 240, borderRadius: 10, display: "block" }} />
      </a>
    );

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 8px",
        borderRadius: 8,
        background: "rgba(0,0,0,.06)",
        color: "inherit",
        textDecoration: "none",
        fontSize: 12.5,
      }}
    >
      <FileText size={15} />
      {name ?? "Arquivo"}
    </a>
  );
}

function Section({
  title,
  icon,
  open,
  onToggle,
  count,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "8px 12px",
          background: C.areia,
          border: "none",
          borderBottom: `1px solid ${C.line}`,
          cursor: "pointer",
          color: C.inkSoft,
          fontSize: 11.5,
          fontWeight: 700,
          letterSpacing: 0.4,
          textTransform: "uppercase",
        }}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        {icon}
        <span style={{ flex: 1, textAlign: "left" }}>{title}</span>
        <span>{count}</span>
      </button>
      {open && children}
    </div>
  );
}

export default function ChatInterno() {
  const { user } = useAuthProfile();
  const meId = user?.id ?? null;
  const { statusOf } = usePresence(meId);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [active, setActive] = useState<Active>(null);
  const [painel, setPainel] = useState<"fav" | "midia" | null>(null);

  const [busca, setBusca] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [openSec, setOpenSec] = useState({ fix: true, threads: true, grupos: true, users: true });
  const [novaThread, setNovaThread] = useState(false);
  const [threadTitulo, setThreadTitulo] = useState("");
  const [novoGrupo, setNovoGrupo] = useState(false);
  const [grupoNome, setGrupoNome] = useState("");
  const [grupoMembros, setGrupoMembros] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; msg: Message } | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [gravando, setGravando] = useState(false);
  const [segGrav, setSegGrav] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelRecRef = useRef(false);
  const timerRecRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const fimRef = useRef<HTMLDivElement | null>(null);
  const inputFileRef = useRef<HTMLInputElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 820);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const loadAll = useCallback(async () => {
    if (!meId) return;
    const [dir, grp, msg, pin, flg, thr] = await Promise.all([
      supabase.rpc("chat_directory"),
      supabase.from("chat_groups").select("id,name,created_by"),
      supabase.from("chat_messages").select("*").order("created_at", { ascending: true }).limit(1500),
      supabase.from("chat_pins").select("id,peer_id,group_id"),
      supabase.from("chat_message_flags").select("message_id,favorite,pinned"),
      supabase
        .from("chat_threads")
        .select("id,title,created_by,peer_id,group_id,created_at")
        .order("created_at", { ascending: false }),
    ]);
    const list = ((dir.data as Contact[] | null) ?? []).filter((c) => c.id !== meId);
    list.sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"));
    setContacts(list);
    setGroups((grp.data as Group[] | null) ?? []);
    setMessages((msg.data as unknown as Message[] | null) ?? []);
    setPins((pin.data as Pin[] | null) ?? []);
    setFlags((flg.data as Flag[] | null) ?? []);
    setThreads((thr.data as Thread[] | null) ?? []);
  }, [meId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!meId) return;
    const channel = supabase
      .channel("chat_stream")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => void loadAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_group_members" }, () => void loadAll())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [meId, loadAll]);

  const nomeDe = useCallback(
    (id: string) => contacts.find((c) => c.id === id)?.full_name ?? (id === meId ? "Você" : "Usuário"),
    [contacts, meId],
  );

  const conversa = useMemo(() => {
    if (!active) return [];
    if (active.type === "thread") return messages.filter((m) => m.thread_id === active.id);
    if (active.type === "group") return messages.filter((m) => m.group_id === active.id && !m.thread_id);
    return messages.filter(
      (m) =>
        !m.group_id &&
        !m.thread_id &&
        ((m.sender_id === meId && m.recipient_id === active.id) ||
          (m.sender_id === active.id && m.recipient_id === meId)),
    );
  }, [messages, active, meId]);

  const threadUltima = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of messages) {
      if (!m.thread_id) continue;
      const t = new Date(m.created_at).getTime();
      if (t > (map.get(m.thread_id) ?? 0)) map.set(m.thread_id, t);
    }
    return map;
  }, [messages]);

  const threadsLista = useMemo(() => {
    const qq = busca.trim().toLowerCase();
    return threads
      .filter((t) => !qq || t.title.toLowerCase().includes(qq))
      .slice()
      .sort(
        (a, b) =>
          (threadUltima.get(b.id) ?? new Date(b.created_at).getTime()) -
          (threadUltima.get(a.id) ?? new Date(a.created_at).getTime()),
      );
  }, [threads, busca, threadUltima]);

  const threadsDaConversa = useMemo(() => {
    if (!active || active.type === "thread") return [] as Thread[];
    if (active.type === "group") return threads.filter((t) => t.group_id === active.id);
    return threads.filter(
      (t) =>
        !t.group_id &&
        ((t.created_by === meId && t.peer_id === active.id) ||
          (t.created_by === active.id && t.peer_id === meId)),
    );
  }, [threads, active, meId]);

  const threadAtiva = active?.type === "thread" ? (threads.find((t) => t.id === active.id) ?? null) : null;

  useEffect(() => {
    setPainel(null);
  }, [active]);


  const favoritasDaConversa = useMemo(
    () => conversa.filter((m) => flags.some((f) => f.message_id === m.id && f.favorite)),
    [conversa, flags],
  );

  const midiaDaConversa = useMemo(() => {
    const anexos = conversa.filter((m) => m.attachment_url);
    const links: { id: string; url: string; from: string; created_at: string }[] = [];
    for (const m of conversa) {
      const found = m.content?.match(/https?:\/\/[^\s]+/g);
      if (found) for (const u of found) links.push({ id: m.id + u, url: u, from: m.sender_id, created_at: m.created_at });
    }
    return { anexos, links };
  }, [conversa]);


  const resumo = useMemo(() => {
    const map = new Map<string, { last: Message | null; unread: number }>();
    for (const c of contacts) map.set("u:" + c.id, { last: null, unread: 0 });
    for (const g of groups) map.set("g:" + g.id, { last: null, unread: 0 });
    for (const m of messages) {
      if (m.thread_id) continue;
      const key = m.group_id ? "g:" + m.group_id : "u:" + (m.sender_id === meId ? m.recipient_id : m.sender_id);
      const entry = map.get(key);
      if (!entry) continue;
      if (!entry.last || new Date(m.created_at) > new Date(entry.last.created_at)) entry.last = m;
      if (!m.group_id && m.recipient_id === meId && !m.read_at) entry.unread += 1;
    }
    return map;
  }, [messages, contacts, groups, meId]);

  const isPinned = useCallback(
    (type: "user" | "group", id: string) =>
      pins.some((p) => (type === "user" ? p.peer_id === id : p.group_id === id)),
    [pins],
  );

  const q = busca.trim().toLowerCase();

  const tempoDe = useCallback(
    (type: "user" | "group", id: string) => {
      const last = resumo.get((type === "user" ? "u:" : "g:") + id)?.last;
      return last ? new Date(last.created_at).getTime() : 0;
    },
    [resumo],
  );

  const usuariosLista = contacts
    .filter((c) => (!q || c.full_name.toLowerCase().includes(q)) && !isPinned("user", c.id))
    .slice()
    .sort((a, b) => tempoDe("user", b.id) - tempoDe("user", a.id));
  const gruposLista = groups
    .filter((g) => (!q || g.name.toLowerCase().includes(q)) && !isPinned("group", g.id))
    .slice()
    .sort((a, b) => tempoDe("group", b.id) - tempoDe("group", a.id));
  const fixadas: { type: "user" | "group"; id: string; name: string }[] = [
    ...pins
      .filter((p) => p.peer_id)
      .map((p) => ({ type: "user" as const, id: p.peer_id!, name: nomeDe(p.peer_id!) })),
    ...pins
      .filter((p) => p.group_id)
      .map((p) => ({
        type: "group" as const,
        id: p.group_id!,
        name: groups.find((g) => g.id === p.group_id)?.name ?? "Grupo",
      })),
  ]
    .filter((f) => !q || f.name.toLowerCase().includes(q))
    .sort((a, b) => tempoDe(b.type, b.id) - tempoDe(a.type, a.id));

  // marcar como lidas
  useEffect(() => {
    if (!active || active.type === "group" || !meId) return;
    const naoLidas = conversa.filter((m) => m.recipient_id === meId && !m.read_at).map((m) => m.id);
    if (naoLidas.length === 0) return;
    void (async () => {
      const now = new Date().toISOString();
      await supabase.from("chat_messages").update({ read_at: now }).in("id", naoLidas);
      setMessages((prev) => prev.map((m) => (naoLidas.includes(m.id) ? { ...m, read_at: now } : m)));
    })();
  }, [active, meId, conversa]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: "end" });
  }, [conversa.length, active]);

  async function uploadFile(f: File) {
    if (!meId) return null;
    const path = `${meId}/${Date.now()}-${f.name.replace(/[^\w.\-]/g, "_")}`;
    const { error } = await supabase.storage.from("chat-files").upload(path, f);
    if (error) return null;
    return { path, name: f.name, type: f.type };
  }

  async function enviar(overrideFile?: File) {
    const body = overrideFile ? "" : texto.trim();
    const anexoFile = overrideFile ?? file;
    if ((!body && !anexoFile) || !active || !meId || enviando) return;
    const th = active.type === "thread" ? threads.find((t) => t.id === active.id) : null;
    if (active.type === "thread" && !th) return;
    const destinoUser =
      active.type === "user" ? active.id : th ? (th.created_by === meId ? th.peer_id : th.created_by) : null;
    const destinoGroup = active.type === "group" ? active.id : (th?.group_id ?? null);
    setEnviando(true);
    let anexo: { path: string; name: string; type: string } | null = null;
    if (anexoFile) anexo = await uploadFile(anexoFile);

    const row = {
      sender_id: meId,
      recipient_id: destinoGroup ? null : destinoUser,
      group_id: destinoGroup,
      thread_id: active.type === "thread" ? active.id : null,
      content: body,
      reply_to: replyTo?.id ?? null,
      attachment_url: anexo?.path ?? null,
      attachment_name: anexo?.name ?? null,
      attachment_type: anexo?.type ?? null,
    };
    const { data, error } = await supabase.from("chat_messages").insert(row).select().single();
    setEnviando(false);
    if (error) return;
    if (!overrideFile) {
      setTexto("");
      setFile(null);
    }

    setReplyTo(null);
    if (data) setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as unknown as Message]));
    const destinos = destinoGroup
      ? ((await supabase.from("chat_group_members").select("user_id").eq("group_id", destinoGroup)).data
          ?.map((r) => r.user_id)
          .filter((u) => u !== meId) ?? [])
      : destinoUser
        ? [destinoUser]
        : [];
    for (const uid of destinos) {
      void supabase.from("notifications").insert({
        user_id: uid,
        kind: "chat",
        title: th ? `Nova mensagem na thread "${th.title}"` : "Nova mensagem no chat",
        body: (body || "Anexo").slice(0, 140),
        module_key: "chat",
        dedupe_key: `chat:${meId}:${uid}:${Date.now()}`,
      });
    }
  }

  async function iniciarGravacao() {
    if (gravando || !active) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      cancelRecRef.current = false;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRecRef.current) clearInterval(timerRecRef.current);
        timerRecRef.current = null;
        setGravando(false);
        setSegGrav(0);
        recRef.current = null;
        if (cancelRecRef.current) return;
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size < 1200) return;
        const ext = mime.includes("mp4") ? "m4a" : "webm";
        const audio = new File([blob], `audio-${Date.now()}.${ext}`, { type: mime });
        void enviar(audio);
      };
      recRef.current = rec;
      rec.start();
      setGravando(true);
      setSegGrav(0);
      timerRecRef.current = setInterval(() => setSegGrav((s) => s + 1), 1000);
    } catch {
      alert("Não foi possível acessar o microfone.");
    }
  }

  function pararGravacao(cancelar = false) {
    if (!recRef.current) return;
    cancelRecRef.current = cancelar;
    recRef.current.stop();
  }



  async function criarThread() {
    const titulo = threadTitulo.trim();
    if (!titulo || !meId || !active || active.type === "thread") return;
    const { data, error } = await supabase
      .from("chat_threads")
      .insert({
        title: titulo,
        created_by: meId,
        peer_id: active.type === "user" ? active.id : null,
        group_id: active.type === "group" ? active.id : null,
      })
      .select("id,title,created_by,peer_id,group_id,created_at")
      .single();
    if (error || !data) return;
    setThreads((prev) => [data as Thread, ...prev]);
    setNovaThread(false);
    setThreadTitulo("");
    setOpenSec((s) => ({ ...s, threads: true }));
    setActive({ type: "thread", id: data.id });
  }


  async function toggleReacao(m: Message, emoji: string) {
    if (!meId) return;
    const atual: Reactions = { ...(m.reactions ?? {}) };
    const lista = atual[emoji] ?? [];
    atual[emoji] = lista.includes(meId) ? lista.filter((u) => u !== meId) : [...lista, meId];
    if (atual[emoji].length === 0) delete atual[emoji];
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, reactions: atual } : x)));
    await supabase.from("chat_messages").update({ reactions: atual }).eq("id", m.id);
  }

  async function toggleFlag(m: Message, campo: "favorite" | "pinned") {
    if (!meId) return;
    const atual = flags.find((f) => f.message_id === m.id);
    const valor = !(atual?.[campo] ?? false);
    const novo: Flag = {
      message_id: m.id,
      favorite: campo === "favorite" ? valor : (atual?.favorite ?? false),
      pinned: campo === "pinned" ? valor : (atual?.pinned ?? false),
    };
    setFlags((prev) => [...prev.filter((f) => f.message_id !== m.id), novo]);
    await supabase
      .from("chat_message_flags")
      .upsert({ user_id: meId, message_id: m.id, favorite: novo.favorite, pinned: novo.pinned }, { onConflict: "user_id,message_id" });
  }

  async function togglePinConversa(type: "user" | "group", id: string) {
    if (!meId) return;
    const existente = pins.find((p) => (type === "user" ? p.peer_id === id : p.group_id === id));
    if (existente) {
      setPins((prev) => prev.filter((p) => p.id !== existente.id));
      await supabase.from("chat_pins").delete().eq("id", existente.id);
    } else {
      const { data } = await supabase
        .from("chat_pins")
        .insert({ user_id: meId, peer_id: type === "user" ? id : null, group_id: type === "group" ? id : null })
        .select("id,peer_id,group_id")
        .single();
      if (data) setPins((prev) => [...prev, data as Pin]);
    }
  }

  async function criarGrupo() {
    const nome = grupoNome.trim();
    if (!nome || !meId) return;
    const { data, error } = await supabase
      .from("chat_groups")
      .insert({ name: nome, created_by: meId })
      .select("id,name,created_by")
      .single();
    if (error || !data) return;
    const membros = [meId, ...grupoMembros].map((uid) => ({ group_id: data.id, user_id: uid }));
    await supabase.from("chat_group_members").insert(membros);
    setGroups((prev) => [...prev, data as Group]);
    setNovoGrupo(false);
    setGrupoNome("");
    setGrupoMembros([]);
    setActive({ type: "group", id: data.id });
  }

  async function encaminhar(alvo: Active) {
    if (!forwardMsg || !alvo || !meId) return;
    await supabase.from("chat_messages").insert({
      sender_id: meId,
      recipient_id: alvo.type === "user" ? alvo.id : null,
      group_id: alvo.type === "group" ? alvo.id : null,
      content: forwardMsg.content,
      attachment_url: forwardMsg.attachment_url,
      attachment_name: forwardMsg.attachment_name,
      attachment_type: forwardMsg.attachment_type,
      forwarded: true,
    });
    setForwardMsg(null);
    setActive(alvo);
    void loadAll();
  }

  function envolver(pre: string, pos = pre) {
    const el = textRef.current;
    if (!el) return;
    const s = el.selectionStart ?? 0;
    const e = el.selectionEnd ?? 0;
    setTexto(texto.slice(0, s) + pre + texto.slice(s, e) + pos + texto.slice(e));
    requestAnimationFrame(() => el.focus());
  }

  const ativoNome =
    active?.type === "thread"
      ? (threadAtiva?.title ?? "Thread")
      : active?.type === "group"
        ? (groups.find((g) => g.id === active.id)?.name ?? "Grupo")
        : active
          ? nomeDe(active.id)
          : "";

  const threadContexto = threadAtiva
    ? threadAtiva.group_id
      ? (groups.find((g) => g.id === threadAtiva.group_id)?.name ?? "Grupo")
      : nomeDe(threadAtiva.created_by === meId ? (threadAtiva.peer_id ?? "") : threadAtiva.created_by)
    : "";

  const mostrarLista = !narrow || !active;
  const mostrarConversa = !narrow || !!active;

  const linhaConversa = (type: "user" | "group", id: string, nome: string) => {
    const info = resumo.get((type === "user" ? "u:" : "g:") + id);
    const sel = active?.type === type && active.id === id;
    return (
      <div
        key={type + id}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 10px",
          borderBottom: `1px solid ${C.line}`,
          background: sel ? "#FBEAE7" : "transparent",
        }}
      >
        <button
          onClick={() => setActive({ type, id })}
          style={{
            flex: 1,
            display: "flex",
            gap: 8,
            alignItems: "center",
            border: "none",
            background: "transparent",
            cursor: "pointer",
            textAlign: "left",
            minWidth: 0,
            padding: 0,
          }}
        >
          <Avatar name={nome} size={26} square={type === "group"} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontWeight: 600,
                fontSize: 12.8,
                color: C.ink,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {nome || "Sem nome"}
            </div>
            <div
              style={{
                fontSize: 11.4,
                color: C.inkSoft,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {info?.last
                ? (info.last.sender_id === meId ? "Você: " : "") + (info.last.content || "📎 Anexo")
                : "Iniciar conversa"}
            </div>
          </div>
        </button>
        {!!info?.unread && (
          <span
            style={{
              background: C.turquesa,
              color: "#fff",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              padding: "1px 6px",
            }}
          >
            {info.unread}
          </span>
        )}
        {type === "user" &&
          (() => {
            const st = statusOf(id);
            const cor = st === "online" ? "#22C55E" : st === "idle" ? "#F5B301" : "#E5484D";
            const titulo =
              st === "online" ? "Online" : st === "idle" ? "Ausente há mais de 3 min" : "Offline";
            return (
              <span
                title={titulo}
                aria-label={titulo}
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 999,
                  background: cor,
                  flexShrink: 0,
                  boxShadow: `0 0 0 2px ${C.card}`,
                }}
              />
            );
          })()}
        <button
          onClick={() => void togglePinConversa(type, id)}
          title={isPinned(type, id) ? "Desafixar" : "Fixar"}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 2, color: isPinned(type, id) ? C.turquesa : C.line }}
        >
          <Pin size={13} />
        </button>
      </div>
    );
  };

  return (
    <div
      style={{
        display: "flex",
        background: C.card,
        border: `1px solid ${C.line}`,
        borderRadius: 14,
        overflow: "hidden",
        height: narrow ? "calc(100dvh - 150px)" : "calc(100vh - 190px)",
        minHeight: narrow ? 320 : 420,
        position: "relative",
      }}
    >
      {mostrarLista && (
        <aside
          style={{
            width: narrow ? "100%" : 288,
            borderRight: narrow ? "none" : `1px solid ${C.line}`,
            display: "flex",
            flexDirection: "column",
            minWidth: 0,
          }}
        >
          <div style={{ padding: 10, borderBottom: `1px solid ${C.line}`, display: "flex", gap: 6 }}>
            <div style={{ position: "relative", flex: 1 }}>
              <Search size={14} style={{ position: "absolute", left: 9, top: 9, color: C.inkSoft }} />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar..."
                style={{
                  width: "100%",
                  padding: "7px 10px 7px 28px",
                  borderRadius: 9,
                  border: `1px solid ${C.line}`,
                  background: C.areia,
                  color: C.ink,
                  fontSize: 12.5,
                  outline: "none",
                }}
              />
            </div>
            <button
              onClick={() => setNovoGrupo((v) => !v)}
              title="Criar grupo"
              style={{
                width: 32,
                borderRadius: 9,
                border: `1px solid ${C.line}`,
                background: novoGrupo ? C.turquesa : C.areia,
                color: novoGrupo ? "#fff" : C.ink,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={16} />
            </button>
          </div>

          {novoGrupo && (
            <div style={{ padding: 10, borderBottom: `1px solid ${C.line}`, background: C.areia }}>
              <input
                value={grupoNome}
                onChange={(e) => setGrupoNome(e.target.value)}
                placeholder="Nome do grupo"
                style={{
                  width: "100%",
                  padding: "7px 9px",
                  borderRadius: 8,
                  border: `1px solid ${C.line}`,
                  fontSize: 12.5,
                  marginBottom: 8,
                  outline: "none",
                }}
              />
              <div style={{ maxHeight: 160, overflowY: "auto", marginBottom: 8 }}>
                {contacts.map((c) => (
                  <label
                    key={c.id}
                    style={{ display: "flex", alignItems: "center", gap: 7, padding: "3px 0", fontSize: 12.5, color: C.ink }}
                  >
                    <input
                      type="checkbox"
                      checked={grupoMembros.includes(c.id)}
                      onChange={(e) =>
                        setGrupoMembros((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)))
                      }
                    />
                    <Avatar name={c.full_name} size={20} />
                    {c.full_name}
                  </label>
                ))}
              </div>
              <button
                onClick={() => void criarGrupo()}
                disabled={!grupoNome.trim()}
                style={{
                  width: "100%",
                  background: grupoNome.trim() ? C.turquesa : C.line,
                  color: grupoNome.trim() ? "#fff" : C.inkSoft,
                  border: "none",
                  borderRadius: 8,
                  padding: "7px 0",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: grupoNome.trim() ? "pointer" : "default",
                }}
              >
                Criar grupo
              </button>
            </div>
          )}

          <div style={{ overflowY: "auto", flex: 1 }}>
            <Section
              title="Fixadas"
              icon={<Pin size={12} />}
              open={openSec.fix}
              onToggle={() => setOpenSec((s) => ({ ...s, fix: !s.fix }))}
              count={fixadas.length}
            >
              {fixadas.length === 0 ? (
                <div style={{ padding: "10px 14px", fontSize: 12, color: C.inkSoft }}>Nenhuma conversa fixada.</div>
              ) : (
                fixadas.map((f) => linhaConversa(f.type, f.id, f.name))
              )}
            </Section>

            <Section
              title="Threads"
              icon={<Hash size={12} />}
              open={openSec.threads}
              onToggle={() => setOpenSec((s) => ({ ...s, threads: !s.threads }))}
              count={threadsLista.length}
            >
              {threadsLista.length === 0 ? (
                <div style={{ padding: "10px 14px", fontSize: 12, color: C.inkSoft }}>
                  Nenhuma thread ainda. Abra uma conversa e clique em "Iniciar thread".
                </div>
              ) : (
                threadsLista.map((t) => {
                  const sel = active?.type === "thread" && active.id === t.id;
                  const contexto = t.group_id
                    ? (groups.find((g) => g.id === t.group_id)?.name ?? "Grupo")
                    : nomeDe(t.created_by === meId ? (t.peer_id ?? "") : t.created_by);
                  const total = messages.filter((m) => m.thread_id === t.id).length;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActive({ type: "thread", id: t.id })}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "7px 10px",
                        border: "none",
                        borderBottom: `1px solid ${C.line}`,
                        background: sel ? "#FBEAE7" : "transparent",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 8,
                          border: `1px dashed ${C.turquesa}`,
                          color: C.turquesa,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Hash size={13} />
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            display: "block",
                            fontWeight: 600,
                            fontSize: 12.8,
                            color: C.ink,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {t.title}
                        </span>
                        <span
                          style={{
                            display: "block",
                            fontSize: 11.4,
                            color: C.inkSoft,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {contexto} · {total} msg
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </Section>



            <Section
              title="Grupos"
              icon={<Users size={12} />}
              open={openSec.grupos}
              onToggle={() => setOpenSec((s) => ({ ...s, grupos: !s.grupos }))}
              count={gruposLista.length}
            >
              {gruposLista.length === 0 ? (
                <div style={{ padding: "10px 14px", fontSize: 12, color: C.inkSoft }}>Nenhum grupo ainda.</div>
              ) : (
                gruposLista.map((g) => linhaConversa("group", g.id, g.name))
              )}
            </Section>

            <Section
              title="Usuários"
              icon={<MessageSquare size={12} />}
              open={openSec.users}
              onToggle={() => setOpenSec((s) => ({ ...s, users: !s.users }))}
              count={usuariosLista.length}
            >
              {usuariosLista.length === 0 ? (
                <div style={{ padding: "10px 14px", fontSize: 12, color: C.inkSoft }}>Nenhum usuário encontrado.</div>
              ) : (
                usuariosLista.map((c) => linhaConversa("user", c.id, c.full_name))
              )}
            </Section>
          </div>
        </aside>
      )}

      {mostrarConversa && (
        <section style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          {!active ? (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                color: C.inkSoft,
              }}
            >
              <MessageSquare size={34} color={C.line} />
              <div style={{ fontSize: 14 }}>Selecione uma conversa</div>
            </div>
          ) : (
            <>
              <header
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 14px",
                  borderBottom: `1px solid ${C.line}`,
                }}
              >
                {narrow && (
                  <button
                    onClick={() => setActive(null)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: C.ink, padding: 4 }}
                    aria-label="Voltar"
                  >
                    <ArrowLeft size={18} />
                  </button>
                )}
                {threadAtiva ? (
                  <>
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 9,
                        border: `1px dashed ${C.turquesa}`,
                        color: C.turquesa,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Hash size={15} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: C.ink, fontSize: 14 }}>{ativoNome}</div>
                      <div style={{ fontSize: 11.5, color: C.inkSoft }}>Thread em {threadContexto}</div>
                    </div>
                    <button
                      onClick={() =>
                        setActive(
                          threadAtiva.group_id
                            ? { type: "group", id: threadAtiva.group_id }
                            : {
                                type: "user",
                                id: (threadAtiva.created_by === meId ? threadAtiva.peer_id : threadAtiva.created_by) ?? "",
                              },
                        )
                      }
                      style={{
                        marginLeft: "auto",
                        background: C.areia,
                        border: `1px solid ${C.line}`,
                        borderRadius: 8,
                        padding: "5px 10px",
                        fontSize: 12,
                        color: C.ink,
                        cursor: "pointer",
                      }}
                    >
                      Voltar à conversa
                    </button>
                  </>
                ) : (
                  <>
                    <Avatar name={ativoNome} size={28} square={active.type === "group"} />
                    <div style={{ fontWeight: 700, color: C.ink, fontSize: 14 }}>{ativoNome}</div>
                  </>
                )}
                <div style={{ marginLeft: threadAtiva ? 8 : "auto", display: "flex", alignItems: "center", gap: 4 }}>
                  <button
                    onClick={() => setPainel((p) => (p === "fav" ? null : "fav"))}
                    title="Mensagens favoritas desta conversa"
                    aria-label="Mensagens favoritas"
                    style={{
                      background: painel === "fav" ? "#FDECEE" : "transparent",
                      border: `1px solid ${painel === "fav" ? C.turquesa : "transparent"}`,
                      borderRadius: 8,
                      padding: 6,
                      cursor: "pointer",
                      color: painel === "fav" ? C.turquesa : C.inkSoft,
                      display: "flex",
                    }}
                  >
                    <Star size={16} fill={painel === "fav" ? C.turquesa : "none"} />
                  </button>
                  <button
                    onClick={() => setPainel((p) => (p === "midia" ? null : "midia"))}
                    title="Mídia, documentos e links"
                    aria-label="Mídia da conversa"
                    style={{
                      background: painel === "midia" ? "#FDECEE" : "transparent",
                      border: `1px solid ${painel === "midia" ? C.turquesa : "transparent"}`,
                      borderRadius: 8,
                      padding: 6,
                      cursor: "pointer",
                      color: painel === "midia" ? C.turquesa : C.inkSoft,
                      display: "flex",
                    }}
                  >
                    <ImageIcon size={16} />
                  </button>
                </div>
              </header>

              {painel && (
                <div
                  style={{
                    borderBottom: `1px solid ${C.line}`,
                    background: C.card,
                    maxHeight: "42%",
                    overflowY: "auto",
                    padding: "10px 14px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>
                      {painel === "fav" ? "Favoritas nesta conversa" : "Mídia, documentos e links"}
                    </div>
                    <button
                      onClick={() => setPainel(null)}
                      aria-label="Fechar painel"
                      style={{ marginLeft: "auto", background: "none", border: "none", cursor: "pointer", color: C.inkSoft, display: "flex" }}
                    >
                      <X size={15} />
                    </button>
                  </div>

                  {painel === "fav" &&
                    (favoritasDaConversa.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: C.inkSoft }}>Nenhuma mensagem favoritada aqui ainda.</div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {favoritasDaConversa.map((m) => (
                          <div
                            key={m.id}
                            style={{
                              border: `1px solid ${C.line}`,
                              borderRadius: 10,
                              padding: "7px 10px",
                              background: C.areia,
                            }}
                          >
                            <div style={{ fontSize: 11, color: C.inkSoft, marginBottom: 2 }}>
                              {nomeDe(m.sender_id)} · {new Date(m.created_at).toLocaleString("pt-BR")}
                            </div>
                            <div style={{ fontSize: 13, color: C.ink, whiteSpace: "pre-wrap" }}>
                              {m.content || m.attachment_name || "(anexo)"}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}

                  {painel === "midia" &&
                    (midiaDaConversa.anexos.length === 0 && midiaDaConversa.links.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: C.inkSoft }}>Nenhuma mídia, documento ou link nesta conversa.</div>
                    ) : (
                      <>
                        {midiaDaConversa.anexos.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                            {midiaDaConversa.anexos.map((m) => (
                              <div key={m.id} style={{ maxWidth: 180 }}>
                                <Attachment path={m.attachment_url!} name={m.attachment_name} type={m.attachment_type} />
                              </div>
                            ))}
                          </div>
                        )}
                        {midiaDaConversa.links.length > 0 && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {midiaDaConversa.links.map((l) => (
                              <a
                                key={l.id}
                                href={l.url}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  fontSize: 12.5,
                                  color: C.turquesa,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {l.url}
                              </a>
                            ))}
                          </div>
                        )}
                      </>
                    ))}
                </div>
              )}


              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) setFile(f);
                }}
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: narrow ? 10 : 16,

                  background: dragOver ? "#FBEAE7" : C.areia,
                  outline: dragOver ? `2px dashed ${C.turquesa}` : "none",
                  outlineOffset: -6,
                }}
              >
                {active.type !== "thread" && threadsDaConversa.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                    {threadsDaConversa.map((t) => {
                      const total = messages.filter((m) => m.thread_id === t.id).length;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setActive({ type: "thread", id: t.id })}
                          title="Abrir thread"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            background: C.card,
                            border: `1px solid ${C.turquesa}`,
                            borderRadius: 999,
                            padding: "5px 11px",
                            fontSize: 12,
                            fontWeight: 600,
                            color: C.turquesa,
                            cursor: "pointer",
                            maxWidth: "100%",
                          }}
                        >
                          <Hash size={12} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {t.title}
                          </span>
                          <span style={{ color: C.inkSoft, fontWeight: 500 }}>{total}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {conversa.length === 0 && (
                  <div style={{ textAlign: "center", color: C.inkSoft, fontSize: 13, marginTop: 24 }}>
                    Nenhuma mensagem ainda. Diga olá!
                  </div>
                )}
                {conversa.map((m) => {
                  const mine = m.sender_id === meId;
                  const flag = flags.find((f) => f.message_id === m.id);
                  const original = m.reply_to ? messages.find((x) => x.id === m.reply_to) : null;
                  const reacoes = Object.entries(m.reactions ?? {});
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 2,
                        justifyContent: mine ? "flex-end" : "flex-start",
                        marginBottom: 10,
                      }}
                    >
                      {mine && (
                        <button
                          type="button"
                          onPointerUp={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setMenu({ x: r.left - 180, y: r.bottom + 4, msg: m });
                          }}
                          aria-label="Opções da mensagem"
                          style={narrow ? { ...msgMenuBtn, ...msgMenuBtnMobile } : msgMenuBtn}
                        >
                          <MoreVertical size={narrow ? 18 : 15} />
                        </button>
                      )}

                      <div style={{ maxWidth: narrow ? "82%" : "min(78%, 520px)", minWidth: 0 }}>

                        {active.type === "group" && !mine && (
                          <div style={{ fontSize: 11, color: C.inkSoft, marginBottom: 2, marginLeft: 4 }}>
                            {nomeDe(m.sender_id)}
                          </div>
                        )}
                        <div
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setMenu({ x: e.clientX, y: e.clientY, msg: m });
                          }}
                          style={{
                            background: mine ? "#FDECEC" : "#FFFFFF",
                            color: C.ink,
                            border: `1px solid ${mine ? "#F7D5D5" : C.line}`,

                            borderRadius: 12,
                            padding: "8px 11px",
                            fontSize: 13.5,
                            lineHeight: 1.45,
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                          }}
                        >
                          {m.forwarded && (
                            <div style={{ fontSize: 11, opacity: 0.75, marginBottom: 3, display: "flex", gap: 4 }}>
                              <Forward size={12} /> Encaminhada
                            </div>
                          )}
                          {original && (
                            <div
                              style={{
                                borderLeft: `3px solid ${C.turquesa}`,
                                paddingLeft: 7,
                                marginBottom: 5,
                                fontSize: 12,
                                opacity: 0.85,
                              }}
                            >
                              <b>{nomeDe(original.sender_id)}</b>
                              <div>{(original.content || "Anexo").slice(0, 120)}</div>
                            </div>
                          )}
                          {m.attachment_url && (
                            <div style={{ marginBottom: m.content ? 6 : 0 }}>
                              <Attachment path={m.attachment_url} name={m.attachment_name} type={m.attachment_type} />
                            </div>
                          )}
                          {m.content}
                          <div
                            style={{
                              fontSize: 10.5,
                              marginTop: 4,
                              textAlign: "right",
                              color: C.inkSoft,
                              display: "flex",
                              gap: 5,
                              justifyContent: "flex-end",
                              alignItems: "center",
                            }}
                          >
                            {flag?.pinned && <Pin size={11} />}
                            {flag?.favorite && <Star size={11} />}
                            {timeLabel(m.created_at)}
                            {mine && m.read_at ? " · lida" : ""}
                          </div>
                        </div>
                        {reacoes.length > 0 && (
                          <div style={{ display: "flex", gap: 4, marginTop: 3, justifyContent: mine ? "flex-end" : "flex-start" }}>
                            {reacoes.map(([emoji, users]) => (
                              <button
                                key={emoji}
                                onClick={() => void toggleReacao(m, emoji)}
                                style={{
                                  background: C.card,
                                  border: `1px solid ${C.line}`,
                                  borderRadius: 999,
                                  padding: "1px 7px",
                                  fontSize: 12,
                                  cursor: "pointer",
                                }}
                              >
                                {emoji} {users.length}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {!mine && (
                        <button
                          type="button"
                          onPointerUp={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setMenu({ x: r.left, y: r.bottom + 4, msg: m });
                          }}
                          aria-label="Opções da mensagem"
                          style={narrow ? { ...msgMenuBtn, ...msgMenuBtnMobile } : msgMenuBtn}
                        >
                          <MoreVertical size={narrow ? 18 : 15} />
                        </button>
                      )}

                    </div>

                  );
                })}
                <div ref={fimRef} />
              </div>

              {replyTo && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 12px",
                    borderTop: `1px solid ${C.line}`,
                    background: C.areia,
                    fontSize: 12.5,
                    color: C.ink,
                  }}
                >
                  <Reply size={14} color={C.turquesa} />
                  <div style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    Respondendo <b>{nomeDe(replyTo.sender_id)}</b>: {replyTo.content || "Anexo"}
                  </div>
                  <button onClick={() => setReplyTo(null)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                    <X size={14} />
                  </button>
                </div>
              )}

              {file && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 12px",
                    borderTop: `1px solid ${C.line}`,
                    background: C.areia,
                    fontSize: 12.5,
                  }}
                >
                  {file.type.startsWith("image/") ? <ImageIcon size={14} /> : <FileText size={14} />}
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</span>
                  <button onClick={() => setFile(null)} style={{ background: "none", border: "none", cursor: "pointer" }}>
                    <X size={14} />
                  </button>
                </div>
              )}

              <div style={{ borderTop: `1px solid ${C.line}`, padding: narrow ? 8 : 10, position: "relative" }}>
                <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                  <button onClick={() => envolver("*")} title="Negrito" style={toolBtn}>
                    <Bold size={15} />
                  </button>
                  <button onClick={() => envolver("_")} title="Itálico" style={toolBtn}>
                    <Italic size={15} />
                  </button>
                  <button onClick={() => setEmojiOpen((v) => !v)} title="Emojis" style={toolBtn}>
                    <Smile size={15} />
                  </button>
                  <button onClick={() => inputFileRef.current?.click()} title="Anexar arquivo" style={toolBtn}>
                    <Paperclip size={15} />
                  </button>
                  <input
                    ref={inputFileRef}
                    type="file"
                    hidden
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  {narrow ? (
                    <button
                      title="Segure para gravar"
                      style={{
                        ...toolBtn,
                        flex: 1,
                        minWidth: 96,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        background: "#000",
                        color: "#fff",
                        border: "1px solid #000",
                        opacity: gravando ? 0.85 : 1,

                        touchAction: "none",
                        userSelect: "none",
                        WebkitUserSelect: "none",
                        WebkitTouchCallout: "none",
                        WebkitTapHighlightColor: "transparent",
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        void iniciarGravacao();
                      }}
                      onPointerUp={(e) => {
                        e.preventDefault();
                        try {
                          e.currentTarget.releasePointerCapture?.(e.pointerId);
                        } catch {
                          /* noop */
                        }
                        pararGravacao(false);
                      }}
                      onPointerCancel={() => pararGravacao(true)}
                    >
                      <Mic size={15} />
                      Gravar

                    </button>
                  ) : (

                    <button
                      title={gravando ? "Parar e enviar" : "Gravar áudio"}
                      style={{ ...toolBtn, background: gravando ? C.turquesa : undefined, color: gravando ? "#fff" : undefined }}
                      onClick={() => (gravando ? pararGravacao(false) : void iniciarGravacao())}
                    >
                      {gravando ? <Square size={14} /> : <Mic size={15} />}
                    </button>
                  )}
                  {gravando && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.turquesa, fontWeight: 700 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: C.turquesa, display: "inline-block" }} />
                      {String(Math.floor(segGrav / 60)).padStart(2, "0")}:{String(segGrav % 60).padStart(2, "0")}
                      <button onClick={() => pararGravacao(true)} title="Cancelar" style={{ background: "none", border: "none", cursor: "pointer", color: C.inkSoft }}>
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {active.type !== "thread" && (
                    <button
                      onClick={() => setNovaThread((v) => !v)}
                      title="Iniciar thread"
                      style={{
                        marginLeft: 4,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        height: 28,
                        padding: "0 10px",
                        borderRadius: 999,
                        border: `1px dashed ${C.turquesa}`,
                        background: novaThread ? C.turquesa : "#FFF3F1",
                        color: novaThread ? "#fff" : C.turquesa,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <Hash size={13} />
                      {narrow ? "Thread" : "Iniciar thread"}
                    </button>
                  )}
                </div>

                {novaThread && active.type !== "thread" && (
                  <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                    <input
                      value={threadTitulo}
                      onChange={(e) => setThreadTitulo(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void criarThread();
                        }
                      }}
                      autoFocus
                      placeholder="Assunto da thread..."
                      style={{
                        flex: 1,
                        padding: "7px 10px",
                        borderRadius: 9,
                        border: `1px solid ${C.line}`,
                        background: C.areia,
                        fontSize: narrow ? 16 : 12.5,
                        color: C.ink,
                        outline: "none",
                      }}
                    />
                    <button
                      onClick={() => void criarThread()}
                      disabled={!threadTitulo.trim()}
                      style={{
                        background: threadTitulo.trim() ? C.turquesa : C.line,
                        color: threadTitulo.trim() ? "#fff" : C.inkSoft,
                        border: "none",
                        borderRadius: 9,
                        padding: "0 14px",
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: threadTitulo.trim() ? "pointer" : "default",
                      }}
                    >
                      Criar
                    </button>
                  </div>
                )}

                {emojiOpen && (
                  <div
                    style={{
                      position: "absolute",
                      bottom: 70,
                      left: 10,
                      background: C.card,
                      border: `1px solid ${C.line}`,
                      borderRadius: 10,
                      padding: 8,
                      display: "grid",
                      gridTemplateColumns: "repeat(6, 1fr)",
                      gap: 4,
                      boxShadow: "0 8px 24px rgba(0,0,0,.12)",
                      zIndex: 20,
                    }}
                  >
                    {EMOJIS.map((e) => (
                      <button
                        key={e}
                        onClick={() => {
                          setTexto((t) => t + e);
                          setEmojiOpen(false);
                        }}
                        style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer" }}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <textarea
                    ref={textRef}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onPaste={(e) => {
                      const f = e.clipboardData.files?.[0];
                      if (f) setFile(f);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void enviar();
                      }
                    }}
                    rows={1}
                    placeholder="Escreva uma mensagem... (Enter envia)"
                    style={{
                      flex: 1,
                      resize: "none",
                      minHeight: 40,
                      maxHeight: 120,
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: `1px solid ${C.line}`,
                      fontSize: narrow ? 16 : 13.5,

                      color: C.ink,
                      outline: "none",
                      fontFamily: "inherit",
                    }}
                  />
                  <button
                    onClick={() => void enviar()}
                    disabled={(!texto.trim() && !file) || enviando}
                    style={{
                      background: texto.trim() || file ? C.turquesa : C.line,
                      color: texto.trim() || file ? "#fff" : C.inkSoft,
                      border: "none",
                      borderRadius: 10,
                      width: 44,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: texto.trim() || file ? "pointer" : "default",
                    }}
                    aria-label="Enviar"
                  >
                    <Send size={17} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {menu && (
        <>
          {narrow && (
            <div
              onClick={() => setMenu(null)}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.3)", zIndex: 59 }}
            />
          )}
        <div
          onClick={(e) => e.stopPropagation()}
          style={
            narrow
              ? {
                  position: "fixed",
                  left: 8,
                  right: 8,
                  bottom: 8,
                  background: C.card,
                  border: `1px solid ${C.line}`,
                  borderRadius: 14,
                  boxShadow: "0 10px 30px rgba(0,0,0,.2)",
                  zIndex: 60,
                  overflow: "hidden",
                }
              : {
            position: "fixed",
            top: Math.min(menu.y, window.innerHeight - 260),
            left: Math.min(menu.x, window.innerWidth - 210),
            background: C.card,
            border: `1px solid ${C.line}`,
            borderRadius: 10,
            boxShadow: "0 10px 30px rgba(0,0,0,.16)",
            zIndex: 60,
            width: 200,
            overflow: "hidden",
          }}
        >

          <div style={{ display: "flex", gap: 2, padding: 6, borderBottom: `1px solid ${C.line}` }}>
            {REACOES.map((e) => (
              <button
                key={e}
                onClick={() => {
                  void toggleReacao(menu.msg, e);
                  setMenu(null);
                }}
                style={{ background: "none", border: "none", fontSize: 16, cursor: "pointer", padding: 2 }}
              >
                {e}
              </button>
            ))}
          </div>
          <MenuItem
            icon={<Reply size={14} />}
            label="Responder"
            onClick={() => {
              setReplyTo(menu.msg);
              setMenu(null);
            }}
          />
          <MenuItem
            icon={<Forward size={14} />}
            label="Encaminhar"
            onClick={() => {
              setForwardMsg(menu.msg);
              setMenu(null);
            }}
          />
          <MenuItem
            icon={<Pin size={14} />}
            label={flags.find((f) => f.message_id === menu.msg.id)?.pinned ? "Desafixar" : "Fixar"}
            onClick={() => {
              void toggleFlag(menu.msg, "pinned");
              setMenu(null);
            }}
          />
          <MenuItem
            icon={<Star size={14} />}
            label={flags.find((f) => f.message_id === menu.msg.id)?.favorite ? "Remover favorito" : "Favoritar"}
            onClick={() => {
              void toggleFlag(menu.msg, "favorite");
              setMenu(null);
            }}
          />
        </div>
        </>
      )}


      {forwardMsg && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 70,
            padding: 16,
          }}
          onClick={() => setForwardMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: C.card,
              borderRadius: 14,
              width: 360,
              maxWidth: "100%",
              maxHeight: "70vh",
              overflowY: "auto",
              padding: 14,
            }}
          >
            <div style={{ fontWeight: 700, color: C.ink, marginBottom: 10, fontSize: 14 }}>Encaminhar para</div>
            {groups.map((g) => (
              <button key={g.id} onClick={() => void encaminhar({ type: "group", id: g.id })} style={rowBtn}>
                <Avatar name={g.name} size={24} square />
                {g.name}
              </button>
            ))}
            {contacts.map((c) => (
              <button key={c.id} onClick={() => void encaminhar({ type: "user", id: c.id })} style={rowBtn}>
                <Avatar name={c.full_name} size={24} />
                {c.full_name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const msgMenuBtn: React.CSSProperties = {
  background: "none",
  border: "none",
  padding: 2,
  marginTop: 4,
  cursor: "pointer",
  color: C.inkSoft,
  opacity: 0.65,
  flexShrink: 0,
};

const msgMenuBtnMobile: React.CSSProperties = {
  width: 34,
  height: 34,
  padding: 0,
  marginTop: 2,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 999,
  opacity: 0.9,
  touchAction: "manipulation",
  WebkitTapHighlightColor: "transparent",
  userSelect: "none",
  WebkitUserSelect: "none",
};


const toolBtn: React.CSSProperties = {

  background: C.areia,
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  width: 30,
  height: 28,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  color: C.ink,
};

const rowBtn: React.CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "8px 6px",
  border: "none",
  borderBottom: `1px solid ${C.line}`,
  background: "transparent",
  cursor: "pointer",
  fontSize: 13,
  color: C.ink,
  textAlign: "left",
};

function MenuItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "9px 12px",
        border: "none",
        background: "transparent",
        cursor: "pointer",
        fontSize: 13,
        color: C.ink,
        textAlign: "left",
      }}
    >
      {icon}
      {label}
    </button>
  );
}
