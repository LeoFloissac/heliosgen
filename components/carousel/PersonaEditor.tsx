"use client";
import { useState } from "react";
import Image from "next/image";
import { useCarouselStore } from "@/lib/carouselStore";
import { uploadImage } from "@/lib/uploadImage";
import type { CarouselPersona } from "@/lib/carouselTemplate";
import { Modal, ModalHeader, Field, ErrorLine, btn, inputStyle } from "./ui";

/**
 * The reference images are the point of this screen: they are wired into every
 * image generator of a carousel, and they are what keeps the persona the same
 * person from one slide to the next.
 */
export default function PersonaEditor({ persona, onClose }: { persona: CarouselPersona; onClose: () => void }) {
  const updatePersona = useCarouselStore((s) => s.updatePersona);
  const deletePersona = useCarouselStore((s) => s.deletePersona);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<CarouselPersona>) => updatePersona(persona.id, patch);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      const urls = await Promise.all([...files].map(uploadImage));
      set({ referenceUrls: [...persona.referenceUrls, ...urls] });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!window.confirm(`Supprimer « ${persona.name} » ? Les templates qui l'utilisent seront déliés.`)) return;
    deletePersona(persona.id);
    onClose();
  };

  return (
    <Modal onClose={onClose} width={560}>
      <ModalHeader title="Persona" subtitle="Qui apparaît sur les photos. Les images de référence sont envoyées au générateur sur chaque slide." />

      <Field label="Nom">
        <input value={persona.name} onChange={(e) => set({ name: e.target.value })} style={inputStyle} />
      </Field>

      <Field label="Description">
        <textarea
          value={persona.description}
          onChange={(e) => set({ description: e.target.value })}
          rows={3}
          placeholder="ex : une fille dans la vingtaine, style naturel, cheveux longs châtains"
          style={inputStyle}
        />
      </Field>

      <Field
        label={`Images de référence (${persona.referenceUrls.length})`}
        hint="Plusieurs angles valent mieux qu'une seule photo — c'est ce qui tient la cohérence entre les slides."
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {persona.referenceUrls.map((url) => (
            <div key={url} style={{ position: "relative", width: "72px", height: "96px" }}>
              <Image src={url} alt="ref" fill sizes="72px" style={{ objectFit: "cover", borderRadius: "8px" }} unoptimized />
              <button
                onClick={() => set({ referenceUrls: persona.referenceUrls.filter((u) => u !== url) })}
                title="Retirer"
                style={{
                  position: "absolute", top: "-6px", right: "-6px", width: "20px", height: "20px",
                  borderRadius: "50%", border: "1px solid rgba(255,255,255,0.15)",
                  background: "rgba(18,20,23,0.95)", color: "rgba(255,255,255,0.6)",
                  cursor: "pointer", fontSize: "11px", lineHeight: 1, padding: 0,
                }}
              >
                ×
              </button>
            </div>
          ))}
          <label
            style={{
              width: "72px", height: "96px", borderRadius: "8px", cursor: "pointer",
              border: "1px dashed rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.35)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px",
            }}
          >
            {busy ? "…" : "+"}
            <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e.target.files)} style={{ display: "none" }} />
          </label>
        </div>
      </Field>

      {error && <ErrorLine>{error}</ErrorLine>}

      <div style={{ display: "flex", gap: "8px", justifyContent: "space-between" }}>
        <button onClick={remove} style={btn("danger")}>Supprimer</button>
        <button onClick={onClose} style={btn("accent")}>Terminé</button>
      </div>
    </Modal>
  );
}
