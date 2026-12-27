import {
  conversationTitle,
  filterConversations,
  readConversations,
  saveConversation,
} from "./conversation-store.js";

const form = document.querySelector("#chat-form");
const prompt = document.querySelector("#prompt");
const messages = document.querySelector("#messages");
const send = document.querySelector("#send");
const status = document.querySelector("#status");
const modelSelect = document.querySelector("#model");
const pullForm = document.querySelector("#pull-form");
const modelName = document.querySelector("#model-name");
const pullButton = document.querySelector("#pull");
const pullStatus = document.querySelector("#pull-status");
const menuToggle = document.querySelector("#menu-toggle");
const menuClose = document.querySelector("#menu-close");
const sidebar = document.querySelector("#sidebar");
const menuBackdrop = document.querySelector("#menu-backdrop");
const newChat = document.querySelector("#new-chat");
const conversationSearch = document.querySelector("#conversation-search");
const conversationList = document.querySelector("#conversation-list");
const historyStatus = document.querySelector("#history-status");
const history = [];
let canPullModels = false;
let conversations = [];
let activeConversationId = null;
let historyStorageReady = true;

function setMenuOpen(open) {
  sidebar.hidden = !open;
  menuBackdrop.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Menüyü kapat" : "Menüyü aç");
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "";
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

function addMessage(role, text) {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const label = document.createElement("strong");
  label.textContent = role === "user" ? "Sen" : "Assistant";
  const body = document.createElement("p");
  body.textContent = text;
  article.append(label, body);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
  return body;
}

function renderConversations() {
  const visible = filterConversations(conversations, conversationSearch.value);
  conversationList.replaceChildren();
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "conversation-empty";
    empty.textContent = conversationSearch.value.trim()
      ? "Eşleşen sohbet bulunamadı."
      : "Henüz kayıtlı sohbet yok.";
    conversationList.append(empty);
    return;
  }

  for (const conversation of visible) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "conversation-item";
    item.setAttribute("aria-current", String(conversation.id === activeConversationId));
    const title = document.createElement("span");
    title.textContent = conversation.title;
    const updated = document.createElement("small");
    updated.textContent = new Date(conversation.updatedAt).toLocaleString("tr-TR", {
      dateStyle: "short",
      timeStyle: "short",
    });
    item.append(title, updated);
    item.addEventListener("click", () => openConversation(conversation.id));
    conversationList.append(item);
  }
}

function persistActiveConversation() {
  if (!history.length) return;
  if (!historyStorageReady) {
    historyStatus.textContent = "Geçmiş okunamadığı için sohbet kaydedilemiyor.";
    historyStatus.dataset.state = "error";
    return;
  }

  activeConversationId ||= crypto.randomUUID();
  const existing = conversations.find((item) => item.id === activeConversationId);
  const conversation = {
    id: activeConversationId,
    title: existing?.title || conversationTitle(history),
    updatedAt: new Date().toISOString(),
    messages: history.map((message) => ({ ...message })),
  };

  try {
    conversations = saveConversation(window.localStorage, conversations, conversation);
    historyStatus.textContent = "Sohbetler bu tarayıcıda yerel olarak saklanır.";
    historyStatus.dataset.state = "ready";
    renderConversations();
  } catch (error) {
    historyStatus.textContent = `Sohbet kaydedilemedi: ${error.message}`;
    historyStatus.dataset.state = "error";
  }
}

function openConversation(id) {
  const conversation = conversations.find((item) => item.id === id);
  if (!conversation) return;

  activeConversationId = conversation.id;
  history.splice(0, history.length, ...conversation.messages.map((message) => ({ ...message })));
  messages.replaceChildren();
  for (const message of history) addMessage(message.role, message.content);
  renderConversations();
  setMenuOpen(false);
}

try {
  conversations = readConversations(window.localStorage)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
} catch (error) {
  historyStorageReady = false;
  historyStatus.textContent = `Sohbet geçmişi okunamadı: ${error.message}`;
  historyStatus.dataset.state = "error";
}
renderConversations();

