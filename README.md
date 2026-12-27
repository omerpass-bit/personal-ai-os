# Personal AI OS

Ollama-powered local chat app. Prompts go to your local Ollama server, not a
hosted AI API.

## Run on your computer

Requirements: Node.js 20+, [Ollama](https://ollama.com/), and 8 GB RAM
recommended for the Qwen 2.5 3B model.

1. Clone this repository and enter the project directory:

   ```bash
   git clone https://github.com/omerpass-bit/personal-ai-os.git
   cd personal-ai-os
   ```

2. In a terminal, download a capable multilingual model:

   ```bash
   ollama pull qwen2.5:3b
   ```

3. In the project directory, start the app:

   ```bash
   npm start
   ```

4. Open <http://localhost:3000>. Select **qwen2.5:3b** from the hamburger
   menu's model selector.

Keep Ollama running while using the app. Its API must be available at
`http://127.0.0.1:11434`; set `OLLAMA_HOST` to use another endpoint or `PORT`
to change the web port.

## Features

- Lists installed Ollama models, remembers the selected model, and streams
  replies.
- Can pull models from the menu when at least 1 GB of disk space is available.
- Saves searchable conversation history in this browser's local storage.
- Keeps replies concise by default and responds in the user's language.

The 1.1B TinyLlama Q4 weights are also available as a
[GitHub Release asset](https://github.com/omerpass-bit/personal-ai-os/releases/tag/model-tinyllama-q4-v1).
This small model is useful for low-resource devices, but its answer quality is
limited; it is not Llama 3.2.

## Test

```bash
npm test
```