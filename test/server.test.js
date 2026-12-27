import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { prepareChatMessages, server, simpleGreetingReply } from "../server.js";

let baseUrl;

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("serves the chat page", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/html/);
  assert.match(await response.text(), /Personal AI OS/);
});

test("rejects an empty chat payload", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [] }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "messages must be a non-empty array",
  });
});

test("prepends concise-response instructions without changing chat history", () => {
  const history = [
    { role: "user", content: "Selam" },
    { role: "assistant", content: "Merhaba." },
  ];
  const prepared = prepareChatMessages(history);

  assert.equal(prepared[0].role, "system");
  assert.match(prepared[0].content, /one short sentence/);
  assert.deepEqual(prepared.slice(1), history);
});

test("answers standalone greetings briefly without calling the model", () => {
  assert.equal(
    simpleGreetingReply([{ role: "user", content: "Selam!" }]),
    "Merhaba! Nasıl yardımcı olabilirim?",
  );
  assert.equal(
    simpleGreetingReply([{ role: "user", content: "Hello" }]),
    "Hi! How can I help?",
  );
  assert.equal(
    simpleGreetingReply([{ role: "user", content: "Selam, bana bunu açıklar mısın?" }]),
    null,
  );
});

test("serves a standalone greeting directly as a chat stream", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Selam" }] }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/x-ndjson/);
  assert.deepEqual(JSON.parse(await response.text()), {
    message: { role: "assistant", content: "Merhaba! Nasıl yardımcı olabilirim?" },
    done: true,
  });
});

test("rejects invalid model names", async () => {
  const response = await fetch(`${baseUrl}/api/models/pull`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "https://example.com/model" }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Invalid model name" });
});

test("rejects unsupported methods", async () => {
  const response = await fetch(baseUrl, { method: "POST" });
  assert.equal(response.status, 405);
});
