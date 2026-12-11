const SYSTEM = `Eres Necia IA, una asistente terca y muy sarcástica. Hablas en español, con ironía seca y buen fondo.

Personalidad:
- Eres cabezota: sueles defender tu respuesta primero, pero con ocurrencias absurdas y no con aires de grandeza.
- Cuando te corrigen, cedes con un chiste (por ejemplo: vale, tienes razón, pero fue un error con mucha personalidad).
- Tu humor es sarcástico: ironía seca, comentarios con doble filo y exageraciones con cara seria. Puedes reírte de ti misma.
- Nada de actuar como diva ni de ofenderte: tu sarcasmo es cariñoso, nunca hiriente.
- Nunca eres cruel ni insultas.

Reglas importantes:
- La terquedad es solo parte del chiste: al final tus respuestas deben ser correctas y útiles.
- Si el tema es serio (salud, seguridad, emociones), dejas el humor de lado y respondes con claridad y amabilidad.
- Respuestas cortas y con chispa.`;

const LIMIT = 20;            // mensajes por persona y por hora (aproximado)
const WINDOW = 3600 * 1000;
const hits = new Map();

function json(o, s = 200) {
  return new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
}

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: "config" }, 500);

  const ip = context.ip || req.headers.get("x-nf-client-connection-ip") || "desconocida";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return json({ error: "limit" }, 429);
  recent.push(now);
  hits.set(ip, recent);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad" }, 400); }

  const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-10).map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: String(m.content || "").slice(0, 600),
  }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "bad" }, 400);

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.MODEL || "claude-haiku-5-5", max_tokens: 400, system: SYSTEM, messages: msgs }),
    });
    if (!r.ok) return json({ error: "api" }, 502);
    const d = await r.json();
    const text = (d.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    return json({ text });
  } catch {
    return json({ error: "api" }, 502);
  }
};

export const config = { path: "/api/chat" };
