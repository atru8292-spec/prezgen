import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

// ── Сканирование референсов: OpenAI vision извлекает визуальный язык ──
export async function POST(req: NextRequest) {
  try {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OPENAI_API_KEY не задан на сервере (.env.local)");
    const model = process.env.OPENAI_MODEL || "gpt-4o";

    const { images } = (await req.json()) as { images: string[] }; // data URLs
    if (!images?.length) throw new Error("Нет референсов");

    const content: any[] = [
      {
        type: "text",
        text: `Ты арт-директор. Проанализируй эти референсы и опиши их визуальный язык кратко, как бриф для дизайнера: точная палитра (hex), типографика (serif/sans, condensed/display, настроение), композиция и сетка, фотостиль, общее настроение, фирменные детали. 4-6 строк, на английском — это пойдёт в промт генерации.`,
      },
      ...images.map((url) => ({ type: "image_url", image_url: { url } })),
    ];

    const r = await fetch(OPENAI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content }],
        max_tokens: 500,
      }),
    });
    if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const d = await r.json();
    return NextResponse.json({ style: d.choices?.[0]?.message?.content?.trim() ?? "" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || String(e) }, { status: 500 });
  }
}
