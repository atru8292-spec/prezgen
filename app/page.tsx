"use client";

import { useState, useRef, useEffect } from "react";
import { ART_DIRECTIONS, type ArtDirection } from "@/lib/design";

// ════════════════════════════════════════════════════════════════════════
//  PrezGen — wizard в стиле Gamma:
//  start → brief → outline (правка структуры) → style → generating → result
// ════════════════════════════════════════════════════════════════════════

type Slide = {
  label: string;
  title: string;
  body: string;
  quote: string;
  note: string;
  composition?: string;
  prompt?: string;
  image?: string;
};
type Step = "start" | "brief" | "outline" | "style" | "generating" | "result";

const newSlide = (): Slide => ({ label: "", title: "", body: "", quote: "", note: "" });

function fileToDataURL(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
async function api(path: string, body: any) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Ошибка запроса");
  return d;
}

export default function Home() {
  const [step, setStep] = useState<Step>("start");
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [topic, setTopic] = useState("");
  const [desc, setDesc] = useState("");
  const [count, setCount] = useState(6);

  const [slides, setSlides] = useState<Slide[]>([]);
  const [direction, setDirection] = useState<ArtDirection>(ART_DIRECTIONS[0]);
  const [refs, setRefs] = useState<{ url: string }[]>([]);
  const [scanned, setScanned] = useState("");

  const [busy, setBusy] = useState(false);
  const [genProgress, setGenProgress] = useState({ done: 0, total: 0, label: "" });
  const [error, setError] = useState("");
  const [viewIdx, setViewIdx] = useState(0);

  const fileRef = useRef<HTMLInputElement>(null);

  const styleBrief = scanned
    ? `EXTRACTED STYLE FROM USER REFERENCES (follow closely):\n${scanned}`
    : direction.brief;

  // ── outline helpers ──
  const updateSlide = (i: number, patch: Partial<Slide>) =>
    setSlides((p) => p.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, dir: -1 | 1) =>
    setSlides((p) => {
      const n = [...p];
      const j = i + dir;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const addCard = (at: number) =>
    setSlides((p) => {
      const n = [...p];
      n.splice(at, 0, newSlide());
      return n;
    });
  const delCard = (i: number) =>
    setSlides((p) => (p.length > 1 ? p.filter((_, j) => j !== i) : p));

  // ── step 1→2: build outline ──
  const goToOutline = async () => {
    setError("");
    if (mode === "manual") {
      setSlides(Array.from({ length: count }, newSlide));
      setStep("outline");
      return;
    }
    if (!topic.trim()) { setError("Напиши тему презентации"); return; }
    setBusy(true);
    try {
      const d = await api("/api/generate-text", { action: "texts", topic, desc, count });
      setSlides(
        d.slides.map((p: any) => ({
          ...newSlide(),
          label: p.label || "",
          title: p.title || "",
          body: p.body || "",
          quote: p.quote || "",
        }))
      );
      setStep("outline");
    } catch (e: any) {
      setError(e.message);
    }
    setBusy(false);
  };

  // ── references ──
  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    const loaded = await Promise.all(files.map(async (f) => ({ url: await fileToDataURL(f) })));
    setRefs((prev) => [...prev, ...loaded].slice(0, 4));
  };
  const scanRefs = async () => {
    if (!refs.length) return;
    setBusy(true); setError("");
    try {
      const d = await api("/api/scan-refs", { images: refs.map((r) => r.url) });
      setScanned(d.style);
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  // ── full generation ──
  const generate = async () => {
    setStep("generating");
    setError("");
    setGenProgress({ done: 0, total: slides.length, label: "Проектирую слайды…" });
    try {
      const built: Slide[] = [...slides];
      for (let i = 0; i < built.length; i++) {
        setGenProgress({ done: i, total: built.length, label: `Слайд ${i + 1}: дизайн…` });
        const d = await api("/api/generate-text", {
          action: "design",
          slide: built[i],
          styleBrief,
          index: i,
          total: built.length,
        });
        built[i] = { ...built[i], composition: d.composition, prompt: d.prompt };
        setSlides([...built]);

        setGenProgress({ done: i, total: built.length, label: `Слайд ${i + 1}: генерация картинки…` });
        const img = await api("/api/generate-image", { prompt: d.prompt, aspectRatio: "16:9" });
        built[i] = { ...built[i], image: img.image };
        setSlides([...built]);
        setGenProgress({ done: i + 1, total: built.length, label: "" });
      }
      setViewIdx(0);
      setStep("result");
    } catch (e: any) {
      setError(e.message);
      setStep("style");
    }
  };

  // ── regenerate one slide ──
  const regenOne = async (i: number) => {
    setBusy(true); setError("");
    try {
      const d = await api("/api/generate-text", {
        action: "design", slide: slides[i], styleBrief, index: i, total: slides.length,
      });
      updateSlide(i, { composition: d.composition, prompt: d.prompt });
      const img = await api("/api/generate-image", { prompt: d.prompt, aspectRatio: "16:9" });
      updateSlide(i, { image: img.image });
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  const exportPDF = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0;box-sizing:border-box}
    .s{width:297mm;height:167mm;page-break-after:always;position:relative;background:#0c0c0c;overflow:hidden;display:flex;align-items:center;justify-content:center}
    .s img{width:100%;height:100%;object-fit:cover}
    @media print{@page{size:A4 landscape;margin:0}}
    </style></head><body>${slides
      .map((s) => `<div class="s">${s.image ? `<img src="${s.image}"/>` : ""}</div>`)
      .join("")}</body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 800);
  };

  const reset = () => {
    setStep("start"); setTopic(""); setDesc(""); setSlides([]); setScanned(""); setRefs([]); setError("");
  };

  return (
    <main style={{ minHeight: "100vh" }}>
      <TopBar step={step} onReset={reset} />

      <div style={{ maxWidth: step === "result" ? 1100 : 720, margin: "0 auto", padding: "0 20px 80px" }}>
        {error && step !== "generating" && (
          <div className="fade-in" style={errStyle}>{error}</div>
        )}

        {/* ─── START ─── */}
        {step === "start" && (
          <Section>
            <h1 style={h1}>
              Создай презентацию <em style={{ fontStyle: "italic", color: "var(--accent)" }}>за минуту</em>
            </h1>
            <p style={sub}>Опиши тему — AI напишет текст, спроектирует дизайн и сгенерирует слайды</p>
            <div style={{ display: "grid", gap: 14, marginTop: 36 }}>
              <ModeCard
                active={mode === "auto"}
                onClick={() => setMode("auto")}
                icon="✨"
                title="Сгенерировать по теме"
                desc="AI сам напишет текст каждого слайда"
              />
              <ModeCard
                active={mode === "manual"}
                onClick={() => setMode("manual")}
                icon="✍️"
                title="Свой текст"
                desc="Напишешь текст слайдов сама"
              />
            </div>
            <button style={{ ...primaryBtn, marginTop: 28, width: "100%" }} onClick={() => setStep("brief")}>
              Дальше →
            </button>
          </Section>
        )}

        {/* ─── BRIEF ─── */}
        {step === "brief" && (
          <Section>
            <StepLabel>Шаг 1 · О чём презентация</StepLabel>
            {mode === "auto" ? (
              <>
                <h2 style={h2}>Тема и детали</h2>
                <label style={lbl}>Тема</label>
                <textarea
                  autoFocus value={topic} onChange={(e) => setTopic(e.target.value)}
                  placeholder="Например: «Эволюция графики в видеоиграх — от пикселей до фотореализма»"
                  rows={3} style={{ ...inp, resize: "none", fontSize: 16 }}
                />
                <label style={{ ...lbl, marginTop: 18 }}>Что важно включить (необязательно)</label>
                <input value={desc} onChange={(e) => setDesc(e.target.value)}
                  placeholder="Для кого, ключевой посыл, какие разделы…" style={inp} />
              </>
            ) : (
              <>
                <h2 style={h2}>Сколько слайдов?</h2>
                <p style={{ ...sub, marginBottom: 20 }}>Создадим пустые карточки — текст напишешь на следующем шаге</p>
              </>
            )}

            <label style={{ ...lbl, marginTop: 24 }}>Количество слайдов</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[4, 6, 8, 10, 12].map((n) => (
                <button key={n} onClick={() => setCount(n)}
                  style={chip(count === n)}>{n}</button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 12, marginTop: 32 }}>
              <button style={ghostBtn} onClick={() => setStep("start")}>← Назад</button>
              <button style={{ ...primaryBtn, flex: 1 }} onClick={goToOutline} disabled={busy}>
                {busy ? <><Spin /> Пишу структуру…</> : "Создать структуру →"}
              </button>
            </div>
          </Section>
        )}

        {/* ─── OUTLINE ─── */}
        {step === "outline" && (
          <Section wide>
            <StepLabel>Шаг 2 · Структура — самый важный шаг</StepLabel>
            <h2 style={h2}>Проверь и поправь план</h2>
            <p style={{ ...sub, marginBottom: 24 }}>
              Здесь править быстро. Меняй заголовки, тезисы, порядок — потом по этому плану соберётся дизайн.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {slides.map((s, i) => (
                <div key={i} style={outlineCard}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <span style={cardNum}>{i + 1}</span>
                    <input
                      value={s.title} onChange={(e) => updateSlide(i, { title: e.target.value })}
                      placeholder="Заголовок слайда"
                      style={{ ...inp, fontWeight: 700, fontSize: 16, border: "none", background: "transparent", padding: "4px 0" }}
                    />
                    <div style={{ display: "flex", gap: 4, marginLeft: "auto" }}>
                      <IconBtn onClick={() => move(i, -1)} disabled={i === 0}>↑</IconBtn>
                      <IconBtn onClick={() => move(i, 1)} disabled={i === slides.length - 1}>↓</IconBtn>
                      <IconBtn onClick={() => delCard(i)} disabled={slides.length === 1} danger>×</IconBtn>
                    </div>
                  </div>
                  <input value={s.label} onChange={(e) => updateSlide(i, { label: e.target.value })}
                    placeholder="Рубрика (напр. ТЕХНОЛОГИИ)"
                    style={{ ...inp, fontSize: 12, marginBottom: 8, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 1 }} />
                  <textarea value={s.body} onChange={(e) => updateSlide(i, { body: e.target.value })}
                    placeholder="Тезисы слайда…" rows={2} style={{ ...inp, resize: "vertical", fontSize: 14 }} />
                </div>
              ))}
            </div>

            <button onClick={() => addCard(slides.length)} style={addBtn}>+ Добавить слайд</button>

            <div style={{ display: "flex", gap: 12, marginTop: 28 }}>
              <button style={ghostBtn} onClick={() => setStep("brief")}>← Назад</button>
              <button style={{ ...primaryBtn, flex: 1 }} onClick={() => setStep("style")}>
                Выбрать стиль →
              </button>
            </div>
          </Section>
        )}

        {/* ─── STYLE ─── */}
        {step === "style" && (
          <Section>
            <StepLabel>Шаг 3 · Дизайн</StepLabel>
            <h2 style={h2}>Выбери стиль</h2>
            <p style={{ ...sub, marginBottom: 24 }}>Или загрузи свои референсы — AI считает их визуальный язык</p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
              {ART_DIRECTIONS.map((d) => (
                <button key={d.id} onClick={() => { setDirection(d); setScanned(""); }}
                  style={{
                    ...styleCard,
                    borderColor: direction.id === d.id && !scanned ? "var(--accent)" : "var(--border)",
                    transform: direction.id === d.id && !scanned ? "translateY(-2px)" : "none",
                  }}>
                  <div style={{ display: "flex", gap: 5, marginBottom: 10 }}>
                    {d.swatch.map((c, k) => (
                      <span key={k} style={{ width: 22, height: 22, borderRadius: "50%", background: c, border: "1px solid var(--border)" }} />
                    ))}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{d.label}</div>
                </button>
              ))}
            </div>

            <div style={{ ...refBox, borderColor: scanned ? "var(--accent)" : "var(--border)" }}>
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>📎 Свои референсы</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {refs.map((r, i) => (
                  <span key={i} style={{ position: "relative" }}>
                    <img src={r.url} alt="" style={{ width: 64, height: 44, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border)" }} />
                    <button onClick={() => setRefs((p) => p.filter((_, j) => j !== i))} style={refDel}>×</button>
                  </span>
                ))}
                {refs.length < 4 && <button onClick={() => fileRef.current?.click()} style={smallBtn}>+ Файл</button>}
                <input ref={fileRef} type="file" accept="image/*" multiple onChange={onUpload} style={{ display: "none" }} />
                {refs.length > 0 && (
                  <button onClick={scanRefs} disabled={busy} style={{ ...smallBtn, marginLeft: "auto", color: "var(--green)", background: "var(--green-dim)" }}>
                    {busy ? <Spin /> : "🔍 Считать стиль"}
                  </button>
                )}
              </div>
              {scanned && <div style={scannedBox}>{scanned}</div>}
            </div>

            <div style={{ display: "flex", gap: 12, marginTop: 28 }}>
              <button style={ghostBtn} onClick={() => setStep("outline")}>← Назад</button>
              <button style={{ ...primaryBtn, flex: 1 }} onClick={generate}>⚡ Собрать презентацию</button>
            </div>
          </Section>
        )}

        {/* ─── GENERATING ─── */}
        {step === "generating" && (
          <Section>
            <div style={{ textAlign: "center", padding: "60px 0" }}>
              <div style={{ marginBottom: 28 }}><Spin big /></div>
              <h2 style={{ ...h2, textAlign: "center" }}>Собираю презентацию</h2>
              <p style={{ ...sub, textAlign: "center" }}>{genProgress.label || "Почти готово…"}</p>
              <div style={progressTrack}>
                <div style={{ ...progressFill, width: `${(genProgress.done / Math.max(genProgress.total, 1)) * 100}%` }} />
              </div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                {genProgress.done} из {genProgress.total} слайдов
              </div>
              {/* mini thumbnails as they appear */}
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 28 }}>
                {slides.map((s, i) => (
                  <div key={i} style={miniThumb}>
                    {s.image ? <img src={s.image} alt="" style={cover} /> : <span style={{ fontSize: 10, color: "var(--text-dim)" }}>{i + 1}</span>}
                  </div>
                ))}
              </div>
            </div>
          </Section>
        )}

        {/* ─── RESULT ─── */}
        {step === "result" && (
          <Section wide>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
              <div>
                <StepLabel>Готово</StepLabel>
                <h2 style={{ ...h2, marginBottom: 0 }}>{slides.length} слайдов</h2>
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button style={ghostBtn} onClick={reset}>Новая</button>
                <button style={primaryBtn} onClick={exportPDF}>📄 Скачать PDF</button>
              </div>
            </div>

            {/* big preview */}
            <div style={{ background: "#000", borderRadius: 14, overflow: "hidden", aspectRatio: "16/9", position: "relative", border: "1px solid var(--border)" }}>
              {slides[viewIdx]?.image
                ? <img src={slides[viewIdx].image} alt="" style={cover} />
                : <div style={centerEmpty}>нет картинки</div>}
              {busy && <div style={overlayBusy}><Spin /> Перегенерирую…</div>}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 12, alignItems: "center" }}>
              <button style={smallBtn} onClick={() => regenOne(viewIdx)} disabled={busy}>↻ Перегенерировать слайд</button>
              {slides[viewIdx]?.composition && (
                <span style={{ fontSize: 12, color: "var(--text-dim)", fontStyle: "italic" }}>{slides[viewIdx].composition}</span>
              )}
            </div>

            {/* filmstrip */}
            <div style={{ display: "flex", gap: 8, overflowX: "auto", marginTop: 20, paddingBottom: 8 }}>
              {slides.map((s, i) => (
                <button key={i} onClick={() => setViewIdx(i)}
                  style={{ ...filmThumb, borderColor: viewIdx === i ? "var(--accent)" : "var(--border)" }}>
                  {s.image ? <img src={s.image} alt="" style={cover} /> : <span style={{ fontSize: 11, color: "var(--text-dim)" }}>{i + 1}</span>}
                </button>
              ))}
            </div>
          </Section>
        )}
      </div>
    </main>
  );
}

