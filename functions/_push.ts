import type { Env } from "./_shared";

interface SubscriptionJSON {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

interface MentionPayload {
  userIds: string[];
  fromName: string;
  text: string;
  msgId: string;
}

export async function sendMentionPushes(env: Env, p: MentionPayload): Promise<void> {
  const keys = await loadVapid(env);
  if (!keys) return;
  await Promise.all(
    p.userIds.map(async (uid) => {
      const sub = await env.MASTULON_KV.get(`push:sub:${uid}`, "json").catch(() => null) as SubscriptionJSON | null;
      if (!sub) return;
      const payload = JSON.stringify({
        title: `${p.fromName} ציין/ה אותך`,
        body: p.text.slice(0, 140),
        url: `/?m=${p.msgId}`,
        tag: `mention-${p.msgId}`,
      });
      try {
        await sendOne(sub, payload, keys);
      } catch (err) {
        const msg = (err as Error).message;
        if (/410|404/.test(msg)) {
          await env.MASTULON_KV.delete(`push:sub:${uid}`).catch(() => {});
        }
      }
    }),
  );
}

interface VapidKeys {
  publicRaw: string; // base64url
  privatePkcs8: string; // base64url
}

async function loadVapid(env: Env): Promise<VapidKeys | null> {
  try {
    const raw = await env.MASTULON_KV.get("vapid:keys", "text");
    if (!raw) return null;
    return JSON.parse(raw) as VapidKeys;
  } catch {
    return null;
  }
}

async function sendOne(sub: SubscriptionJSON, payload: string, keys: VapidKeys): Promise<void> {
  const url = new URL(sub.endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const vapidJwt = await mintVapidJwt(keys.privatePkcs8, audience);
  const encrypted = await encryptAesGcm(payload, sub.keys.p256dh, sub.keys.auth);

  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "content-encoding": "aes128gcm",
      ttl: "86400",
      authorization: `vapid t=${vapidJwt},k=${keys.publicRaw}`,
    },
    body: encrypted,
  });
  if (!res.ok) throw new Error(`push ${res.status}`);
}

// ----- Crypto helpers -----

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64uToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const base = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(base);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64u(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function mintVapidJwt(privatePkcs8B64u: string, audience: string): Promise<string> {
  const header = { typ: "JWT", alg: "ES256" };
  const payload = {
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: "mailto:notify@halviinim.local",
  };
  const headerB64 = bytesToB64u(enc.encode(JSON.stringify(header)));
  const payloadB64 = bytesToB64u(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    b64uToBytes(privatePkcs8B64u),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(signingInput)),
  );
  return `${signingInput}.${bytesToB64u(sig)}`;
}

async function encryptAesGcm(payload: string, p256dhB64u: string, authB64u: string): Promise<Uint8Array> {
  const ua = b64uToBytes(p256dhB64u);
  const authSecret = b64uToBytes(authB64u);

  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const asPublicKey = await crypto.subtle.importKey(
    "raw",
    ua,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: asPublicKey }, ephemeral.privateKey, 256),
  );
  const ephemeralPubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291 PRK_key = HKDF(authSecret, sharedSecret, info("WebPush: info\0" || ua || senderPub), 32)
  const keyInfo = concat(enc.encode("WebPush: info\0"), ua, ephemeralPubRaw);
  const prkKey = await hkdf(authSecret, sharedSecret, keyInfo, 32);

  // RFC 8188 IKM = PRK_key (already 32). Then aes128gcm header has salt+rs+idlen+id, with id = senderPub.
  const cek = await hkdf(salt, prkKey, concat(enc.encode("Content-Encoding: aes128gcm\0")), 16);
  const nonce = await hkdf(salt, prkKey, concat(enc.encode("Content-Encoding: nonce\0")), 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const padded = concat(enc.encode(payload), new Uint8Array([0x02])); // last record
  const cipherText = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded),
  );

  // aes128gcm record header: salt (16) | rs (4) | idlen (1) | keyid
  const rs = 4096;
  const header = new Uint8Array(16 + 4 + 1 + ephemeralPubRaw.length);
  header.set(salt, 0);
  const dv = new DataView(header.buffer);
  dv.setUint32(16, rs);
  header[20] = ephemeralPubRaw.length;
  header.set(ephemeralPubRaw, 21);

  return concat(header, cipherText);
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    baseKey,
    length * 8,
  );
  return new Uint8Array(bits);
}

function concat(...arrs: Uint8Array[]): Uint8Array {
  const total = arrs.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrs) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}
