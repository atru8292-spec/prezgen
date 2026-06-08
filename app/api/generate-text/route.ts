import { NextRequest, NextResponse } from "next/server";
import {
  textSystemPrompt,
  textUserPrompt,
  artDirectorPrompt,
  type Slide,
} from "@/lib/design";

export const runtime = "nodejs";
export const maxDuration = 60;

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

async function chat(system: string, user: string, maxTokens = 1500) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY не задан на сервере (.env.local)");
  const model = process.env.OPENAI_MODEL || "gpt-4o";

  const r = await fetch(OPENAI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.8,
      max_tokens: maxTokens,
    }),
  });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  return d.choices?.[0]?.message?.content ?? "";
}

function parseJSON(raw: string) {
  const clean = raw.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;

    // 1) Сгенерировать тексты слайдов
    if (action === "texts") {
      const { topic, desc, count } = body as {
        topic: string;
        desc: string;
        count: number;
      };
      const raw = await chat(textSystemPrompt(), textUserPrompt(topic, desc, count));
      return NextResponse.json({ slides: parseJSON(raw) });
    }

    // 2) Арт-директор проектирует слайд → промт картинки
    if (action === "design") {
      const { slide, styleBrief, index, total } = body as {
        slide: Slide;
        styleBrief: string;
        index: number;
        total: number;
      };
      const { system, user } = artDirectorPrompt({ slide, styleBrief, index, total });
      const raw = await chat(system, user);
      return NextResponse.json(parseJSON(raw));
    }

    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || String(e) }, { status: 500 });
  }
}