// ─────────── components ───────────
function TopBar({ step, onReset }: { step: Step; onReset: () => void }) {
  return (
    <div style={topBar}>
      <button onClick={onReset} style={{ background: "none", border: "none", fontSize: 18, fontWeight: 800, color: "var(--text)", display: "flex", alignItems: "center", gap: 7 }}>
        <span style={{ color: "var(--accent)" }}>⬡</span> PrezGen
      </button>
      {step !== "start" && step !== "result" && (
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {(["brief", "outline", "style"] as Step[]).map((s, i) => {
            const order = ["brief", "outline", "style"];
            const cur = order.indexOf(step);
            const active = i <= cur;
            return <span key={s} style={{ width: active ? 24 : 8, height: 4, borderRadius: 2, background: active ? "var(--accent)" : "var(--border)", transition: "all .3s" }} />;
          })}
        </div>
      )}
    </div>
  );
}
function Section({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className="fade-in" style={{ paddingTop: wide ? 32 : 56 }}>{children}</div>;
}
function StepLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 }}>{children}</div>;
}
function ModeCard({ active, onClick, icon, title, desc }: any) {
  return (
    <button onClick={onClick} style={{ ...modeCard, borderColor: active ? "var(--accent)" : "var(--border)", background: active ? "var(--surface-2)" : "var(--surface)" }}>
      <span style={{ fontSize: 24 }}>{icon}</span>
      <div style={{ textAlign: "left" }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{title}</div>
        <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>{desc}</div>
      </div>
      <span style={{ marginLeft: "auto", width: 18, height: 18, borderRadius: "50%", border: `2px solid ${active ? "var(--accent)" : "var(--border)"}`, background: active ? "var(--accent)" : "transparent" }} />
    </button>
  );
}
function IconBtn({ children, onClick, disabled, danger }: any) {
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ width: 28, height: 28, borderRadius: 6, border: "1px solid var(--border)", background: "var(--surface)", color: danger ? "var(--red)" : "var(--text-muted)", fontSize: 14, opacity: disabled ? 0.3 : 1, cursor: disabled ? "default" : "pointer" }}>
      {children}
    </button>
  );
}
function Spin({ big }: { big?: boolean }) {
  const sz = big ? 32 : 15;
  return <span style={{ width: sz, height: sz, border: `${big ? 3 : 2}px solid var(--border)`, borderTop: `${big ? 3 : 2}px solid var(--accent)`, borderRadius: "50%", animation: "spin .7s linear infinite", display: "inline-block", verticalAlign: "middle" }} />;
}

