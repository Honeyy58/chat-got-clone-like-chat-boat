# ChatGPT Clone

A full-stack AI chat web app built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn-styled UI components, Vercel AI SDK, Drizzle ORM with Neon Postgres, and Clerk authentication (Google + Email).

## Features

- **Streaming AI Chat:** Real-time word-by-word responses via Vercel AI SDK (`streamText` + `useChat`), typing indicator, Stop button, Copy, and Regenerate.
- **Markdown & Syntax Highlighting:** GFM Markdown rendering (`react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js`) with a copy button on every code block.
- **Chat History & Sidebar:** Persistent chats in Postgres (`chats` and `messages` tables), auto-generated titles, `Today` / `Yesterday` / `Previous 7 days` / `Older` grouping, title + message search, inline rename, delete confirmation modal, and a responsive slide-over drawer on mobile.
- **Guest Mode & Authentication:** Visitors get 3 free chats tracked via an `httpOnly` guest cookie, then a compulsory sign-in modal (Google OAuth & Email via Clerk). Signing in migrates guest chats into the user's account with strict `user_id` / `guest_id` query isolation.

## Environment Variables

Copy `.env.example` to `.env.local` (or `.env`) and fill in your keys:

```env
# AI Provider (set OPENAI_API_KEY, or GROQ_API_KEY for Groq)
OPENAI_API_KEY=

# Neon Postgres connection string
DATABASE_URL=

# Clerk Authentication (enable Google + Email in Clerk Dashboard)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/
```

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Push the Drizzle schema to Postgres:
   ```bash
   npm run db:push
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).

## Deploy on Render

This repository includes a [`render.yaml`](./render.yaml) Blueprint for deploying as a Render Web Service.

### Option 1: Blueprint Deploy (Recommended)

1. Push this project to a GitHub or GitLab repository (make sure `.env` and `.env.local` are **not** committed).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New +** → **Blueprint**.
3. Connect your repository — Render automatically detects `render.yaml`.
4. Enter the secret environment variables prompted by Render (`OPENAI_API_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`).
5. Click **Apply** to build and launch the service.

### Option 2: Manual Web Service

1. In the Render Dashboard, click **New +** → **Web Service** and connect your repository.
2. Configure:
   - **Language / Runtime:** `Node`
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm run start`
3. Add all environment variables listed in `.env.example` (plus `NODE_VERSION=22.14.0` and `NODE_ENV=production`).
4. Deploy the service.

### Post-Deploy Checks

- Ensure your Neon Postgres database has the schema applied (`npm run db:push` locally against the same `DATABASE_URL`).
- In the **Clerk Dashboard**, add your Render URL (e.g. `https://your-app.onrender.com`) to your Clerk instance's allowed domains / redirect origins if using production Clerk keys, and ensure **Google** and **Email** sign-in methods are enabled.
