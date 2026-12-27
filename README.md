# SmartDoc

Next.js, FastAPI, MongoDB and Pinecone power the workspace. Google Gemini describes figures and scans. Google Gemini embeds passages and queries. Groq handles chat. See [Ingestion and shared quotas](#ingestion-and-shared-quotas) for deployment settings.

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

## Ingestion and shared quotas

New PDF text and webpage chunks target 1,400 characters with up to 140 characters of overlap. Splits respect document boundaries. These values are characters, not model tokens. Existing vectors stay searchable and need no migration. To tune new imports, set CHUNK_SIZE and CHUNK_OVERLAP in the backend environment and restart. Hosted variables override defaults.

Set FIRECRAWL_API_KEY for webpage ingestion. For shared keys, set EMBEDDING_RPM, VISION_RPM, GROQ_RPM and FIRECRAWL_RPM below the corresponding account limits, allowing room for other applications. Zero disables that extra ceiling. These counters use fixed minute windows shared through Redis with MongoDB fallback. They count requests, including batches, and do not measure token or daily allowances. Keep the existing per-user and IP limits.

Sources become available after vector verification and MongoDB commit. Check the maintenance endpoint with your scheduler using GET /api/v1/sources/maintenance and an Authorization header containing Bearer followed by CRON_SECRET. Keep that secret private. The bundled daily schedule runs bounded cleanup and caption recovery concurrently. A running API also checks for cleanup every five minutes. On suspended deployments monitor overdue jobs and schedule more frequent calls if your plan allows.

## Verification

From frontend run npm.cmd run build and node node_modules/typescript/bin/tsc --noEmit --incremental false. Run the following offline smoke checks in PowerShell from backend after configuring local settings. They use in-memory data and simulated search providers.

```powershell
@'
import asyncio
from unittest.mock import AsyncMock, patch
from app.main import app
from app.models.schemas import ChatQueryRequest
from app.services import retrieval
from app.services.chunking import build_multimodal_chunks, get_settings
from app.services.pdf_parser import ExtractedElement

assert "/api/v1/chat/query" in app.openapi()["paths"]
table = ExtractedElement("table", 1, "| H |\n|---|\n|" + "x"*30000 + "|")
chunks = build_multimodal_chunks("sample", "hash", [table], {})
assert chunks and max(len(c.raw_content) for c in chunks) <= get_settings().CHUNK_SIZE
req = ChatQueryRequest(workspace_id="ws", question="What was the price?")
with patch.object(retrieval, "_semantic", AsyncMock(side_effect=TimeoutError())), patch.object(retrieval, "_keywords", AsyncMock(return_value=[])):
    try:
        asyncio.run(retrieval.hybrid_search(req, {}, "ns", ["source"]))
    except retrieval.SearchUnavailable:
        pass
    else:
        raise AssertionError("Search outage reported as a miss")
print("Offline checks passed")
'@ | .\.venv\Scripts\python.exe -B -
```

Before deploying, use a disposable MongoDB replica set and test provider accounts to check concurrent imports, deletion during a response, two-client sign-out after account deletion, source expiry, and scoped search across files with identical titles.
