"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkflowStore } from "@/lib/store";
import { useCarouselStore } from "@/lib/carouselStore";
import { askAssistant } from "@/lib/askAssistant";
import { makeCarouselTemplate } from "@/lib/templates";
import { parseCarouselPlan, type CarouselPlan } from "@/lib/carouselPlan";
import { buildPlanMessage, buildPlanSystemPrompt } from "@/lib/carouselPrompts";
import { IMAGE_MODELS } from "@/lib/modelConfig";
import type { CarouselTemplate } from "@/lib/carouselTemplate";
import { Modal, ModalHeader, Field, ErrorLine, btn, inputStyle, labelStyle } from "./ui";

const DEFAULT_RATIO = "9:16";

/**
 * One carousel from one template. Everything about the look comes from the
 * template; only the subject and the two technical settings are asked here.
 */
export default function NewCarouselModal({ template, onClose }: { template: CarouselTemplate; onClose: () => void }) {
  const router = useRouter();
  const createSpace = useWorkflowStore((s) => s.createSpace);
  const apps = useCarouselStore((s) => s.apps);
  const personas = useCarouselStore((s) => s.personas);
  const recordGeneration = useCarouselStore((s) => s.recordGeneration);

  const app = apps.find((a) => a.id === template.appId) ?? null;
  const persona = personas.find((p) => p.id === template.personaId) ?? null;
  const personaRefs = persona?.referenceUrls ?? [];

  // Reference images need a model that accepts them; without a persona the
  // text-to-image default is fine.
  const [modelId, setModelId] = useState(personaRefs.length ? "nano-banana-pro" : "gpt-image-2");
  const model = IMAGE_MODELS.find((m) => m.id === modelId) ?? IMAGE_MODELS[0];
  const [ratio, setRatio] = useState(DEFAULT_RATIO);

  const [subject, setSubject] = useState("");
  const [plan, setPlan] = useState<CarouselPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickModel = (id: string) => {
    setModelId(id);
    const next = IMAGE_MODELS.find((m) => m.id === id);
    // Keep the ratio only if the new model offers it.
    if (next && !next.ratios.includes(ratio)) setRatio(next.ratios.includes(DEFAULT_RATIO) ? DEFAULT_RATIO : next.ratios[0]);
  };

  const propose = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const reply = await askAssistant({
        systemPrompt: buildPlanSystemPrompt({ template, app, persona }),
        message: buildPlanMessage(subject),
      });
      setPlan(parseCarouselPlan(reply));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const edit = (i: number, field: "title" | "subtitle" | "imagePrompt", value: string) => {
    if (!plan) return;
    setPlan({ ...plan, slides: plan.slides.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)) });
  };

  const create = () => {
    if (!plan) return;
    createSpace(plan.theme, makeCarouselTemplate(plan, {
      aspectRatio: ratio,
      imageModel: modelId,
      textPreset: template.textPreset,
      personaRefs,
      badgeUrl: app?.badgeUrl,
    }));
    const spaceId = useWorkflowStore.getState().activeSpaceId;
    recordGeneration(template.id, {
      angle: plan.angle,
      theme: plan.theme,
      spaceId,
      createdAt: Date.now(),
    });
    router.push(`/workflow/${spaceId}`);
    onClose();
  };

  return (
    <Modal onClose={onClose} width={760}>
      <ModalHeader
        title={`Nouveau carrousel — ${template.name}`}
        subtitle={
          template.history.length
            ? `${template.history.length} carrousel(s) déjà généré(s) — leurs angles sont exclus.`
            : "Laisse le sujet vide pour que l'Assistant en choisisse un dans les thèmes du template."
        }
      />

      <Field label="Sujet">
        <textarea
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          rows={2}
          placeholder="ex : 5 astuces pour arrêter de traduire dans sa tête — ou laisse vide"
          style={inputStyle}
        />
      </Field>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
        <Field label="Modèle d'image">
          <select value={modelId} onChange={(e) => pickModel(e.target.value)} style={inputStyle}>
            {IMAGE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Format">
          <select value={ratio} onChange={(e) => setRatio(e.target.value)} style={inputStyle}>
            {model.ratios.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
      </div>

      {personaRefs.length > 0 && !model.supportsImages && (
        <div style={{ fontSize: "11px", color: "rgba(250,204,21,0.75)", lineHeight: 1.5 }}>
          {model.name} n&apos;accepte pas d&apos;image de référence — le persona ne sera pas repris.
        </div>
      )}

      {error && <ErrorLine>{error}</ErrorLine>}

      {plan && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div>
            <div style={{ fontSize: "12px", color: "rgba(94,234,212,0.9)" }}>{plan.theme}</div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.35)", marginTop: "2px" }}>{plan.angle}</div>
          </div>

          {plan.slides.map((slide, i) => (
            <div
              key={i}
              style={{
                display: "flex", flexDirection: "column", gap: "6px", padding: "10px",
                borderRadius: "10px", background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <div style={labelStyle}>
                SLIDE {i + 1}{slide.hook ? " · HOOK" : ""}{slide.asset ? " · APP" : ""}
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
            <Field label="Légende">
              <textarea
                value={plan.caption}
                onChange={(e) => setPlan({ ...plan, caption: e.target.value })}
                rows={3}
                style={{ ...inputStyle, fontSize: "11px" }}
              />
            </Field>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
        <button onClick={onClose} style={btn("ghost")}>Annuler</button>
        <button onClick={propose} disabled={busy} style={btn("neutral")}>
          {busy ? "L'Assistant réfléchit…" : plan ? "Reproposer" : "Proposer"}
        </button>
        {plan && <button onClick={create} style={btn("accent")}>Créer le workflow</button>}
      </div>
    </Modal>
  );
}
