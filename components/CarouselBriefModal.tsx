"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkflowStore } from "@/lib/store";
import { makeCarouselTemplate } from "@/lib/templates";
import { parseCarouselPlan, type CarouselPlan, MAX_SLIDES } from "@/lib/carouselPlan";

const SYSTEM_PROMPT = `You plan TikTok photo carousels. The brief decides the subject — and whether anything is being promoted at all.

Answer with ONE JSON object and nothing else — no prose, no markdown fence:
{
  "theme": "short name for the carousel",
  "caption": "the TikTok caption, with 3-5 hashtags",
  "slides": [
    { "imagePrompt": "...", "title": "...", "subtitle": "...", "hook": false, "asset": false }
  ]
}

Rules:
- 4 to ${MAX_SLIDES} slides. The FIRST slide is the hook: set "hook": true, give it a title that stops the scroll, and no subtitle.
- Every other slide has a short punchy title and one sentence of subtitle.
- "imagePrompt" describes a photo to generate — no text in the image, the text is burnt on afterwards. Describe subject, setting, light, mood.
- Only if the brief names a product, an app or an account to promote: make one slide a call to action for it and set "asset": true on that slide. If the brief promotes nothing, set "asset": false everywhere and keep every slide free of promotional copy.
- Write in the language of the brief.
- Keep titles under 60 characters and subtitles under 120.`;

/** Accumulates the Anthropic-shaped SSE that /api/assistant emits. */
async function askAssistant(brief: string): Promise<string> {
  const res = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-cli",
      systemPrompt: SYSTEM_PROMPT,
      messages: [{ role: "user", content: brief }],
    }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Assistant failed (${res.status})`);
  if (!res.body) throw new Error("Assistant returned no stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload);
        reply += parsed.delta?.text ?? parsed.choices?.[0]?.delta?.content ?? "";
      } catch { /* skip malformed SSE */ }
    }
  }
  return reply;
}

export default function CarouselBriefModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const createSpace = useWorkflowStore((s) => s.createSpace);

  const [brief, setBrief] = useState("");
  const [plan, setPlan] = useState<CarouselPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const propose = async () => {
    if (!brief.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      setPlan(parseCarouselPlan(await askAssistant(brief.trim())));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const edit = (i: number, field: "title" | "subtitle" | "imagePrompt", value: string) => {
    if (!plan) return;
    const slides = plan.slides.map((s, idx) => (idx === i ? { ...s, [field]: value } : s));
    setPlan({ ...plan, slides });
  };

  const create = () => {
    if (!plan) return;
    createSpace(plan.theme, makeCarouselTemplate(plan));
    router.push(`/workflow/${useWorkflowStore.getState().activeSpaceId}`);
    onClose();
  };

  const inputStyle = {
    width: "100%", padding: "7px 9px", borderRadius: "7px", resize: "none" as const,
    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
    color: "rgba(255,255,255,0.85)", fontSize: "12px", fontFamily: "inherit", outline: "none",
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", padding: "24px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(720px, 100%)", maxHeight: "85vh", overflowY: "auto",
          display: "flex", flexDirection: "column", gap: "14px", padding: "22px",
          borderRadius: "16px", background: "rgba(18,20,23,0.98)",
          border: "1px solid rgba(255,255,255,0.09)", boxShadow: "0 24px 64px rgba(0,0,0,0.6)",
        }}
      >
        <div>
          <div style={{ fontSize: "15px", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>Nouveau carrousel</div>
          <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.35)", marginTop: "3px" }}>
            Décris le sujet — l&apos;Assistant propose le thème, les images et les textes.
          </div>
        </div>

        <textarea
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="ex : les 5 erreurs des débutants en génération d'images"
          rows={3}
          style={inputStyle}
        />

        {error && (
          <div style={{ fontSize: "11px", color: "rgba(248,113,113,0.9)", lineHeight: 1.5 }}>{error}</div>
        )}

        {plan && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ fontSize: "12px", color: "rgba(94,234,212,0.9)" }}>{plan.theme}</div>
            {plan.slides.map((slide, i) => (
              <div
                key={i}
                style={{
                  display: "flex", flexDirection: "column", gap: "6px", padding: "10px",
                  borderRadius: "10px", background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.3)", letterSpacing: "0.05em" }}>
                  SLIDE {i + 1}{slide.hook ? " · HOOK" : ""}{slide.asset ? " · ASSET" : ""}
                </div>
                <textarea value={slide.title} onChange={(e) => edit(i, "title", e.target.value)} rows={1} style={inputStyle} />
                {!slide.hook && (
                  <textarea value={slide.subtitle ?? ""} onChange={(e) => edit(i, "subtitle", e.target.value)} rows={2} style={inputStyle} />
                )}
                <textarea
                  value={slide.imagePrompt}
                  onChange={(e) => edit(i, "imagePrompt", e.target.value)}
                  rows={2}
                  style={{ ...inputStyle, color: "rgba(255,255,255,0.45)", fontSize: "11px" }}
                />
              </div>
            ))}
            {plan.caption && (
              <textarea
                value={plan.caption}
                onChange={(e) => setPlan({ ...plan, caption: e.target.value })}
                rows={2}
                style={{ ...inputStyle, fontSize: "11px" }}
              />
            )}
          </div>
        )}

        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button onClick={onClose} style={btn("rgba(255,255,255,0.5)", "transparent", "rgba(255,255,255,0.1)")}>
            Annuler
          </button>
          <button onClick={propose} disabled={busy || !brief.trim()} style={btn("rgba(255,255,255,0.75)", "rgba(255,255,255,0.06)", "rgba(255,255,255,0.12)")}>
            {busy ? "L'Assistant réfléchit…" : plan ? "Reproposer" : "Proposer"}
          </button>
          {plan && (
            <button onClick={create} style={btn("rgba(94,234,212,0.95)", "rgba(45,212,191,0.12)", "rgba(45,212,191,0.35)")}>
              Créer le workflow
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const btn = (color: string, background: string, border: string) => ({
  padding: "8px 14px", borderRadius: "8px", border: `1px solid ${border}`,
  background, color, cursor: "pointer", fontSize: "12px", fontWeight: 500, fontFamily: "inherit",
});
