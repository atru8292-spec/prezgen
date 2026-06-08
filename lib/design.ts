// ════════════════════════════════════════════════════════════════════
//  lib/design.ts — дизайнерский мозг приложения.
//  Здесь живут арт-направления, анти-слоп правила и сборка промтов.
//  Редактируй ART_DIRECTIONS чтобы добавлять свои стили.
// ════════════════════════════════════════════════════════════════════

export type ArtDirection = {
  id: string;
  label: string;
  swatch: string[];
  brief: string;
};

export const ART_DIRECTIONS: ArtDirection[] = [
  {
    id: "editorial",
    label: "Editorial / Magazine",
    swatch: ["#f5f1e8", "#1a1a1a", "#c0392b"],
    brief: `Editorial magazine aesthetic. Tinted cream / off-white background (never pure #fff). Serif display headings (Fraunces / Playfair / Boska) with one accent word in italic or colour. 12-column grid, generous negative space, deliberate asymmetry. Thin gold or coloured hairline under the heading. Print-style registration marks (+, ·). Photography: documentary, raw, unstaged.`,
  },
  {
    id: "brutal_dark",
    label: "Brutal / Dark",
    swatch: ["#0c0c0c", "#e8ff47", "#ffffff"],
    brief: `Brutalist dark aesthetic. Tinted near-black background (#0c0c0c, never #000). Massive condensed uppercase sans (Cabinet Grotesk / Unbounded), key words on a solid acid block (lime #e8ff47). High contrast, asymmetry, typography as an art object that bleeds off the frame edge. One strong accent only — no neon rainbow. Photography: gritty photojournalism with real skin imperfections, James Nachtwey style.`,
  },
  {
    id: "luxury_warm",
    label: "Luxury / Warm",
    swatch: ["#faf7f0", "#2d3a2e", "#b8941f"],
    brief: `Luxury warm minimal. Milky / sand background, bottle-green or dark text, gold accent used sparingly. Serif headings with tight tracking (-0.03em), lots of air, no card-in-card. Quiet, expensive atmosphere. Photography: high-end lifestyle, natural light, no harsh flash.`,
  },
  {
    id: "cinematic",
    label: "Cinematic / Film",
    swatch: ["#0a0a0a", "#39ff88", "#ff3df0"],
    brief: `Cinematic film-still aesthetic. Dark background, a real film still as background or a large block. Bold white uppercase title over a dark gradient. Atmospheric: fog, neon, volumetric light, anamorphic flares, 35mm grain, Roger Deakins / Blade Runner 2049 grade. Photography must be a real film still, never CGI.`,
  },
];

export const ANTI_SLOP = `STRICT DESIGN RULES (avoid AI-slop fingerprints):
- NO three equal columns with icon-on-top + title + 2 lines of text.
- NO card-inside-card stacking. NO coloured left-border on cards.
- NO purple-to-blue gradient. NO gradient text. NO neon rainbow.
- NO Inter / Roboto / Arial / Poppins fonts. Use a characterful display + a clean body font.
- NO pure #000 or #fff — use tinted neutrals.
- NO emoji-as-icons, NO floating decorative blobs, NO generic drop-shadow.
- NO centering everything — only the hero heading is centered, the rest left-aligned.
- NO uniform spacing — build rhythm with tight groups + generous separations.
- NO pixel labels, "px" annotations, ruler lines, Figma/Sketch overlays, measurement guides.
- Vary composition between slides — asymmetry, one full-bleed element, one tiny detail.`;

export const PHOTO_REALISM = `If a human or scene photo is needed it must look like a REAL DSLR / film photograph — NOT AI / NOT 3D / NOT CGI / NOT game render: asymmetric faces, visible skin pores, real imperfections, sensor noise or film grain, imperfect candid composition. NO plastic skin, NO Hollywood teeth, NO uncanny valley, NO Midjourney default look.`;

export type Slide = {
  label: string;
  title: string;
  body: string;
  quote: string;
  note: string;
};

// ── Системный промт для генерации текстов слайдов (OpenAI) ──
export function textSystemPrompt(): string {
  return `Ты — опытный копирайтер презентаций. Пишешь живой, конкретный русский текст без AI-воды:
никаких «добро пожаловать», «в современном мире», «откройте для себя». Конкретика, цифры, факты.
Заголовки короткие (2-5 слов). Тезисы по делу. Возвращай строго JSON.`;
}

export function textUserPrompt(topic: string, desc: string, count: number): string {
  return `Тема презентации: "${topic}".${desc ? `\nЧто должно быть включено: ${desc}.` : ""}
Сделай ровно ${count} слайдов. Первый слайд — обложка (короче и сильнее).
Верни ТОЛЬКО JSON-массив без markdown:
[{"label":"короткая рубрика uppercase","title":"заголовок 2-5 слов","body":"тезисы, 2-4 строки, конкретика","quote":"уместная цитата или пустая строка"}]`;
}

// ── Системный промт для арт-директора (OpenAI пишет промт картинки) ──
export function artDirectorPrompt(opts: {
  slide: Slide;
  styleBrief: string;
  index: number;
  total: number;
}): { system: string; user: string } {
  const { slide, styleBrief, index, total } = opts;
  const num = `${String(index + 1).padStart(2, "0")} / ${total}`;
  const system = `Ты — senior арт-директор и промт-инженер для Nano Banana (Gemini 2.5 Flash Image).
Эта модель отлично рендерит текст и читает естественный язык, поэтому промт — это подробный бриф дизайнеру, а не свалка тегов.
Ты проектируешь ЦЕЛЫЙ слайд 16:9 как единое изображение и сам решаешь композицию.`;
  const user = `СТИЛЬ-БРИФ:
${styleBrief}

${ANTI_SLOP}

${PHOTO_REALISM}

ДАННЫЕ СЛАЙДА ${index + 1} из ${total}:
- Рубрика: "${slide.label}"
- Заголовок: "${slide.title}"
- Текст: "${slide.body}"
- Цитата: "${slide.quote}"
${slide.note ? `- Заметка дизайнеру: "${slide.note}"` : ""}

ЗАДАЧА:
1. Сам реши композицию (фото слева/справа/фон/нет фото, где заголовок, какая сетка). НЕ повторяй один шаблон — слайд ${index + 1} должен композиционно отличаться от соседних.
2. Если это первый слайд — сделай его обложкой: крупнее, тише, меньше текста.
3. Текст на слайде — РОВНО как в данных, по-русски, без изменений и без выдумок.
4. Внизу-справа маленький номер "${num}".

Верни ТОЛЬКО JSON без markdown:
{"composition":"1 фраза чем слайд отличается композиционно","prompt":"полный финальный промт на английском для Nano Banana — точное описание layout, типографики, цветов, фото и дословный русский текст в кавычках"}`;
  return { system, user };
}
