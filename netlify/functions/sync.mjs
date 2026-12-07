import { getStore } from "@netlify/blobs";

const CODE = /^[A-HJ-NP-Z2-9]{10}$/;
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export default async (req) => {
  const code = (new URL(req.url).searchParams.get("code") || "").toUpperCase();
  if (!CODE.test(code)) return json({ error: "bad code" }, 400);
  const store = getStore("sync");
  if (req.method === "GET") {
    const data = await store.get(code, { type: "json" });
    return json(data || {});
  }
  if (req.method === "PUT") {
    const text = await req.text();
    if (text.length > 400000) return json({ error: "too big" }, 413);
    try { JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
    await store.set(code, text);
    return json({ ok: true });
  }
  return json({ error: "method" }, 405);
};

export const config = { path: "/api/sync" };
