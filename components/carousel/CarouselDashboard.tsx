"use client";
import { useState } from "react";
import { useCarouselStore } from "@/lib/carouselStore";
import { getSlidePreset } from "@/lib/slidePresets";
import { isReady, type CarouselTemplate } from "@/lib/carouselTemplate";
import DotCanvasBackground from "@/components/ui/DotCanvasBackground";
import TemplateEditor from "./TemplateEditor";
import NewCarouselModal from "./NewCarouselModal";
import AppEditor from "./AppEditor";
import PersonaEditor from "./PersonaEditor";
import { btn, labelStyle } from "./ui";

export default function CarouselDashboard() {
  const templates = useCarouselStore((s) => s.templates);
  const apps = useCarouselStore((s) => s.apps);
  const personas = useCarouselStore((s) => s.personas);
  const createTemplate = useCarouselStore((s) => s.createTemplate);
  const duplicateTemplate = useCarouselStore((s) => s.duplicateTemplate);
  const createApp = useCarouselStore((s) => s.createApp);
  const createPersona = useCarouselStore((s) => s.createPersona);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);

  const editing = templates.find((t) => t.id === editingId) ?? null;
  const generating = templates.find((t) => t.id === generatingId) ?? null;

  const newTemplate = () => setEditingId(createTemplate(`Template ${templates.length + 1}`).id);

  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative", background: "#0B0E14" }}>
      <DotCanvasBackground />

      <div style={{ paddingBottom: "80px", position: "relative" }}>
        {/* ── Header ── */}
        <section style={{
          padding: "34px 32px 20px", display: "flex", alignItems: "center",
          gap: "24px", flexWrap: "wrap", rowGap: "16px",
        }}>
          <div>
            <h1 style={{
              margin: 0, fontSize: "28px", fontWeight: 600, lineHeight: 1.1,
              letterSpacing: "-0.02em", color: "#ffffff",
            }}>
              Carrousels
            </h1>
            <div style={{ ...labelStyle, marginTop: "10px", fontFamily: "var(--font-geist-mono), monospace" }}>
              {templates.length} template{templates.length !== 1 ? "s" : ""}
            </div>
          </div>

          <div style={{ marginLeft: "auto" }}>
            <button onClick={newTemplate} style={btn("accent")}>Nouveau template</button>
          </div>
        </section>

        {/* ── Templates ── */}
        <section style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
          gap: "16px", padding: "0 32px",
        }}>
          {templates.map((t) => (
            <TemplateCard
              key={t.id}
              template={t}
              appName={apps.find((a) => a.id === t.appId)?.name}
              personaName={personas.find((p) => p.id === t.personaId)?.name}
              onEdit={() => setEditingId(t.id)}
              onGenerate={() => setGeneratingId(t.id)}
              onDuplicate={() => duplicateTemplate(t.id)}
            />
          ))}

          {templates.length === 0 && (
            <div style={{
              gridColumn: "1 / -1", padding: "40px", borderRadius: "14px", textAlign: "center",
              border: "1px dashed rgba(255,255,255,0.09)", background: "rgba(255,255,255,0.015)",
            }}>
              <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.6)" }}>Aucun template</div>
              <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.3)", marginTop: "6px", lineHeight: 1.6 }}>
                Un template décrit le format récurrent — persona, app, style d&apos;image, thèmes, promo.<br />
                Ensuite, générer un carrousel ne demande plus qu&apos;un sujet.
              </div>
              <button onClick={newTemplate} style={{ ...btn("accent"), marginTop: "16px" }}>Créer le premier</button>
            </div>
          )}
        </section>

        {/* ── Shared objects ── */}
        <section style={{ padding: "32px 32px 0", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          <Collection
            label="Apps"
            items={apps.map((a) => ({ id: a.id, name: a.name }))}
            onOpen={setEditingAppId}
            onCreate={() => setEditingAppId(createApp("Nouvelle app").id)}
          />
          <Collection
            label="Personas"
            items={personas.map((p) => ({ id: p.id, name: p.name }))}
            onOpen={setEditingPersonaId}
            onCreate={() => setEditingPersonaId(createPersona("Nouveau persona").id)}
          />
        </section>
      </div>

      {editing && <TemplateEditor template={editing} onClose={() => setEditingId(null)} />}
      {generating && <NewCarouselModal template={generating} onClose={() => setGeneratingId(null)} />}
      {editingAppId && apps.find((a) => a.id === editingAppId) && (
        <AppEditor app={apps.find((a) => a.id === editingAppId)!} onClose={() => setEditingAppId(null)} />
      )}
      {editingPersonaId && personas.find((p) => p.id === editingPersonaId) && (
        <PersonaEditor persona={personas.find((p) => p.id === editingPersonaId)!} onClose={() => setEditingPersonaId(null)} />
      )}
    </div>
  );
}

// ── Cards ────────────────────────────────────────────────────────────────────

function TemplateCard({
  template, appName, personaName, onEdit, onGenerate, onDuplicate,
}: {
  template: CarouselTemplate;
  appName?: string;
  personaName?: string;
  onEdit: () => void;
  onGenerate: () => void;
  onDuplicate: () => void;
}) {
  const ready = isReady(template);
  const last = template.history[template.history.length - 1];

  return (
    <div style={{
      display: "flex", flexDirection: "column", gap: "10px", padding: "16px",
      borderRadius: "14px", background: "rgba(255,255,255,0.02)",
      border: "1px solid rgba(255,255,255,0.07)",
    }}>
      <div>
        <div style={{ fontSize: "14px", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>{template.name}</div>
        <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.32)", marginTop: "4px" }}>
          {[appName, personaName, `texte : ${getSlidePreset(template.textPreset).label}`].filter(Boolean).join(" · ")}
        </div>
      </div>

      <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.45)", lineHeight: 1.5, minHeight: "34px" }}>
        {template.brief.general || <span style={{ color: "rgba(255,255,255,0.22)" }}>Pas encore décrit</span>}
      </div>

      <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.3)" }}>
        {template.history.length > 0
          ? <>{template.history.length} carrousel{template.history.length !== 1 ? "s" : ""} · dernier : {last.angle}</>
          : "aucun carrousel généré"}
      </div>

      {!ready && (
        <div style={{ fontSize: "11px", color: "rgba(250,204,21,0.7)" }}>
          À compléter avant de pouvoir générer.
        </div>
      )}

      <div style={{ display: "flex", gap: "6px", marginTop: "2px" }}>
        <button onClick={onGenerate} disabled={!ready} style={{ ...btn("accent"), opacity: ready ? 1 : 0.4 }}>
          Générer
        </button>
        <button onClick={onEdit} style={btn("neutral")}>Éditer</button>
        <button onClick={onDuplicate} style={btn("ghost")}>Dupliquer</button>
      </div>
    </div>
  );
}

function Collection({
  label, items, onOpen, onCreate,
}: {
  label: string;
  items: { id: string; name: string }[];
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={labelStyle}>{label}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
        {items.map((item) => (
          <button key={item.id} onClick={() => onOpen(item.id)} style={btn("neutral")}>{item.name}</button>
        ))}
        <button onClick={onCreate} style={btn("ghost")}>+</button>
      </div>
    </div>
  );
}
