import { getStore } from "@netlify/blobs";

// Group Tehillim split: one blob per group {t, created, c:{ "1": {n, r, at}, ... }}.
// Writes use the blob's ETag (onlyIfMatch / onlyIfNew) so two people can't take the same chapter.
const ID = /^[a-z0-9]{6,12}$/;
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clean = (s, max) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, "0");

export default async (req) => {
  const store = getStore({ name: "groups", consistency: "strong" });
  const url = new URL(req.url);

  if (req.method === "GET") {
    const id = url.searchParams.get("id") || "";
    if (!ID.test(id)) return json({ error: "bad id" }, 400);
    const g = await store.get(id, { type: "json" });
    return g ? json(g) : json({ error: "not found" }, 404);
  }

  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  if (body.op === "create") {
    const t = clean(body.t, 120);
    if (!t) return json({ error: "no title" }, 400);
    for (let i = 0; i < 5; i++) {
      const id = newId();
      const r = await store.setJSON(id, { t, created: Date.now(), c: {} }, { onlyIfNew: true });
      if (r.modified) return json({ id });
    }
    return json({ error: "busy" }, 503);
  }

  if (body.op === "claim" || body.op === "read" || body.op === "release") {
    const id = String(body.id || "");
    const n = +body.n;
    const name = clean(body.name, 40);
    if (!ID.test(id) || !(n >= 1 && n <= 150) || !name) return json({ error: "bad request" }, 400);
    for (let i = 0; i < 8; i++) {
      const cur = await store.getWithMetadata(id, { type: "json" });
      if (!cur || !cur.data) return json({ error: "not found" }, 404);
      const g = cur.data;
      g.c = g.c || {};
      const c = g.c[n];
      if (body.op === "claim") {
        if (c && c.n !== name) return json({ error: "taken", g }, 409);
        if (c) return json(g);
        g.c[n] = { n: name, r: false, at: Date.now() };
      } else if (body.op === "read") {
        if (c && c.n !== name) return json({ error: "taken", g }, 409);
        g.c[n] = { n: name, r: true, at: Date.now() };
      } else {
        if (!c || c.n !== name) return json(g);
        delete g.c[n];
      }
      const r = await store.setJSON(id, g, { onlyIfMatch: cur.etag });
      if (r.modified) return json(g);
    }
    return json({ error: "busy" }, 503);
  }

  return json({ error: "op" }, 400);
};

export const config = { path: "/api/group" };
