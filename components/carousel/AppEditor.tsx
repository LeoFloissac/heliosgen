"use client";
import { useState } from "react";
import Image from "next/image";
import { useCarouselStore } from "@/lib/carouselStore";
import { uploadImage } from "@/lib/uploadImage";
import type { CarouselApp } from "@/lib/carouselTemplate";
import { Modal, ModalHeader, Field, ErrorLine, btn, inputStyle } from "./ui";

/**
 * An app is shared by every template that promotes it, so it is edited on its
 * own rather than inside a template.
 */
export default function AppEditor({ app, onClose }: { app: CarouselApp; onClose: () => void }) {
  const updateApp = useCarouselStore((s) => s.updateApp);
  const deleteApp = useCarouselStore((s) => s.deleteApp);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<CarouselApp>) => updateApp(app.id, patch);

  const onBadge = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      set({ badgeUrl: await uploadImage(file) });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!window.confirm(`Supprimer « ${app.name} » ? Les templates qui l'utilisent seront déliés.`)) return;
    deleteApp(app.id);
    onClose();
  };

  return (
    <Modal onClose={onClose} width={560}>
      <ModalHeader title="App" subtitle="Ce que le modèle sait de l'app, pour tous les templates qui la promeuvent." />

      <Field label="Nom">
        <input value={app.name} onChange={(e) => set({ name: e.target.value })} style={inputStyle} />
      </Field>

      <Field label="Pitch" hint="Ce que l'app permet de faire, en une ou deux phrases.">
        <textarea
          value={app.pitch}
          onChange={(e) => set({ pitch: e.target.value })}
          rows={3}
          placeholder="ex : OnceADay fait apprendre un mot de vocabulaire par jour, avec des flashcards pour les réviser"
          style={inputStyle}
        />
      </Field>

      <Field label="Phrase de CTA" hint="Le texte type qui accompagne la slide de promo.">
        <textarea
          value={app.ctaLine}
          onChange={(e) => set({ ctaLine: e.target.value })}
          rows={2}
          placeholder="ex : I use the app OnceADay for…"
          style={inputStyle}
        />
      </Field>

      <Field label="Badge" hint="Collé automatiquement sur la slide de promo. PNG avec transparence de préférence.">
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          {app.badgeUrl && (
            <div style={{ position: "relative", width: "120px", height: "44px", flexShrink: 0 }}>
              <Image src={app.badgeUrl} alt="badge" fill sizes="120px" style={{ objectFit: "contain" }} unoptimized />
            </div>
          )}
          <label style={{ ...btn("neutral"), display: "inline-block" }}>
            {busy ? "Envoi…" : app.badgeUrl ? "Remplacer" : "Choisir un fichier"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onBadge(e.target.files?.[0])}
              style={{ display: "none" }}
            />
          </label>
          {app.badgeUrl && (
            <button onClick={() => set({ badgeUrl: undefined })} style={btn("ghost")}>Retirer</button>
          )}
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
