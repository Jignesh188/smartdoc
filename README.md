# SmartDoc

Next.js, FastAPI, MongoDB and Pinecone power the workspace. Google Gemini describes figures and scans. Google Gemini embeds passages and queries. Groq handles chat. See [PDF ingestion](INGESTION.md) for deployment and migration instructions.

## Local development

Use Python 3.12, Node.js 22 or later, and MongoDB Atlas or a replica set with transaction support. From a fresh checkout, open two PowerShell terminals. Preserve any existing environment files.

In the first terminal, prepare the API.

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set a random JWT_SECRET_KEY of at least 32 characters and a separate random CRON_SECRET. Configure MongoDB, Pinecone, Google Gemini and Groq in backend/.env. Keep the embedding model and index dimension consistent with existing vectors. Then start the API.

```powershell
.\.venv\Scripts\python -m uvicorn app.main:app --reload --reload-dir app --port 8000
```

In the second terminal, prepare the web app.

```powershell
cd frontend
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Keep CRON_SECRET and provider keys on the backend. Run npm run dev from frontend and open http://localhost:3000. Use the same hostname for both services so session cookies work.

## Code map

| Location | Responsibility |
| --- | --- |
| backend/app/main.py | ASGI startup, CORS, safe request errors |
| backend/app/api/router.py | Register resource routers once beneath /api/v1 |
| backend/app/api/routes | Authentication, ownership and HTTP responses for each resource |
| backend/app/api/pdf_request.py | Raw PDF request, MIME, filename, signature and size validation |
| backend/app/core | Validated settings, database clients, security, logging and rate limiting |
| backend/app/models | Request and response types and collection names |
| backend/app/services | PDF parsing, captioning, chunking, embedding, indexing, storage and hybrid retrieval |
| frontend/src/app | Next.js routes, branding, styles and workspace composition |
| frontend/src/features/session | Profile, workspace selection, cookie refresh and logout |
| frontend/src/features/chat | Chat state, history and message rendering helpers |
| frontend/src/features/documents | Upload state, source list, evidence, gallery, library and status components |
| frontend/src/features/workspace | Deletion state and preferences panel |
| frontend/src/components | Reusable accessible dialogs and authenticated media |
| frontend/src/config, lib, types | Browser settings, shared API clients and TypeScript contracts |

Add an API resource by declaring its router under api/routes, registering it in api/router.py,
and defining request and public response models under models. Keep provider calls and persistence
in services. The workspace owns navigation and composes feature hooks. Hooks own async state and
pass data and callbacks to components. Never place provider credentials in NEXT_PUBLIC variables.

## Verification

Run npm run build and npx tsc --noEmit from frontend. The separate SmartDoc regression archive
can be extracted over a disposable source copy for automated testing. From frontend run
node --test pdfUpload.test.cjs. From backend run python -m unittest -v test_uploads.
The suite uses a disposable local mongod replica set and simulated external providers.
Set MONGOD to the executable path when mongod is unavailable on PATH.
