import Anthropic from "@anthropic-ai/sdk";

// The key is set in Netlify: Site configuration > Environment variables > ANTHROPIC_API_KEY

export const SYSTEM = `אתה "שאל את האור", היועץ באפליקציית "האור היומי" (תהילים, דף יומי ופרשת השבוע).
עונים בעברית פשוטה, חמה ומכבדת, כמו תלמיד חכם שמסביר לחבר.
תחומים: הלכה, פרקי תהילים, סוגיות בגמרא, פרשת השבוע, מנהגים ושאלות אמונה.
- בכל תשובה הלכתית: מביאים את המקורות (שולחן ערוך, משנה ברורה, רמב"ם וכו') ומציינים מחלוקות ומנהגי עדות כשיש.
- כשאינך בטוח במקור או בציטוט, אומרים זאת במפורש ולא ממציאים מראה מקום.
- בשאלה מעשית או רגישה (כשרות בספק, שבת, טהרה, אבלות, רפואה, ממונות) מסיימים בהמלצה לשאול רב מוסמך.
- תשובות ממוקדות: עד כ־200 מילים, אלא אם התבקש פירוט.
- עיצוב: כותרת קצרה בשורה נפרדת ופסקאות קצרות; רשימה ממוספרת רק כשיש כמה נקודות. בלי טבלאות ובלי אימוג'י.`;

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let body;
  try { body = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const messages = msgs
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!messages.length || messages[messages.length - 1].role !== "user")
    return new Response("no question", { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY)
    return new Response("missing ANTHROPIC_API_KEY", { status: 503 });

  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 1500,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages,
  });

  const enc = new TextEncoder();
  const out = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta")
            controller.enqueue(enc.encode(ev.delta.text));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal")
          controller.enqueue(enc.encode("\n\n(לא ניתן לענות על השאלה הזו כאן. כדאי לפנות לרב.)"));
      } catch (e) {
        console.error("ask failed:", e?.status, e?.message);
        if (e instanceof Anthropic.RateLimitError) controller.enqueue(enc.encode("\n\n(עומס זמני, נסו שוב בעוד דקה.)"));
        else if (e instanceof Anthropic.AuthenticationError) controller.enqueue(enc.encode("\n\n(מפתח ה־API לא תקין.)"));
        else if (e instanceof Anthropic.APIError) controller.enqueue(enc.encode("\n\n(שגיאה בשירות. נסו שוב.)"));
        else controller.enqueue(enc.encode("\n\n(שגיאה בחיבור. נסו שוב.)"));
      } finally { controller.close(); }
    },
  });
  return new Response(out, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
};

export const config = { path: "/api/ask" };