async function loadModels(preferredModel) {
  try {
    const response = await fetch("/api/models");
    if (!response.ok) throw new Error("Ollama bağlantısı kurulamadı");
    const data = await response.json();
    const models = data.models || [];
    const selected = preferredModel || localStorage.getItem("personal-ai-model");
    modelSelect.replaceChildren();
    for (const model of models) {
      const option = document.createElement("option");
      option.value = model.name;
      option.textContent = `${model.name} · ${model.details?.parameter_size || "yerel"}`;
      modelSelect.append(option);
    }
    modelSelect.disabled = models.length === 0;
    if (models.length) {
      modelSelect.value = models.some((item) => item.name === selected)
        ? selected
        : models[0].name;
      localStorage.setItem("personal-ai-model", modelSelect.value);
    } else {
      const option = document.createElement("option");
      option.textContent = "Henüz model yok";
      modelSelect.append(option);
    }
    const disk = formatBytes(data.availableBytes);
    status.textContent = models.length ? `${models.length} model · ${disk} boş` : `Model yok · ${disk} boş`;
    status.dataset.state = "ready";
    canPullModels = data.availableBytes >= 1024 ** 3;
    pullButton.disabled = !canPullModels;
    pullStatus.textContent = pullButton.disabled
      ? `Yeni model için en az 1 GB boş alan gerekli. Şu an ${disk} boş alan var.`
      : "Model adını yazıp yükleyin (ör. qwen2.5:0.5b). Seçilen model sohbetlerde otomatik kullanılır.";
  } catch {
    status.textContent = "Ollama çevrimdışı";
    status.dataset.state = "error";
    modelSelect.disabled = true;
    canPullModels = false;
    pullButton.disabled = true;
    pullStatus.textContent = "Ollama servisine bağlanılamadı.";
  }
}

modelSelect.addEventListener("change", () => {
  localStorage.setItem("personal-ai-model", modelSelect.value);
});

menuToggle.addEventListener("click", () => setMenuOpen(sidebar.hidden));
menuClose.addEventListener("click", () => setMenuOpen(false));
menuBackdrop.addEventListener("click", () => setMenuOpen(false));
conversationSearch.addEventListener("input", renderConversations);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !sidebar.hidden) setMenuOpen(false);
});

newChat.addEventListener("click", () => {
  activeConversationId = null;
  history.length = 0;
  messages.replaceChildren();
  addMessage("assistant", "Merhaba. Bir model seçip sohbet etmeye başlayabilirsin.");
  renderConversations();
  setMenuOpen(false);
  prompt.focus();
});

pullForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = modelName.value.trim();
  if (!name) return;

  pullButton.disabled = true;
  modelName.disabled = true;
  pullStatus.textContent = `${name} indiriliyor...`;
  try {
    const response = await fetch("/api/models/pull", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Model indirilemedi");
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("İndirme akışı başlatılamadı");
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const packet = JSON.parse(line);
        if (packet.error) throw new Error(packet.error);
        const percent = packet.total ? Math.floor(packet.completed / packet.total * 100) : null;
        pullStatus.textContent = percent === null
          ? packet.status || "Model hazırlanıyor..."
          : `${packet.status || "İndiriliyor"} · %${percent}`;
      }
      if (done) break;
    }
    await loadModels(name);
    pullStatus.textContent = `${name} yüklendi ve seçildi.`;
    modelName.value = "";
  } catch (error) {
    pullStatus.textContent = `Yükleme başarısız: ${error.message}`;
  } finally {
    modelName.disabled = false;
    pullButton.disabled = !canPullModels;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const text = prompt.value.trim();
  if (!text) return;
  if (!modelSelect.value || modelSelect.disabled) {
    addMessage("assistant", "Önce Ollama'da kullanılabilir bir model yükleyin.");
    return;
  }

  prompt.value = "";
  prompt.disabled = true;
  send.disabled = true;

  addMessage("user", text);
  history.push({ role: "user", content: text });
  persistActiveConversation();
  const assistantBody = addMessage("assistant", "");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: modelSelect.value, messages: history }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || error.error || "Request failed");
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error("Streaming is unavailable");

    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const packet = JSON.parse(line);
        if (packet.message?.content) {
          assistantBody.textContent += packet.message.content;
        }
      }

      if (done) {
        if (buffer.trim()) {
          const packet = JSON.parse(buffer);
          if (packet.message?.content) assistantBody.textContent += packet.message.content;
        }
        break;
      }
    }

    history.push({ role: "assistant", content: assistantBody.textContent });
    persistActiveConversation();
  } catch (error) {
    assistantBody.textContent = `Bağlantı hatası: ${error.message}`;
    status.textContent = "Ollama çevrimdışı";
    status.dataset.state = "error";
  } finally {
    prompt.disabled = false;
    send.disabled = false;
    prompt.focus();
  }
});

prompt.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

loadModels();
