import type { Env } from "./_shared";

const PHOENIX_MODEL_ID = "de7d3faf-762f-48e0-b3b7-9d0ac3a3fcf3";
const NANO_BANANA_PRO = "gemini-image-2";

const STYLE_SUFFIXES = [
  ", cinematic lighting, 35mm film, high detail",
  ", neon synthwave, vivid color, ultra sharp",
  ", oil painting, soft brush strokes, textured canvas",
  ", studio ghibli style, warm palette, hand-drawn lines",
  ", surreal dreamscape, dramatic clouds, glowing accents",
];

export class LeoError extends Error {
  status: number;
  body?: string;
  constructor(message: string, status = 500, body?: string) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

interface StartArgs {
  prompt: string;
  initImageBytes?: ArrayBuffer | null;
  initImageMime?: string;
  modelId?: string;
}

export async function startGeneration(env: Env, args: StartArgs): Promise<{ generationId: string; modelUsed: string }> {
  const apiKey = env.LEONARDO_API_KEY;
  if (!apiKey) throw new LeoError("LEONARDO_API_KEY not set", 500);

  const prompt = args.prompt + (STYLE_SUFFIXES[Math.floor(Math.random() * STYLE_SUFFIXES.length)] ?? "");
  const requested = args.modelId || env.LEONARDO_MODEL || NANO_BANANA_PRO;

  let initImageId: string | undefined;
  if (args.initImageBytes) {
    initImageId = await uploadInitImage(apiKey, args.initImageBytes, args.initImageMime || "image/jpeg");
  }

  try {
    return await startWithModel(apiKey, requested, prompt, initImageId);
  } catch (err) {
    if (err instanceof LeoError && err.status >= 400 && err.status < 500 && requested !== PHOENIX_MODEL_ID) {
      // 4xx fallback to Phoenix once.
      return await startWithModel(apiKey, PHOENIX_MODEL_ID, prompt, initImageId);
    }
    throw err;
  }
}

async function startWithModel(apiKey: string, modelId: string, prompt: string, initImageId?: string) {
  const isV2 = modelId === NANO_BANANA_PRO;
  const url = isV2
    ? "https://cloud.leonardo.ai/api/rest/v2/generations"
    : "https://cloud.leonardo.ai/api/rest/v1/generations";

  const body = isV2
    ? {
        modelId,
        prompt,
        height: 1024,
        width: 1024,
        ...(initImageId ? { init_image_id: initImageId } : {}),
      }
    : {
        modelId,
        prompt,
        height: 1024,
        width: 1024,
        num_images: 1,
        guidance_scale: 7,
        ...(initImageId ? { init_image_id: initImageId, init_strength: 0.45 } : {}),
      };

  const j = await retrying(async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status >= 500) throw new LeoError(`leo start ${res.status}`, res.status, await res.text());
    if (!res.ok) throw new LeoError(`leo start ${res.status}`, res.status, await res.text());
    return (await res.json()) as Record<string, unknown>;
  }, 6);

  const generationId = extractGenerationId(j);
  if (!generationId) throw new LeoError("leo start: no id in response", 500, JSON.stringify(j));
  return { generationId, modelUsed: modelId };
}

function extractGenerationId(j: unknown): string | undefined {
  if (!j || typeof j !== "object") return undefined;
  const o = j as Record<string, any>;
  if (typeof o.generationId === "string") return o.generationId;
  if (o.sdGenerationJob?.generationId) return String(o.sdGenerationJob.generationId);
  if (o.generation?.id) return String(o.generation.id);
  if (o.id) return String(o.id);
  return undefined;
}

async function uploadInitImage(apiKey: string, bytes: ArrayBuffer, mime: string): Promise<string> {
  const presign = await fetch("https://cloud.leonardo.ai/api/rest/v1/init-image", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ extension: extFromMime(mime) }),
  });
  if (!presign.ok) throw new LeoError(`presign ${presign.status}`, presign.status, await presign.text());
  const pj = (await presign.json()) as any;
  const fields = JSON.parse(pj.uploadInitImage.fields) as Record<string, string>;
  const url = pj.uploadInitImage.url as string;
  const id = pj.uploadInitImage.id as string;
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  fd.append("file", new Blob([bytes], { type: mime }));
  const up = await fetch(url, { method: "POST", body: fd });
  if (!up.ok) throw new LeoError(`init upload ${up.status}`, up.status, await up.text());
  return id;
}

function extFromMime(mime: string): string {
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  return "jpg";
}

export async function pollGeneration(env: Env, id: string): Promise<{ status: "PENDING" | "COMPLETE" | "FAILED"; imageUrl?: string; reason?: string }> {
  const apiKey = env.LEONARDO_API_KEY;
  if (!apiKey) return { status: "FAILED", reason: "no api key" };
  try {
    const j = await retrying(async () => {
      const res = await fetch(`https://cloud.leonardo.ai/api/rest/v1/generations/${id}`, {
        headers: { authorization: `Bearer ${apiKey}` },
      });
      if (res.status >= 500) throw new LeoError(`leo poll ${res.status}`, res.status);
      if (!res.ok) throw new LeoError(`leo poll ${res.status}`, res.status, await res.text());
      return (await res.json()) as any;
    }, 5);

    const gen = j.generations_by_pk ?? j.generation ?? j;
    const status = (gen?.status ?? "").toUpperCase();
    if (status === "COMPLETE") {
      const url = gen.generated_images?.[0]?.url ?? gen.images?.[0]?.url;
      return { status: "COMPLETE", imageUrl: url };
    }
    if (status === "FAILED") return { status: "FAILED", reason: gen?.failure_reason ?? "failed" };
    return { status: "PENDING" };
  } catch (err) {
    // Treat 5xx polling errors as transient.
    if (err instanceof LeoError && err.status >= 500) return { status: "PENDING" };
    return { status: "FAILED", reason: (err as Error).message };
  }
}

async function retrying<T>(fn: () => Promise<T>, maxTries: number): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < maxTries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (err instanceof LeoError && err.status < 500) throw err;
      const delay = Math.min(8000, 250 * Math.pow(2, i));
      await new Promise((r) => setTimeout(r, delay + Math.random() * 250));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("retry exhausted");
}
