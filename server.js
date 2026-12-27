import http from "node:http";
import { readFile, statfs } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const port = Number(process.env.PORT || 3000);
const ollamaHost = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/$/, "");
const minimumPullSpace = 1024 ** 3;
const conciseSystemPrompt = [
  "You are a concise, helpful assistant.",
  "Reply in the same language as the user.",
  "Keep greetings and acknowledgements to one short sentence.",
  "Answer straightforward questions directly in 1-3 sentences.",
  "Give longer explanations only when requested or needed.",
  "Avoid unnecessary recaps, lists, and follow-up questions.",
  "Do not omit important information or safety guidance.",
].join(" ");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

function json(res, status, value) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

async function serveStatic(req, res) {
  const pathname = req.url === "/" ? "/index.html" : new URL(req.url, "http://localhost").pathname;
  const requested = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(publicDir, requested);

  if (!filePath.startsWith(publicDir)) {
    json(res, 403, { error: "Forbidden" });
    return;
  }

  try {
    const body = await readFile(filePath);
    res.writeHead(200, { "content-type": contentTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(body);
  } catch {
    json(res, 404, { error: "Not found" });
  }
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function prepareChatMessages(messages) {
  return [
    { role: "system", content: conciseSystemPrompt },
    ...messages,
  ];
}

export function simpleGreetingReply(messages) {
  const latestUserMessage = [...messages].reverse().find((message) => message.role === "user");
  if (typeof latestUserMessage?.content !== "string") return null;

  const greeting = latestUserMessage.content.trim();
  if (/^(?:selam(?:lar)?|merhaba|günaydın|iyi günler|iyi akşamlar|iyi geceler)[!.?,…\s]*$/iu.test(greeting)) {
    return "Merhaba! Nasıl yardımcı olabilirim?";
  }
  if (/^(?:hi|hey|hello|good morning|good afternoon|good evening)[!.?,…\s]*$/iu.test(greeting)) {
    return "Hi! How can I help?";
  }
  if (/^hola[!.?,…\s]*$/iu.test(greeting)) {
    return "¡Hola! ¿En qué puedo ayudarte?";
  }
  return null;
}

async function streamOllama(pathname, body, res) {
  const upstream = await fetch(`${ollamaHost}${pathname}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!upstream.ok) {
    const detail = await upstream.text();
    json(res, 502, { error: "Ollama request failed", detail });
    return;
  }

  res.writeHead(200, {
    "content-type": "application/x-ndjson; charset=utf-8",
    "cache-control": "no-cache",
  });
  const reader = upstream.body?.getReader();
  if (!reader) {
    res.end();
    return;
  }
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!res.write(value)) {
      await new Promise((resolve) => res.once("drain", resolve));
    }
  }
  res.end();
}

export async function handleChat(req, res) {
  let body;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: "Invalid JSON" });
    return;
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    json(res, 400, { error: "messages must be a non-empty array" });
    return;
  }

  const greeting = simpleGreetingReply(body.messages);
  if (greeting) {
    res.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache",
    });
    res.end(`${JSON.stringify({ message: { role: "assistant", content: greeting }, done: true })}\n`);
    return;
  }

  await streamOllama("/api/chat", {
    model: body.model || "llama3.2:1b",
    messages: prepareChatMessages(body.messages),
    stream: true,
    options: { num_predict: 192, temperature: 0.4, repeat_penalty: 1.15 },
  }, res);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/chat") {
      await handleChat(req, res);
      return;
    }
    if (req.method === "POST" && req.url === "/api/models/pull") {
      let body;
      try {
        body = await readJson(req);
      } catch {
        json(res, 400, { error: "Invalid JSON" });
        return;
      }
      if (typeof body.name !== "string" || body.name.includes("://") || !/^[a-zA-Z0-9._:/-]{1,128}$/.test(body.name)) {
        json(res, 400, { error: "Invalid model name" });
        return;
      }
      const disk = await statfs("/");
      const availableBytes = disk.bavail * disk.bsize;
      if (availableBytes < minimumPullSpace) {
        json(res, 507, {
          error: "Insufficient disk space to safely download a model",
          availableBytes,
          requiredBytes: minimumPullSpace,
        });
        return;
      }
      await streamOllama("/api/pull", { name: body.name, stream: true }, res);
      return;
    }
    if (req.method === "GET" && (req.url?.startsWith("/api/") || req.url === "/api")) {
      if (req.url !== "/api/health" && req.url !== "/api/models") {
        json(res, 404, { error: "Not found" });
        return;
      }
      try {
        const response = await fetch(`${ollamaHost}/api/tags`);
        const disk = response.ok ? await statfs("/") : null;
        json(res, response.ok ? 200 : 502, response.ok
          ? {
            ...await response.json(),
            availableBytes: disk.bavail * disk.bsize,
          }
          : { error: "Ollama is unavailable" });
      } catch {
        json(res, 502, { error: "Ollama is unavailable" });
      }
      return;
    }
    if (req.method === "GET") {
      await serveStatic(req, res);
      return;
    }
    json(res, 405, { error: "Method not allowed" });
  } catch (error) {
    json(res, 500, { error: "Internal server error", detail: String(error) });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(port, "127.0.0.1", () => {
    console.log(`Personal AI OS: http://127.0.0.1:${port}`);
  });
}

export { server };
