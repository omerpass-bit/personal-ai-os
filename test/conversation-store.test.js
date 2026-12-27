import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONVERSATIONS_STORAGE_KEY,
  conversationTitle,
  filterConversations,
  readConversations,
  saveConversation,
} from "../public/conversation-store.js";

function createStorage(initialValue = null) {
  let value = initialValue;
  return {
    getItem(key) {
      assert.equal(key, CONVERSATIONS_STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      assert.equal(key, CONVERSATIONS_STORAGE_KEY);
      value = nextValue;
    },
  };
}

test("saves, reloads, and orders conversations by most recent update", () => {
  const storage = createStorage();
  const older = {
    id: "older",
    title: "Earlier chat",
    updatedAt: "2026-01-01T00:00:00.000Z",
    messages: [{ role: "user", content: "Hello" }],
  };
  const newer = {
    id: "newer",
    title: "Recent chat",
    updatedAt: "2026-01-02T00:00:00.000Z",
    messages: [{ role: "assistant", content: "Hi" }],
  };

  const saved = saveConversation(storage, [older], newer);
  assert.deepEqual(saved.map((conversation) => conversation.id), ["newer", "older"]);
  assert.deepEqual(readConversations(storage), saved);
});

test("searches conversation titles and message content case-insensitively", () => {
  const conversations = [{
    id: "chat",
    title: "Project planning",
    updatedAt: "2026-01-01T00:00:00.000Z",
    messages: [{ role: "assistant", content: "We chose a local model." }],
  }];

  assert.equal(filterConversations(conversations, "PLANNING").length, 1);
  assert.equal(filterConversations(conversations, "LOCAL MODEL").length, 1);
  assert.equal(filterConversations(conversations, "missing").length, 0);
});

test("builds a compact title from the first user message", () => {
  assert.equal(conversationTitle([
    { role: "assistant", content: "Welcome" },
    { role: "user", content: "  Help me\n plan this project  " },
  ]), "Help me plan this project");
  assert.equal(conversationTitle([{ role: "user", content: "x".repeat(50) }]), `${"x".repeat(48)}…`);
});

test("rejects malformed saved history instead of silently discarding it", () => {
  assert.throws(
    () => readConversations(createStorage('{"not":"an array"}')),
    /geçersiz biçimde/,
  );
});
