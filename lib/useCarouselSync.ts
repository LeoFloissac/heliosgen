"use client";
// ─────────────────────────────────────────────────────────────────────────────
// Mirrors the carousel store to Supabase, on the same terms as useSpaceSync:
// localStorage stays the source of truth, the DB is a copy, and nothing is
// written until the persisted state has rehydrated — writing before that would
// push an empty store and wipe the rows.
// ─────────────────────────────────────────────────────────────────────────────
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useCarouselStore } from "./carouselStore";
import { createClient } from "./supabase/client";
import type { CarouselApp, CarouselPersona, CarouselTemplate } from "./carouselTemplate";

const DEBOUNCE_MS = 1_500;

type Row = { id: string; name: string; data: Record<string, unknown> };
type Entity = { id: string; name: string; createdAt: number; updatedAt: number };

const TABLES = {
  apps: "carousel_apps",
  personas: "carousel_personas",
  templates: "carousel_templates",
} as const;

export function useCarouselSync() {
  const apps = useCarouselStore((s) => s.apps);
  const personas = useCarouselStore((s) => s.personas);
  const templates = useCarouselStore((s) => s.templates);
  const loadFromDB = useCarouselStore((s) => s.loadFromDB);

  // Nothing may be written before the persisted state has rehydrated: an early
  // save would push an empty store and wipe the rows. Zustand rehydrates
  // asynchronously, so the flag is read as an external store rather than
  // mirrored into state.
  const hydrated = useSyncExternalStore(
    (onChange) => useCarouselStore.persist?.onFinishHydration(onChange) ?? (() => {}),
    () => useCarouselStore.persist?.hasHydrated() ?? false,
    () => false,
  );

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load from DB once, after hydration ────────────────────────────────────
  useEffect(() => {
    if (!hydrated) return;
    (async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const read = async (table: string) => {
        const { data, error } = await supabase
          .from(table)
          .select("id, name, data")
          .eq("user_id", session.user.id);
        if (error || !data) return [];
        return (data as Row[]).map((row) => ({ ...row.data, id: row.id, name: row.name }));
      };

      const [dbApps, dbPersonas, dbTemplates] = await Promise.all([
        read(TABLES.apps), read(TABLES.personas), read(TABLES.templates),
      ]);

      loadFromDB({
        apps: dbApps as unknown as CarouselApp[],
        personas: dbPersonas as unknown as CarouselPersona[],
        templates: dbTemplates as unknown as CarouselTemplate[],
      });
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // ── Save ──────────────────────────────────────────────────────────────────
  const save = useCallback(async (state: {
    apps: CarouselApp[];
    personas: CarouselPersona[];
    templates: CarouselTemplate[];
  }) => {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const push = async (table: string, items: Entity[]) => {
      if (items.length > 0) {
        await supabase.from(table).upsert(
          items.map((item) => ({
            id: item.id,
            user_id: session.user.id,
            name: item.name,
            data: item,
          })),
          { onConflict: "id" },
        );
      }
      // Drop rows deleted locally. An empty list would render as `in ()`, which
      // is not valid SQL — delete everything for the user instead.
      const del = supabase.from(table).delete().eq("user_id", session.user.id);
      await (items.length > 0
        ? del.not("id", "in", `(${items.map((i) => `"${i.id}"`).join(",")})`)
        : del);
    };

    try {
      await Promise.all([
        push(TABLES.apps, state.apps),
        push(TABLES.personas, state.personas),
        push(TABLES.templates, state.templates),
      ]);
    } catch { /* the local copy is authoritative; the next edit retries */ }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => save({ apps, personas, templates }), DEBOUNCE_MS);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [apps, personas, templates, save, hydrated]);
}
