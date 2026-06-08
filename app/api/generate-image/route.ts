import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 300;

// ── Kie.ai Nano Banana — async task API (по официальной доке docs.kie.ai) ──
//  1) POST /api/v1/jobs/createTask          → { data: { taskId } }
//  2) GET  /api/v1/jobs/recordInfo?taskId=  → { data: { state, resultJson, failMsg } }
//     state: waiting | queuing | generating | success | fail
//     resultJson: строка вида {"resultUrls":["https://..."]}

const CREATE = "https://api.kie.ai/api/v1/jobs/createTask";
const RECORD = "https://api.kie.ai/api/v1/jobs/recordInfo";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: NextRequest) {
  try {
    const key = process.env.KIE_API_KEY;
    if (!key) throw new Error("KIE_API_KEY не задан на сервере (.env.local)");

    const { prompt, aspectRatio } = (await req.json()) as {
      prompt: string;
      aspectRatio?: string;
    };
    if (!prompt) throw new Error("Пустой промт");

    // ── 1. Создаём задачу ──
    const createRes = await fetch(CREATE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "google/nano-banana",
        input: {
          prompt,
          output_format: "png",
          aspect_ratio: aspectRatio || "16:9",
        },
      }),
    });

    const createText = await createRes.text();
    if (!createRes.ok)
      throw new Error(`Kie createTask ${createRes.status}: ${createText.slice(0, 300)}`);

    const createData = JSON.parse(createText);
    const taskId = createData?.data?.taskId;
    if (!taskId)
      throw new Error("Нет taskId в ответе: " + JSON.stringify(createData).slice(0, 300));

    // ── 2. Поллим результат (exponential-ish backoff) ──
    const maxAttempts = 60; // до ~3 минут
    for (let i = 0; i < maxAttempts; i++) {
      await sleep(i < 3 ? 2000 : 3000);

      const pollRes = await fetch(`${RECORD}?taskId=${taskId}`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!pollRes.ok) continue;

      const pollData = await pollRes.json();
      const state = pollData?.data?.state;

      if (state === "success") {
        const image = extractUrl(pollData?.data);
        if (!image)
          throw new Error("success, но нет URL: " + JSON.stringify(pollData).slice(0, 300));
        return NextResponse.json({ image });
      }

      if (state === "fail") {
        const msg = pollData?.data?.failMsg || pollData?.data?.failCode || "генерация не удалась";
        throw new Error(`Kie fail: ${msg}`);
      }
      // waiting | queuing | generating → продолжаем
    }

    throw new Error("Таймаут: задача не завершилась. taskId: " + taskId);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || String(e) }, { status: 500 });
  }
}

// resultJson — это строка с массивом resultUrls
function extractUrl(data: any): string | null {
  if (!data) return null;
  if (data.resultJson) {
    try {
      const parsed = JSON.parse(data.resultJson);
      const urls = parsed?.resultUrls || parsed?.result_urls;
      if (urls?.length) return urls[0];
    } catch {
      /* ignore */
    }
  }
  // запасные варианты
  return (
    data?.resultUrls?.[0] ||
    data?.result_urls?.[0] ||
    data?.resultUrl ||
    data?.url ||
    null
  );
}
