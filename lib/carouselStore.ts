"use client";
// ─────────────────────────────────────────────────────────────────────────────
// CAROUSEL STORE — apps, personas and templates.
//
// Same shape as the workflow store: localStorage is the source of truth and
// useCarouselSync mirrors it to Supabase when there is a session, so templates
// keep working signed out.
// ─────────────────────────────────────────────────────────────────────────────
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  emptyBrief,
  makeTemplate,
  type CarouselApp,
  type CarouselHistoryEntry,
  type CarouselPersona,
  type CarouselTemplate,
} from "./carouselTemplate";

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const stamp = () => Date.now();

interface CarouselState {
  apps: CarouselApp[];
  personas: CarouselPersona[];
  templates: CarouselTemplate[];

  createApp: (name: string) => CarouselApp;
  updateApp: (id: string, patch: Partial<CarouselApp>) => void;
  deleteApp: (id: string) => void;

  createPersona: (name: string) => CarouselPersona;
  updatePersona: (id: string, patch: Partial<CarouselPersona>) => void;
  deletePersona: (id: string) => void;

  createTemplate: (name: string) => CarouselTemplate;
  updateTemplate: (id: string, patch: Partial<CarouselTemplate>) => void;
  deleteTemplate: (id: string) => void;
  duplicateTemplate: (id: string) => void;
  /** Called once a carousel has been generated — this is what feeds anti-repetition. */
  recordGeneration: (id: string, entry: CarouselHistoryEntry) => void;

  loadFromDB: (data: {
    apps: CarouselApp[];
    personas: CarouselPersona[];
    templates: CarouselTemplate[];
  }) => void;
  clearLocalData: () => void;
}

/** Newest wins, per id — the DB and localStorage can both hold an edit. */
function merge<T extends { id: string; createdAt: number; updatedAt: number }>(local: T[], remote: T[]): T[] {
  const byId = new Map(local.map((item) => [item.id, item]));
  for (const item of remote) {
    const mine = byId.get(item.id);
    if (!mine || item.updatedAt > mine.updatedAt) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);
}

export const useCarouselStore = create<CarouselState>()(
  persist(
    (set) => ({
      apps: [],
      personas: [],
      templates: [],

      // ── Apps ────────────────────────────────────────────────────────────
      createApp: (name) => {
        const app: CarouselApp = {
          id: uid(), name, pitch: "", ctaLine: "",
          createdAt: stamp(), updatedAt: stamp(),
        };
        set((s) => ({ apps: [...s.apps, app] }));
        return app;
      },
      updateApp: (id, patch) =>
        set((s) => ({
          apps: s.apps.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: stamp() } : a)),
        })),
      deleteApp: (id) =>
        set((s) => ({
          apps: s.apps.filter((a) => a.id !== id),
          // Leave the template standing, just unlinked.
          templates: s.templates.map((t) =>
            t.appId === id ? { ...t, appId: null, updatedAt: stamp() } : t),
        })),

      // ── Personas ────────────────────────────────────────────────────────
      createPersona: (name) => {
        const persona: CarouselPersona = {
          id: uid(), name, description: "", referenceUrls: [],
          createdAt: stamp(), updatedAt: stamp(),
        };
        set((s) => ({ personas: [...s.personas, persona] }));
        return persona;
      },
      updatePersona: (id, patch) =>
        set((s) => ({
          personas: s.personas.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: stamp() } : p)),
        })),
      deletePersona: (id) =>
        set((s) => ({
          personas: s.personas.filter((p) => p.id !== id),
          templates: s.templates.map((t) =>
            t.personaId === id ? { ...t, personaId: null, updatedAt: stamp() } : t),
        })),

      // ── Templates ───────────────────────────────────────────────────────
      createTemplate: (name) => {
        const template = makeTemplate(name);
        set((s) => ({ templates: [...s.templates, template] }));
        return template;
      },
      updateTemplate: (id, patch) =>
        set((s) => ({
          templates: s.templates.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: stamp() } : t)),
        })),
      deleteTemplate: (id) =>
        set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })),
      duplicateTemplate: (id) =>
        set((s) => {
          const source = s.templates.find((t) => t.id === id);
          if (!source) return {};
          return {
            templates: [...s.templates, {
              ...source,
              id: uid(),
              name: `${source.name} (copie)`,
              // A copy starts with a clean slate: the angles belong to the original.
              history: [],
              createdAt: stamp(),
              updatedAt: stamp(),
            }],
          };
        }),
      recordGeneration: (id, entry) =>
        set((s) => ({
          templates: s.templates.map((t) =>
            t.id === id ? { ...t, history: [...t.history, entry], updatedAt: stamp() } : t),
        })),

      loadFromDB: (data) =>
        set((s) => ({
          apps: merge(s.apps, data.apps),
          personas: merge(s.personas, data.personas),
          templates: merge(s.templates, data.templates),
        })),

      clearLocalData: () => set({ apps: [], personas: [], templates: [] }),
    }),
    {
      name: "heliosgen-carousel",
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // Older templates predate a field; fill it rather than crashing the editor.
      migrate: (state) => {
        const s = state as Partial<CarouselState>;
        return {
          ...s,
          templates: (s.templates ?? []).map((t) => ({
            ...t,
            brief: { ...emptyBrief(), ...t.brief },
            history: t.history ?? [],
          })),
        } as CarouselState;
      },
    },
  ),
);
