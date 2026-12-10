# Agentic Code Generator (Local Fallback + Docker Compose)

Full-stack multi-step agentic code generator with real-time Server-Sent Events (SSE) progress streaming, Docker sandbox verification, automatic Local MemorySaver fallback or PostgreSQL persistent checkpointing, human diff approval, and revision loops.

## Option 1: Run Locally Without PostgreSQL (Zero-DB Fallback Mode)

1. Copy `.env.example` to `.env.local` and set `OPENAI_API_KEY="sk-..."`. Leave `DATABASE_URL=""` empty.
2. Pre-pull the sandbox image:
   ```bash
   docker pull node:22-alpine
   ```
3. Install and run:
   ```bash
   npm install
   npm run dev
   ```
   The app automatically uses an in-memory `MemorySaver` checkpointer (persisted across Next.js HMR reloads via `globalThis`) and displays a **Local Memory Mode** badge in the UI.

## Option 2: Run Full Stack with Docker Compose (PostgreSQL + App)

1. Set your `OPENAI_API_KEY` (and optional `HOST_TARGET_REPO` path) in `.env` or your shell environment:
   ```bash
   export OPENAI_API_KEY="sk-..."
   ```
2. Start PostgreSQL and the Next.js app together:
   ```bash
   docker compose up --build
   ```
   The app connects automatically to `postgres:5432` and displays a **PostgreSQL Persistent Mode** badge in the UI.
