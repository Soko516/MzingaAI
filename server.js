const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/healthz", (_req, res) => res.json({ ok: true, app: "MZINGA AI" }));

app.post("/api/assistant", (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) return res.status(400).json({ error: "Please enter a message." });
  // Demo response only. Connect a real AI provider securely before production.
  res.json({
    reply: "Thanks for your question. I’m the MZINGA AI demo assistant. A live AI provider will be connected in a later release. For now, tell me whether you need help with marketing, customers, sales, or daily operations.",
    mode: "demo"
  });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, "0.0.0.0", () => console.log(`MZINGA AI running on port ${PORT}`));
