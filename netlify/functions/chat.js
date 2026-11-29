// Netlify Function (OpenRouter version). Keeps your key on the server.
// Netlify > Keys and secrets:
//   OPENROUTER_API_KEY = your OpenRouter key   (required)
//   OPENROUTER_MODEL   = a model id from openrouter.ai/models (optional)

const MODEL = process.env.OPENROUTER_MODEL || "openrouter/auto";
const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;

exports.handler = async (event) => {
  // Visiting the function address in a browser shows a safe status check (never the key itself).
  if (event.httpMethod === "GET") {
    return reply(200, {
      status: "chat function is running",
      keySeen: !!(process.env.OPENROUTER_API_KEY || "").trim(),
      model: MODEL,
    });
  }
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed." });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return reply(400, { error: "Bad request." }); }

  let messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  messages = messages
    .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return reply(400, { error: "Please send a message." });
  }

  const key = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!key) {
    return reply(500, { error: "The server can't see OPENROUTER_API_KEY. Re-save it in Keys and secrets, then redeploy." });
  }

  const system =
    "You are JARVIS, a sharp, calm, slightly witty AI assistant built by Jay Surya Nandan. " +
    "Be concise by default; go deeper when the question is hard, and reason clearly step by step when it helps. " +
    "Use short paragraphs, and code blocks for code. " +
    "You can't browse the web or see live data (news, weather, prices), so say so rather than guess. " +
    "Today is " + new Date().toDateString() + ".";

  try {
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": "Bearer " + key,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1000,
        messages: [{ role: "system", content: system }, ...messages],
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      const why = (data && data.error && data.error.message) || "The AI service returned an error.";
      return reply(502, { error: why });
    }
    const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    return reply(200, { text: text || "(no reply)" });
  } catch {
    return reply(500, { error: "Server error. Please try again." });
  }
};

function reply(statusCode, obj) {
  return { statusCode, headers: { "content-type": "application/json" }, body: JSON.stringify(obj) };
}
