import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

// Stats are readable only with the owner's key (only its SHA-256 is stored here).
const KEY_HASH = "f2dc673f6c11efa28c7388960fab9ff15e179a773e70e8a70f6d6a800313785b";

// Anonymous visit counter: no names, no IPs. Per Israel day: v = visits (opened the site), u = new devices.
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const day = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

export default async (req) => {
  const store = getStore("visits");
  if (req.method === "POST") {
    let isNew = false;
    try { isNew = !!(await req.json()).n; } catch {}
    const k = "d/" + day();
    const cur = (await store.get(k, { type: "json" })) || { v: 0, u: 0 };
    cur.v++; if (isNew) cur.u++;
    await store.setJSON(k, cur);
    return json({ ok: true });
  }
  if (req.method === "GET") {
    const k = new URL(req.url).searchParams.get("k") || "";
    if (createHash("sha256").update(k).digest("hex") !== KEY_HASH) return json({ error: "forbidden" }, 403);
    const { blobs } = await store.list({ prefix: "d/" });
    const days = await Promise.all(blobs.map(async (b) => ({ d: b.key.slice(2), ...((await store.get(b.key, { type: "json" })) || { v: 0, u: 0 }) })));
    days.sort((a, b) => (a.d < b.d ? 1 : -1));
    const tot = days.reduce((s, x) => ({ v: s.v + x.v, u: s.u + x.u }), { v: 0, u: 0 });
    return json({ today: day(), total: tot, days });
  }
  return json({ error: "method" }, 405);
};

export const config = { path: "/api/hit" };
