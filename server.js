const express = require("express");
const helmet = require("helmet");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const AI_API_KEY = process.env.OPENAI_API_KEY;
const AI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const AI_BASE_URL = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "32kb" }));

// Per-process request protection. Use a shared store before scaling to multiple instances.
const buckets = new Map();
function limit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const item = buckets.get(key) || { count: 0, reset: now + 60_000 };
  if (now > item.reset) { item.count = 0; item.reset = now + 60_000; }
  item.count += 1;
  buckets.set(key, item);
  if (item.count > 30) return res.status(429).json({ error: "Too many requests. Please wait one minute." });
  next();
}
app.use("/api", limit);

app.get("/healthz", (_req, res) => res.json({ ok: true, app: "MZINGA AI" }));
app.get("/api/status", (_req, res) => res.json({
  app: "MZINGA AI",
  ai: AI_API_KEY ? "configured" : "not_configured",
  database: process.env.DATABASE_URL ? "configured" : "not_configured",
  authentication: "not_configured",
  persistence: "browser_demo_only"
}));

app.post("/api/assistant", async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) return res.status(400).json({ error: "Please enter a message." });
  if (message.length > 4000) return res.status(413).json({ error: "Please keep your message under 4,000 characters." });

  if (!AI_API_KEY) {
    return res.status(503).json({
      error: "The live AI service is not connected yet. The platform owner must configure OPENAI_API_KEY before this assistant can answer with a real AI model.",
      mode: "unconfigured"
    });
  }

  try {
    const upstream = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${AI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: "system", content: "You are MZINGA AI, a practical business assistant for businesses of all sizes. Help with sales, marketing, customer service, operations, planning and business analysis. Be clear, actionable and honest. Do not invent financial, legal or regulatory facts. Ask for missing context only when essential. Use the language the user writes in." },
          { role: "user", content: message }
        ],
        temperature: 0.6
      }),
      signal: AbortSignal.timeout(45_000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("AI provider error:", upstream.status, data?.error?.type || "unknown");
      return res.status(502).json({ error: "The AI provider could not complete the request. Please try again shortly." });
    }
    const reply = data?.choices?.[0]?.message?.content;
    if (!reply) return res.status(502).json({ error: "The AI provider returned an empty response." });
    return res.json({ reply, mode: "live", model: AI_MODEL });
  } catch (error) {
    console.error("AI request failed:", error.name || "Error");
    return res.status(502).json({ error: "The AI service is temporarily unavailable. Please try again." });
  }
});

app.use((err, _req, res, _next) => {
  console.error("Request error:", err.message);
  res.status(err.status || 500).json({ error: err.status === 413 ? "Request too large." : "An unexpected server error occurred." });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`MZINGA AI running on port ${PORT}`));
