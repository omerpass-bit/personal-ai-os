# Personal AI OS

A local-first chat interface powered by Ollama. The application runs on your
machine and keeps conversations out of hosted AI APIs.

## Requirements

- Node.js 20 or newer
- [Ollama](https://ollama.com/)
- A local model, for example `llama3.2:1b`

## Start

```bash
npm start
```

Ollama API'si `http://127.0.0.1:11434` adresinde çalışmalıdır. Bu ortamda model
olarak TinyLlama 1.1B Q4 (Ollama adıyla `llama3.2:1b`) yapılandırılmıştır:

```bash
docker exec personal-ai-ollama ollama list
```

Open `http://localhost:3000`.

The web UI lists installed Ollama models, remembers the selected model, and
uses it automatically for chats. Use the model field to install another Ollama
model (for example, `qwen2.5:0.5b`). Pulling is blocked when less than 1 GB of
disk space is available.

Set `OLLAMA_HOST` to use a different Ollama endpoint or `PORT` to use a
different web port.

## Test

```bash
npm test
```