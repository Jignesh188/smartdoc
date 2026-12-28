# SmartDoc

SmartDoc is a workspace for asking questions about PDFs and public web pages. Open a citation to compare an answer with the text, table, or figure that supported it.

## Using SmartDoc

1. Create an account or sign in, then choose a workspace.
2. Upload a PDF or paste a public link in the chat. Include a question with the link to ask about it immediately.
3. Choose Quick, Balanced, or Deep to adjust how much evidence the answer can use.
4. Open a numbered citation to review the passage. For uploaded PDFs, the evidence panel also supports page previews.
5. Continue in the same conversation for follow-up questions. Start a new conversation to reset the conversational context.

Voice typing is available in supported browsers on HTTPS or localhost. Select the microphone, speak, then stop to edit the transcript before sending. Cancel restores the previous draft. SmartDoc does not save microphone audio. The browser may use an online speech service.

## How answers work

SmartDoc splits source content into searchable passages. It combines keyword matches with semantic similarity, ranks the results, and sends selected evidence to the answer model. Recent conversation turns help interpret follow-ups. The original sources remain the basis for factual answers.

| Component | Role |
| --- | --- |
| Next.js, React and TypeScript | Chat, document library and evidence viewer |
| FastAPI and LangChain | Source processing, conversation context and answer generation |
| MongoDB and Pinecone | Workspace data, evidence and vector search |
| Gemini, Groq and Firecrawl | Embeddings and visual descriptions, answer generation and link reading |
| Redis | Optional caching and shared request counters |

## Local development

Use Python 3.12, Node.js 22, npm and a transaction-capable MongoDB deployment. Use separate development resources for the database, vector index and provider accounts.

### Start the API

Run these PowerShell commands from the repository root.

~~~powershell
Set-Location backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
~~~

Configure the local environment using the example settings. Generate independent, random signing and maintenance secrets. Configure the database, vector index and model providers. Link imports require Firecrawl. Match the vector dimension to the embedding model.

~~~powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app --port 8000
~~~

### Start the web app

Open a second PowerShell terminal at the repository root.

~~~powershell
Set-Location frontend
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev
~~~

Open [SmartDoc locally](http://localhost:3000). Use the same hostname for both services. Mixing localhost and a numeric loopback address can interfere with session cookies.

### Verify a release

Run these commands in the frontend directory with the development server stopped.

~~~powershell
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm.cmd run build
npm.cmd start
~~~

Check registration, sign-in, sign-out, workspace switching and conversation restoration with test accounts. Use a non-sensitive PDF and a public page to verify indexing, citations and follow-ups. Test on a narrow screen and with microphone permission denied.

## Limits and operations

- Sources have a limited lifetime. Retain your original documents.
- Linked PDFs are processed up to 20 pages. Long sources or provider limits can result in partial indexing. Check the coverage notice before relying on an answer.
- Scans and custom PDF fonts can produce incomplete text. Check the original page when a preview is unreadable.
- Configure shared request budgets below provider allowances. Monitor token, page and daily usage separately. Verify scheduled cleanup and caption recovery on hosted deployments.
- Keep credentials in private environment settings. Only browser-safe configuration belongs in public variables. Use HTTPS for hosted environments and avoid committing local configuration or customer documents.

## Author

Jignesh Prajapati · [Portfolio](http://jignesh-prajapati.web.app/) · [GitHub](https://github.com/Jignesh188) · [LinkedIn](https://www.linkedin.com/in/jignesh-prajapati-865719258)
