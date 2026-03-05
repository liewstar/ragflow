# RAGFlow Web Lite

Standalone minimal frontend for RAGFlow, implemented in a new `web-lite` directory to avoid conflicts with existing `web`.

## Scope

Implemented product scope:

- Login (`/v1/user/login`) with RSA-encrypted password.
- Dataset create (`/v1/kb/create`).
- File upload to dataset (`/v1/document/upload`).
- Auto parse after upload (`/v1/document/run`).
- Parse polling (`/v1/document/list`) until terminal state.
- Chat dialogs: create / switch / delete (`/v1/dialog/set`, `/v1/dialog/next`, `/v1/dialog/rm`).
- Conversation create / fetch (`/v1/conversation/set`, `/v1/conversation/get`, `/v1/conversation/list`).
- Streaming completion (`/v1/conversation/completion`, SSE).
- Model provider settings with adapter protocol (`set_api_key` + `add_llm` compatible).
- Auto-assign tenant default chat + embedding models (`/v1/user/set_tenant_info`) after provider connection.

## Tech Stack

- Vite
- React + TypeScript
- React Router
- TanStack Query
- Axios
- eventsource-parser
- TailwindCSS

## Run

```bash
cd web-lite
npm install
npm run dev -- --port 9223
```

Default URL: `http://127.0.0.1:9223`

## Build

```bash
cd web-lite
npm run build
```

## Proxy Configuration

Configured in `vite.config.ts`:

- `/v1` -> `http://127.0.0.1:9380`
- `/api` -> `http://127.0.0.1:9380`
- `/api/v1/admin` -> `http://127.0.0.1:9381` (optional)

## Environment Variables

- `VITE_RSA_PUBLIC_KEY`: optional override for login RSA public key.

## Manual QA Checklist

1. Login success stores `Authorization`, `token`, `userInfo`.
2. Login failure does not persist credentials.
3. Dataset can be created with name only.
4. Upload triggers parse automatically.
5. Input is disabled until at least one parsed-ready file is available.
6. New chat binds current dataset.
7. Switching chats loads correct history.
8. Deleting chat updates current selection correctly.
9. Streaming output updates incrementally and can be stopped.
10. Provider quick mode works with minimal required fields.
11. Advanced mode exposes provider-specific fields when needed.
12. Tenant default chat + embedding models are auto-selected after provider connect.
13. 401 clears auth and redirects to login.
14. Desktop and mobile flows remain usable.
