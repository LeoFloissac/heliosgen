// ─────────────────────────────────────────────────────────────────────────────
// CAROUSEL TEMPLATE — the reusable half of a carousel.
//
// A carousel is a template plus a subject. The template holds everything that
// doesn't change from one post to the next: which app is being promoted, who
// appears in the pictures, what the images and the text look like, which themes
// get covered, and how the app gets plugged.
//
// It is split in three because the pieces have different lifetimes: an app is
// shared by every template that promotes it, a persona is shared by every
// template it appears in, and only the style is per-template. Editing the
// OnceADay pitch should not mean editing six templates.
//
// Technical settings (aspect ratio, image model) deliberately live nowhere here
// — they are picked at generation time, per carousel.
// ─────────────────────────────────────────────────────────────────────────────
import { DEFAULT_PRESET_KEY } from "./slidePresets";

/** The mobile app a template promotes. */
export type CarouselApp = {
  id: string;
  name: string;
  /** What the app lets you do, in one or two sentences. */
  pitch: string;
  /** The line that goes under the call to action — "I use OnceADay for…". */
  ctaLine: string;
  /** App Store badge or logo, pasted onto the call-to-action slide. */
  badgeUrl?: string;
  createdAt: number;
  updatedAt: number;
};

/** Who appears in the pictures. The reference sheet is what keeps them the same person. */
export type CarouselPersona = {
  id: string;
  name: string;
  description: string;
  /** Reference images, fed to the image generator on every slide. */
  referenceUrls: string[];
  createdAt: number;
  updatedAt: number;
};

/** The four things you write in your own words. Everything else is derived. */
export type CarouselBrief = {
  /** What a carousel from this template looks like, overall. */
  general: string;
  /** The kind of image to generate — framing, light, mood, how the persona appears. */
  imageStyle: string;
  /** The subjects covered, and at what level. */
  themes: string;
  /** How the app gets promoted, and on which slide. */
  promo: string;
};

/** One field of the brief, described once for the editor and for the prompts. */
export const BRIEF_FIELDS: { key: keyof CarouselBrief; label: string; placeholder: string }[] = [
  {
    key: "general",
    label: "Description générale",
    placeholder: "ex : une fille dans la vingtaine qui donne des astuces pour mieux apprendre l'anglais",
  },
  {
    key: "imageStyle",
    label: "Type d'image",
    placeholder: "ex : photo réaliste, esthétique soirée, couleurs chaudes. Sur la première slide on la voit de face, ensuite plutôt de dos ou une partie du visage seulement",
  },
  {
    key: "themes",
    label: "Thèmes abordés",
    placeholder: "ex : l'anglais à un niveau déjà avancé, passer de bon à très bon. Format « 5 astuces pour… », « how I got from good to fluent »…",
  },
  {
    key: "promo",
    label: "Promotion de l'app",
    placeholder: "ex : une slide qui recommande d'apprendre un mot par jour, avec en dessous « I use the app OnceADay for… »",
  },
];

export type CarouselHistoryEntry = {
  /** The angle that was covered — what the anti-repetition rule reads. */
  angle: string;
  theme: string;
  /** The workflow this carousel was generated into. */
  spaceId?: string;
  createdAt: number;
};

export type CarouselTemplate = {
  id: string;
  name: string;
  appId: string | null;
  personaId: string | null;
  brief: CarouselBrief;
  /** Key into SLIDE_PRESETS. */
  textPreset: string;
  /**
   * The synthesis of the brief, as sent to the model at generation time.
   * Kept next to the raw fields rather than instead of them: the raw fields are
   * what you re-read and correct, this is what actually runs. Editable, and
   * regenerable from the raw fields.
   */
  compiledPrompt: string;
  history: CarouselHistoryEntry[];
  createdAt: number;
  updatedAt: number;
};

/** How many past angles are handed to the model as "don't do these again". */
export const RECENT_ANGLES = 25;

export const emptyBrief = (): CarouselBrief => ({ general: "", imageStyle: "", themes: "", promo: "" });

export function makeTemplate(name: string): CarouselTemplate {
  const now = Date.now();
  return {
    id: now.toString(36) + Math.random().toString(36).slice(2, 6),
    name,
    appId: null,
    personaId: null,
    brief: emptyBrief(),
    textPreset: DEFAULT_PRESET_KEY,
    compiledPrompt: "",
    history: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** The brief fields still empty — what the "compléter" pass is asked to fill. */
export function missingBriefFields(brief: CarouselBrief): (keyof CarouselBrief)[] {
  return BRIEF_FIELDS.filter((f) => !brief[f.key]?.trim()).map((f) => f.key);
}

/** A template can generate once it has been compiled. */
export function isReady(template: CarouselTemplate): boolean {
  return !!template.compiledPrompt.trim();
}
