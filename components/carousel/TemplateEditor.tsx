"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCarouselStore } from "@/lib/carouselStore";
import { askAssistant } from "@/lib/askAssistant";
import {
  BRIEF_FIELDS,
  type CarouselBrief,
  type CarouselTemplate,
} from "@/lib/carouselTemplate";
import {
  COMPILE_SYSTEM_PROMPT,
  buildCompileMessage,
  parseCompileResult,
} from "@/lib/carouselPrompts";
import { SLIDE_PRESETS } from "@/lib/slidePresets";
import { Modal, ModalHeader, Field, ErrorLine, btn, inputStyle, labelStyle } from "./ui";
import AppEditor from "./AppEditor";
import PersonaEditor from "./PersonaEditor";

/**
 * The template screen. The four brief fields are what you write; "Compléter"
 * turns them into the synthesis that every generation runs on, and asks about
 * whatever it could not decide on its own — in one pass, not a conversation.
 */
export default function TemplateEditor({ template, onClose }: { template: CarouselTemplate; onClose: () => void }) {
  const router = useRouter();
  const apps = useCarouselStore((s) => s.apps);
  const personas = useCarouselStore((s) => s.personas);
  const updateTemplate = useCarouselStore((s) => s.updateTemplate);
  const deleteTemplate = useCarouselStore((s) => s.deleteTemplate);
  const createApp = useCarouselStore((s) => s.createApp);
  const createPersona = useCarouselStore((s) => s.createPersona);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);

  const app = apps.find((a) => a.id === template.appId) ?? null;
  const persona = personas.find((p) => p.id === template.personaId) ?? null;

  const setBrief = (key: keyof CarouselBrief, value: string) =>
    updateTemplate(template.id, { brief: { ...template.brief, [key]: value } });

  const compile = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const message = buildCompileMessage(
        template.brief,
        app,
        persona,
        questions.map((q) => ({ question: q, answer: answers[q] ?? "" })),
      );
      const result = parseCompileResult(
        await askAssistant({ systemPrompt: COMPILE_SYSTEM_PROMPT, message }),
        template.brief,
      );
      updateTemplate(template.id, {
        brief: result.brief,
        compiledPrompt: result.compiled || template.compiledPrompt,
      });
      setQuestions(result.questions);
      setAnswers({});
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!window.confirm(`Supprimer le template « ${template.name} » ?`)) return;
    deleteTemplate(template.id);
    onClose();
  };

  const answeredCount = questions.filter((q) => answers[q]?.trim()).length;

  return (
    <>
      <Modal onClose={onClose} width={760}>
        <ModalHeader
          title="Template de carrousel"
          subtitle="Le format récurrent : qui apparaît, quelle app, quel style, quels thèmes. Le sujet se choisit au moment de générer."
        />

        <Field label="Nom">
          <input
            value={template.name}
            onChange={(e) => updateTemplate(template.id, { name: e.target.value })}
            style={inputStyle}
          />
        </Field>

        {/* ── App & persona: shared objects, edited on their own ── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
          <Field label="App promue">
            <div style={{ display: "flex", gap: "6px" }}>
              <select
                value={template.appId ?? ""}
                onChange={(e) => updateTemplate(template.id, { appId: e.target.value || null })}
                style={{ ...inputStyle, flex: 1 }}
              >
                <option value="">— aucune —</option>
                {apps.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              {app
                ? <button onClick={() => setEditingAppId(app.id)} style={btn("ghost")}>Éditer</button>
                : <button
                    onClick={() => {
                      const created = createApp("Nouvelle app");
                      updateTemplate(template.id, { appId: created.id });
                      setEditingAppId(created.id);
                    }}
                    style={btn("ghost")}
                  >
                    +
                  </button>}
            </div>
          </Field>

          <Field label="Persona">
            <div style={{ display: "flex", gap: "6px" }}>
              <select
                value={template.personaId ?? ""}
                onChange={(e) => updateTemplate(template.id, { personaId: e.target.value || null })}
                style={{ ...inputStyle, flex: 1 }}
              >
                <option value="">— aucun —</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {persona
                ? <button onClick={() => setEditingPersonaId(persona.id)} style={btn("ghost")}>Éditer</button>
                : <button
                    onClick={() => {
                      const created = createPersona("Nouveau persona");
                      updateTemplate(template.id, { personaId: created.id });
                      setEditingPersonaId(created.id);
                    }}
                    style={btn("ghost")}
                  >
                    +
                  </button>}
            </div>
          </Field>
        </div>

        {persona && persona.referenceUrls.length === 0 && (
          <div style={{ fontSize: "11px", color: "rgba(250,204,21,0.75)", lineHeight: 1.5 }}>
            Ce persona n&apos;a aucune image de référence — sans elles, ce ne sera pas la même personne d&apos;une slide à l&apos;autre.
          </div>
        )}

        {/* ── The four fields you write yourself ── */}
        {BRIEF_FIELDS.map((f) => (
          <Field key={f.key} label={f.label}>
            <textarea
              value={template.brief[f.key]}
              onChange={(e) => setBrief(f.key, e.target.value)}
              rows={3}
              placeholder={f.placeholder}
              style={inputStyle}
            />
          </Field>
        ))}

        {/* ── Text preset: rendered, not just described ── */}
        <Field label="Placement du texte" hint="Ce réglage pilote le rendu des slides, pas seulement le prompt.">
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {SLIDE_PRESETS.map((p) => {
              const active = template.textPreset === p.key;
              return (
                <button
                  key={p.key}
                  onClick={() => updateTemplate(template.id, { textPreset: p.key })}
                  style={{
                    textAlign: "left", padding: "9px 11px", borderRadius: "9px", cursor: "pointer",
                    border: `1px solid ${active ? "rgba(45,212,191,0.35)" : "rgba(255,255,255,0.07)"}`,
                    background: active ? "rgba(45,212,191,0.08)" : "rgba(255,255,255,0.02)",
                    fontFamily: "inherit",
                  }}
                >
                  <div style={{ fontSize: "12px", color: active ? "rgba(94,234,212,0.95)" : "rgba(255,255,255,0.8)" }}>
                    {p.label}
                  </div>
                  <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.35)", marginTop: "3px", lineHeight: 1.5 }}>
                    {p.description}
                  </div>
                </button>
              );
            })}
          </div>
        </Field>

        {/* ── Compile ── */}
        {questions.length > 0 && (
          <div style={{
            display: "flex", flexDirection: "column", gap: "10px", padding: "12px",
            borderRadius: "10px", background: "rgba(45,212,191,0.05)",
            border: "1px solid rgba(45,212,191,0.18)",
          }}>
            <div style={labelStyle}>Questions</div>
            {questions.map((q) => (
              <div key={q} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.75)", lineHeight: 1.5 }}>{q}</div>
                <textarea
                  value={answers[q] ?? ""}
                  onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })}
                  rows={2}
                  style={inputStyle}
                />
              </div>
            ))}
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.3)" }}>
              Relance « Compléter » pour intégrer tes réponses — tu peux aussi laisser vide.
            </div>
          </div>
        )}

        <Field
          label="Synthèse"
          hint="Ce qui est réellement envoyé au modèle à chaque génération. Éditable à la main, régénérable depuis les champs ci-dessus."
        >
          <textarea
            value={template.compiledPrompt}
            onChange={(e) => updateTemplate(template.id, { compiledPrompt: e.target.value })}
            rows={8}
            placeholder="Vide — clique sur « Compléter » pour la générer."
            style={{ ...inputStyle, fontSize: "11px", color: "rgba(255,255,255,0.6)" }}
          />
        </Field>

        {error && <ErrorLine>{error}</ErrorLine>}

        {/* ── History — what feeds the anti-repetition rule ── */}
        {template.history.length > 0 && (
          <Field label={`Carrousels générés (${template.history.length})`} hint="Ces angles sont exclus des prochaines générations.">
            <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxHeight: "180px", overflowY: "auto" }}>
              {[...template.history].reverse().map((h, i) => (
                <div
                  key={`${h.createdAt}-${i}`}
                  onClick={() => h.spaceId && router.push(`/workflow/${h.spaceId}`)}
                  style={{
                    display: "flex", gap: "10px", alignItems: "baseline", padding: "6px 9px",
                    borderRadius: "7px", background: "rgba(255,255,255,0.02)",
                    cursor: h.spaceId ? "pointer" : "default",
                  }}
                >
                  <span style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)", flex: 1 }}>{h.angle}</span>
                  <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.25)", whiteSpace: "nowrap" }}>
                    {new Date(h.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </Field>
        )}

        <div style={{ display: "flex", gap: "8px", justifyContent: "space-between", alignItems: "center" }}>
          <button onClick={remove} style={btn("danger")}>Supprimer</button>
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={onClose} style={btn("ghost")}>Fermer</button>
            <button onClick={compile} disabled={busy} style={btn("accent")}>
              {busy
                ? "L'Assistant réfléchit…"
                : questions.length > 0
                  ? `Compléter (${answeredCount}/${questions.length} réponses)`
                  : "Compléter"}
            </button>
          </div>
        </div>
      </Modal>

      {editingAppId && apps.find((a) => a.id === editingAppId) && (
        <AppEditor app={apps.find((a) => a.id === editingAppId)!} onClose={() => setEditingAppId(null)} />
      )}
      {editingPersonaId && personas.find((p) => p.id === editingPersonaId) && (
        <PersonaEditor persona={personas.find((p) => p.id === editingPersonaId)!} onClose={() => setEditingPersonaId(null)} />
      )}
    </>
  );
}
