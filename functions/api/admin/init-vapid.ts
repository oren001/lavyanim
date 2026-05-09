import { type Env, jsonResponse } from "../../_shared";

// One-time provisioning: generate a P-256 keypair and store under vapid:keys.
// If already present, returns the existing public key without overwriting.
export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const existing = await ctx.env.MASTULON_KV.get("vapid:keys", "text");
  if (existing) {
    try {
      const j = JSON.parse(existing) as { publicRaw: string };
      return jsonResponse({ ok: true, alreadyInitialized: true, publicKey: j.publicRaw });
    } catch {
      /* fall through to regen */
    }
  }
  const kp = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const pubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const privPkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  const pubB64 = b64u(pubRaw);
  const privB64 = b64u(privPkcs8);
  await ctx.env.MASTULON_KV.put("vapid:keys", JSON.stringify({ publicRaw: pubB64, privatePkcs8: privB64 }));
  return jsonResponse({ ok: true, publicKey: pubB64 });
};

function b64u(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