// ─────────── styles ───────────
const topBar: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", borderBottom: "1px solid var(--border-soft)", position: "sticky", top: 0, background: "rgba(12,12,12,.8)", backdropFilter: "blur(12px)", zIndex: 10 };
const h1: React.CSSProperties = { fontFamily: "var(--font-display)", fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.02em" };
const h2: React.CSSProperties = { fontFamily: "var(--font-display)", fontSize: "clamp(24px, 4vw, 34px)", fontWeight: 600, letterSpacing: "-0.02em", marginBottom: 8 };
const sub: React.CSSProperties = { fontSize: 16, color: "var(--text-muted)", lineHeight: 1.5 };
const lbl: React.CSSProperties = { fontSize: 12, color: "var(--text-muted)", fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", display: "block", marginBottom: 8 };
const inp: React.CSSProperties = { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "12px 14px", color: "var(--text)", fontSize: 15, width: "100%", boxSizing: "border-box", fontFamily: "inherit" };
const primaryBtn: React.CSSProperties = { background: "var(--accent)", color: "#0c0c0c", border: "none", borderRadius: 10, padding: "13px 22px", fontSize: 15, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 };
const ghostBtn: React.CSSProperties = { background: "var(--surface-2)", color: "var(--text-muted)", border: "1px solid var(--border)", borderRadius: 10, padding: "13px 22px", fontSize: 15, fontWeight: 500, cursor: "pointer" };
const smallBtn: React.CSSProperties = { background: "var(--surface-2)", color: "var(--text-muted)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 };
const chip = (active: boolean): React.CSSProperties => ({ width: 52, height: 44, borderRadius: 10, border: active ? "none" : "1px solid var(--border)", background: active ? "var(--accent)" : "var(--surface)", color: active ? "#0c0c0c" : "var(--text)", fontSize: 16, fontWeight: 700, cursor: "pointer" });
const modeCard: React.CSSProperties = { display: "flex", alignItems: "center", gap: 14, padding: "18px 20px", borderRadius: 14, border: "1px solid var(--border)", cursor: "pointer", width: "100%" };
const outlineCard: React.CSSProperties = { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: 16 };
const cardNum: React.CSSProperties = { minWidth: 26, height: 26, borderRadius: 8, background: "var(--accent-dim)", color: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 };
const addBtn: React.CSSProperties = { width: "100%", marginTop: 12, padding: 12, borderRadius: 10, border: "1px dashed var(--border)", background: "transparent", color: "var(--text-muted)", fontSize: 14, fontWeight: 600, cursor: "pointer" };
const styleCard: React.CSSProperties = { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 14, cursor: "pointer", textAlign: "left", transition: "transform .15s, border-color .15s" };
const refBox: React.CSSProperties = { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16, marginTop: 16 };
const refDel: React.CSSProperties = { position: "absolute", top: -6, right: -6, background: "var(--red-dim)", border: "1px solid var(--red)", color: "var(--red)", borderRadius: "50%", width: 18, height: 18, fontSize: 11, cursor: "pointer", padding: 0 };
const scannedBox: React.CSSProperties = { marginTop: 12, fontSize: 12, color: "#7fae7f", fontFamily: "var(--font-mono)", lineHeight: 1.5, background: "#0d140d", padding: 12, borderRadius: 8 };
const progressTrack: React.CSSProperties = { height: 6, background: "var(--surface-2)", borderRadius: 3, overflow: "hidden", margin: "28px auto 12px", maxWidth: 360 };
const progressFill: React.CSSProperties = { height: "100%", background: "var(--accent)", borderRadius: 3, transition: "width .4s ease" };
const miniThumb: React.CSSProperties = { width: 60, height: 34, borderRadius: 5, overflow: "hidden", background: "var(--surface-2)", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" };
const filmThumb: React.CSSProperties = { minWidth: 130, width: 130, aspectRatio: "16/9", borderRadius: 8, overflow: "hidden", background: "var(--surface-2)", border: "2px solid var(--border)", cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 0 };
const cover: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };
const centerEmpty: React.CSSProperties = { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-dim)", fontSize: 14 };
const overlayBusy: React.CSSProperties = { position: "absolute", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: "var(--accent)" };
const errStyle: React.CSSProperties = { background: "var(--red-dim)", border: "1px solid var(--red)", borderRadius: 10, padding: 14, color: "var(--red)", fontSize: 14, marginTop: 16 };
