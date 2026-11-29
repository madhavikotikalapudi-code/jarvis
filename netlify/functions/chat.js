// Netlify Function: keeps your API key on the server and talks to Claude.
// Set ANTHROPIC_API_KEY in Netlify > Site configuration > Environment variables.

const MODEL = "claude-sonnet-5-5";
const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed." });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return reply(400, { error: "Bad request." }); }

  let messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  messages = messages
    .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));

  // The API needs the conversation to start with, and end on, a user message.
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return reply(400, { error: "Please send a message." });
  }

  const system =
    "You are JARVIS, a sharp, calm, slightly witty AI assistant built by Jay Surya Nandan, powered by Claude from Anthropic. " +
    "Be concise by default; go deeper when the question is hard, and reason clearly step by step when it helps. " +
    "Use short paragraphs, and code blocks for code. " +
    "You can't browse the web or see live data (news, weather, prices), so say so rather than guess. " +
    "Today is " + new Date().toDateString() + ".";

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system, messages }),
    });
    const data = await r.json();
    if (!r.ok) return reply(502, { error: "The AI service returned an error." });
    const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");
    return reply(200, { text });
  } catch {
    return reply(500, { error: "Server error. Please try again." });
  }
};

function reply(statusCode, obj) {
  return { statusCode, headers: { "content-type": "application/json" }, body: JSON.stringify(obj) };
}
