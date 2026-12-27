export const CONVERSATIONS_STORAGE_KEY = "personal-ai-conversations";

function isConversation(value) {
  return value
    && typeof value.id === "string"
    && typeof value.title === "string"
    && typeof value.updatedAt === "string"
    && Number.isFinite(Date.parse(value.updatedAt))
    && Array.isArray(value.messages)
    && value.messages.every((message) =>
      message
      && ["user", "assistant"].includes(message.role)
      && typeof message.content === "string");
}

export function readConversations(storage) {
  const raw = storage.getItem(CONVERSATIONS_STORAGE_KEY);
  if (raw === null) return [];

  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isConversation)) {
    throw new Error("Kayıtlı sohbet geçmişi geçersiz biçimde.");
  }
  return parsed;
}

export function saveConversation(storage, conversations, conversation) {
  if (!isConversation(conversation)) {
    throw new Error("Sohbet kaydedilemedi: kayıt biçimi geçersiz.");
  }

  const updated = [
    ...conversations.filter((item) => item.id !== conversation.id),
    conversation,
  ].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  storage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function filterConversations(conversations, query) {
  const term = query.trim().toLowerCase();
  if (!term) return conversations;

  return conversations.filter((conversation) =>
    [conversation.title, ...conversation.messages.map((message) => message.content)]
      .some((text) => text.toLowerCase().includes(term)));
}

export function conversationTitle(messages) {
  const firstUserMessage = messages.find((message) => message.role === "user");
  if (!firstUserMessage) return "Yeni sohbet";

  const title = firstUserMessage.content.replace(/\s+/g, " ").trim();
  return title.length > 48 ? `${title.slice(0, 48)}…` : title;
}
