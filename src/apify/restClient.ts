const APIFY_BASE = "https://api.apify.com/v2";

export type ActorRunStatus =
  | "READY"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "TIMING-OUT"
  | "TIMED-OUT"
  | "ABORTING"
  | "ABORTED";

export interface ActorRun {
  id: string;
  status: ActorRunStatus;
  defaultDatasetId?: string;
  statusMessage?: string;
}

function actorIdToPath(actorId: string): string {
  return actorId.replace("/", "~");
}

async function apifyFetch<T>(
  token: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const url = `${APIFY_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Apify API ${init?.method ?? "GET"} ${path} failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
  return (await res.json()) as T;
}

export async function startActorRun(
  token: string,
  actorId: string,
  input: Record<string, unknown>,
  options?: { timeoutSecs?: number; memoryMbytes?: number },
): Promise<ActorRun> {
  const actPath = actorIdToPath(actorId);
  const body: Record<string, unknown> = { input };
  if (options?.timeoutSecs !== undefined) body.timeout = options.timeoutSecs;
  if (options?.memoryMbytes !== undefined) body.memory = options.memoryMbytes;
  const data = await apifyFetch<{ data: ActorRun }>(token, `/acts/${actPath}/runs`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return data.data;
}

export async function getActorRun(token: string, runId: string): Promise<ActorRun> {
  const data = await apifyFetch<{ data: ActorRun }>(token, `/actor-runs/${runId}`);
  return data.data;
}

export async function waitForRun(
  token: string,
  runId: string,
  opts: { pollMs: number; maxWaitMs: number },
): Promise<ActorRun> {
  const deadline = Date.now() + opts.maxWaitMs;
  let last: ActorRun | undefined;
  while (Date.now() < deadline) {
    last = await getActorRun(token, runId);
    if (
      last.status === "SUCCEEDED" ||
      last.status === "FAILED" ||
      last.status === "TIMED-OUT" ||
      last.status === "ABORTED"
    ) {
      return last;
    }
    await new Promise((r) => setTimeout(r, opts.pollMs));
  }
  throw new Error(
    `Timed out after ${opts.maxWaitMs}ms waiting for Apify run ${runId}. Last status: ${last?.status ?? "unknown"}. Increase APIFY_MAX_WAIT_MS if the actor needs more time.`,
  );
}

export async function fetchDatasetItems(
  token: string,
  datasetId: string,
): Promise<unknown[]> {
  const data = await apifyFetch<unknown[]>(
    token,
    `/datasets/${datasetId}/items?format=json&clean=true`,
  );
  return data;
}
