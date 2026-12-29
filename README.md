# abou.ai

A chat workspace with topic personas, history, a prompt library and a demo mode. React + TypeScript + Vite, no backend.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type check + production build in dist/
```

It starts in **demo mode** (scripted answers, no key). Type `/error` to see the error and retry state.

## Put it online

See `DEPLOY.md`: a small Flask server in `server/` holds the API key.

## Real answers

Open **Settings** and choose a provider:

- **Anthropic**: paste your API key. Default model `claude-sonnet-5-6`.
- **OpenAI-compatible**: base URL, model name and key. For local Ollama use `http://localhost:11434/v1`, no key. Ollama must allow the app's origin (see `OLLAMA_ORIGINS`).

You can also copy `.env.example` to `.env.local`. **Values starting with `VITE_` are compiled into the public bundle**, so use them only on your own machine.

## Structure

```
src/
  types.ts            shared types
  data/topics.ts      topics: system prompts, starters, templates, accents, disclaimers
  services/ai/        the only code that talks to AI providers (anthropic, openai, mock)
  hooks/              chat state and streaming, theme, voice input
  lib/                storage, export, snapshot links, guardrails
  components/         UI
```

Add a provider: write a `Provider` (an async generator of text) and register it in `services/ai/index.ts`.

## Limits

- **No browsing or retrieval.** The "Sources / Assumptions" panel shows what the model says about itself. It is not verified.
- **Data lives in this browser** (localStorage). Clearing site data deletes it. Export what matters.
- **Snapshot links** contain the whole chat text. Anyone with the link can read it, it works only where the app is hosted, and it can be forged.
- **Rate limit and PII warning** are client-side hints, not security.
- **Temperature**: current Claude models do not accept it, so the slider is sent to Claude as a style instruction. OpenAI-compatible providers get the real parameter.
- **Before going public**: move API calls to your own server so users never handle your key.
