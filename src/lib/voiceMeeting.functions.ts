import { createServerFn } from "@tanstack/react-start";

type Pessoa = { id: string; nome: string };
type Entrada = {
  audioBase64: string;
  mimeType: string;
  pessoas: Pessoa[];
  hoje: string; // yyyy-mm-dd na hora local do usuário
};

export type ReuniaoPorVoz = {
  transcricao: string;
  titulo: string;
  descricao: string;
  local: string;
  data: string;
  inicio: string;
  fim: string;
  convidados: string[];
  erro?: string;
};

const GATEWAY = "https://ai.gateway.lovable.dev/v1";

function extensao(mime: string) {
  const m = mime.split(";")[0] || "";
  return (
    ({
      "audio/webm": "webm",
      "audio/mp4": "mp4",
      "audio/mpeg": "mp3",
      "audio/wav": "wav",
      "audio/ogg": "ogg",
    } as Record<string, string>)[m] || "webm"
  );
}

export const interpretarReuniaoPorVoz = createServerFn({ method: "POST" })
  .inputValidator((d: Entrada) => d)
  .handler(async ({ data }): Promise<ReuniaoPorVoz> => {
    const key = process.env["LOVABLE_API_KEY"];
    const vazio: ReuniaoPorVoz = {
      transcricao: "", titulo: "", descricao: "", local: "",
      data: data.hoje, inicio: "09:00", fim: "10:00", convidados: [],
    };
    if (!key) return { ...vazio, erro: "Recurso de voz não configurado." };

    // 1) transcrever
    const bytes = Uint8Array.from(atob(data.audioBase64), (c) => c.charCodeAt(0));
    const form = new FormData();
    form.append("model", "google/gemini-3.5-transcribe");
    form.append("file", new Blob([bytes], { type: data.mimeType }), `audio.${extensao(data.mimeType)}`);
    const rt = await fetch(`${GATEWAY}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!rt.ok) {
      const txt = await rt.text().catch(() => "");
      return { ...vazio, erro: `Não consegui transcrever o áudio (${rt.status}). ${txt.slice(0, 180)}` };
    }
    const tj = (await rt.json()) as { text?: string };
    const transcricao = (tj.text || "").trim();
    if (!transcricao) return { ...vazio, erro: "Não entendi o áudio. Tente falar novamente." };

    // 2) interpretar
    const lista = data.pessoas.map((p) => `${p.id} = ${p.nome}`).join("\n") || "(nenhum)";
    const prompt = `Hoje é ${data.hoje}. A pessoa ditou um agendamento em português do Brasil.
Colaboradores disponíveis (id = nome):
${lista}

Transcrição: "${transcricao}"

Responda SOMENTE um JSON com as chaves:
{"titulo":"","descricao":"","local":"","data":"YYYY-MM-DD","inicio":"HH:MM","fim":"HH:MM","convidados":["id"]}
Regras: se não houver menção de outra pessoa, "convidados" é lista vazia (agendamento particular).
Use os ids exatos da lista para convidados citados pelo nome. Se a duração não for dita, use 1 hora.
Se a data não for dita, use ${data.hoje}.
Importante: se a pessoa disser a palavra "assunto", tudo que vier depois dela é o campo "descricao" (não coloque no título).`;

    const rc = await fetch(`${GATEWAY}/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        input: [{ role: "user", content: [{ type: "input_text", text: prompt }] }],
      }),
    });
    if (!rc.ok) {
      const txt = await rc.text().catch(() => "");
      return { ...vazio, transcricao, erro: `Não consegui interpretar o pedido (${rc.status}). ${txt.slice(0, 180)}` };
    }
    const cj = (await rc.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string }> }>;
    };
    const bruto =
      cj.output_text ||
      (cj.output || []).flatMap((o) => (o.content || []).map((c) => c.text || "")).join("") ||
      "";
    const json = bruto.slice(bruto.indexOf("{"), bruto.lastIndexOf("}") + 1);
    try {
      const p = JSON.parse(json) as Partial<ReuniaoPorVoz>;
      const idsValidos = new Set(data.pessoas.map((x) => x.id));
      return {
        transcricao,
        titulo: (p.titulo || transcricao.slice(0, 60)).trim(),
        descricao: p.descricao || "",
        local: p.local || "",
        data: p.data || data.hoje,
        inicio: p.inicio || "09:00",
        fim: p.fim || "10:00",
        convidados: (p.convidados || []).filter((id) => idsValidos.has(id)),
      };
    } catch {
      return { ...vazio, transcricao, erro: "Não consegui montar o agendamento a partir do áudio." };
    }
  });
