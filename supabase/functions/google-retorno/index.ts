// O Google devolve a pessoa para cá depois que ela autoriza a agenda.
// Esta função só repassa a resposta para o painel: não usa nenhuma chave e não guarda nada.
// Quem confere a assinatura e troca o código é a função "painel", com a pessoa logada.
// Precisa rodar com verify_jwt = false, porque o Google chega sem login do painel.

// A mesma lista da função "painel".
const ENDERECOS = [
  "https://marmarisviagens.github.io/PainelMarmaris/",
  "https://admin.marmarisviagens.com/",
  "https://admin.marmaristurismo.com/",
  "http://localhost:5183/",
  "http://localhost:5183/PainelMarmaris/",
  "http://localhost:5184/PainelMarmaris/",
];

Deno.serve((req: Request) => {
  const q = new URL(req.url).searchParams;
  const estado = q.get("state") ?? "";
  const codigo = q.get("code") ?? "";

  let endereco = "";
  try {
    const corpo = (estado.split(".")[0] ?? "").replaceAll("-", "+").replaceAll("_", "/");
    endereco = String(JSON.parse(atob(corpo)).r ?? "");
  } catch { /* estado malformado cai na recusa abaixo */ }
  if (!ENDERECOS.includes(endereco)) return new Response("Pedido inválido.", { status: 400 });

  const destino = new URL("oauth/google-calendar/return", endereco);
  destino.search = new URLSearchParams(
    codigo
      ? { success: "true", code: `${estado}~${codigo}` }
      : { success: "false", error: "A autorização do Google não foi concluída." },
  ).toString();
  return new Response(null, {
    status: 302,
    headers: { Location: destino.toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
});
