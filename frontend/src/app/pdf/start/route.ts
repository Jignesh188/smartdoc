import { start } from "workflow/api";
import { expirePdf, indexPdf } from "../../../workflows/pdf";
import { pdfBackend, protectionHeaders } from "../../../lib/pdfBackend";

async function schedule(flow: typeof indexPdf, id: string, key: string) {
  try {
    await start(flow, [id], { hook: { token: `pdf-${key}-${id}` } });
  } catch (error) {
    // A repeated browser request can reuse the already-admitted workflow.
    if (!(error instanceof Error && error.name === "HookConflictError"))
      throw error;
  }
}

export async function POST(req: Request) {
  const cookie = req.headers.get("cookie");
  if (!cookie || !cookie.includes("smartdoc_token="))
    return Response.json({ detail: "Sign in first." }, { status: 401 });
  if (!process.env.CRON_SECRET) {
    return Response.json(
      { detail: "PDF processing is not configured." },
      { status: 503 },
    );
  }
  const params = new URL(req.url).searchParams;
  const query = new URLSearchParams({
    workspace_id: params.get("workspace_id") || "",
    filename: params.get("filename") || "",
  });
  let data: ArrayBuffer;
  try {
    data = await req.arrayBuffer();
  } catch {
    return Response.json(
      { detail: "Could not read the uploaded PDF." },
      { status: 400 },
    );
  }
  if (data.byteLength > 4_500_000) {
    return Response.json(
      { detail: "Choose a PDF up to 4.5 MB." },
      { status: 413 },
    );
  }
  let upstream: Response;
  try {
    upstream = await fetch(pdfBackend() + "/upload?" + query, {
      method: "POST",
      headers: {
        cookie,
        "Content-Type": "application/pdf",
        ...protectionHeaders(),
      },
      body: data,
      redirect: "error",
    });
  } catch {
    return Response.json(
      { detail: "PDF upload service is temporarily unavailable." },
      { status: 502 },
    );
  }
  if (!upstream.ok) {
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  }
  let payload: { source: { id: string; status: string }; duplicate: boolean };
  try {
    payload = await upstream.json();
  } catch {
    return Response.json(
      { detail: "Invalid response from PDF upload service." },
      { status: 502 },
    );
  }
  const { source, duplicate } = payload;
  if (source.status === "processing") {
    try {
      await Promise.all([
        schedule(expirePdf, source.id, "expiry"),
        schedule(indexPdf, source.id, "index"),
      ]);
    } catch {
      return Response.json(
        { detail: "PDF saved, but background processing could not start." },
        { status: 503 },
      );
    }
  }
  return Response.json(
    { source, duplicate },
    { headers: { "Cache-Control": "no-store" } },
  );
}
