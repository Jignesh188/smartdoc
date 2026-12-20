import { sleep } from "workflow";
import { pdfBackend, protectionHeaders } from "../lib/pdfBackend";

// Only the opaque source ID and control state enter Workflow history.
async function checkpoint(id: string, operation: "advance" | "expiry") {
  "use step";
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error("Missing internal PDF credentials");
  const result = await fetch(`${pdfBackend()}/internal/${id}/${operation}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, ...protectionHeaders() },
    redirect: "error",
    signal: AbortSignal.timeout(55000),
  });
  if (!result.ok) throw new Error(`PDF checkpoint failed (${result.status})`);
  return (await result.json()) as {
    done?: boolean;
    wait: number;
    reason?: string;
    recover?: boolean;
  };
}

export async function indexPdf(id: string) {
  "use workflow";
  const deadline = Date.now() + 7 * 24 * 60 * 60 * 1000;
  while (Date.now() < deadline) {
    const result = await checkpoint(id, "advance");
    if (result.done) return;
    if (result.wait) {
      await sleep(result.wait * 1000);
    }
  }
}

// Independent of extraction success, cancellation and provider retries.
export async function expirePdf(id: string) {
  "use workflow";
  await sleep("30m");
  // Daily maintenance handles outstanding receipts after the retry window.
  const deadline = Date.now() + 8 * 24 * 60 * 60 * 1000;
  while (Date.now() < deadline) {
    const { wait, recover } = await checkpoint(id, "expiry");
    if (recover) {
      const retry = await checkpoint(id, "advance");
      if (!retry.done && retry.wait) await sleep(retry.wait * 1000);
      continue;
    }
    if (!wait) return;
    await sleep(wait * 1000);
  }
}
