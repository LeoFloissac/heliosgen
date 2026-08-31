// ─────────────────────────────────────────────────────────────────────────────
// SLIDE PRESETS — the typography of a carousel slide, named and picked per
// carousel template.
//
// These values used to be constants at the top of slideTemplate.ts. They are a
// preset now because "how the text is laid out" is part of what a template
// describes: the brief says "white text with a black outline, title only on the
// opening slide" and something has to actually render that, rather than the
// sentence merely riding along in a prompt.
//
// A preset is picked from a short list rather than edited field by field — a new
// look is a new entry here.
// ─────────────────────────────────────────────────────────────────────────────

export type SlideAnchor = "top" | "bottom";
export type SlideAlign = "left" | "center";

export type SlidePreset = {
  key: string;
  label: string;
  /** One line, shown next to the preset in the template editor. */
  description: string;

  fontFamily: string;
  /** File under public/fonts — librsvg resolves it through fontconfig. */
  fontFile: string;

  fill: string;
  strokeColor: string;

  titleSize: number;
  titleStroke: number;
  titleLeading: number;
  subSize: number;
  subStroke: number;
  subLeading: number;
  titleToSubGap: number;

  margin: number;
  /** Wrapping width, as a share of the slide width. */
  textWidthRatio: number;
  hookWidthRatio: number;

  /** Where the text block sits vertically, as a share of the slide height. */
  titleTopRatio: number;
  hookTopRatio: number;
  /** "bottom" reads the ratios as the block's baseline rather than its top. */
  anchor: SlideAnchor;

  /** Regular slides. The opening slide is always centred. */
  align: SlideAlign;

  assetWidth: number;
  assetOffset: { x: number; y: number };
  assetGap: number;
};

const ARIMO = {
  // Metric-compatible with Arial, like Liberation Sans.
  fontFamily: "Arimo",
  fontFile: "Arimo-Variable.ttf",
};

const COMMON = {
  ...ARIMO,
  fill: "#ffffff",
  strokeColor: "#000000",
  assetWidth: 640,
  assetOffset: { x: 95, y: 52 },
  assetGap: 22,
};

export const SLIDE_PRESETS: SlidePreset[] = [
  {
    ...COMMON,
    key: "onceaday",
    label: "OnceADay",
    description: "Blanc contour noir. Hook centré au milieu, puis titre + sous-titre en haut à gauche.",
    titleSize: 76, titleStroke: 8, titleLeading: 92,
    subSize: 46, subStroke: 6, subLeading: 60,
    titleToSubGap: 18,
    margin: 70,
    textWidthRatio: 0.70,
    hookWidthRatio: 0.68,
    titleTopRatio: 0.14,
    hookTopRatio: 0.30,
    anchor: "top",
    align: "left",
  },
  {
    ...COMMON,
    key: "centered",
    label: "Centré",
    description: "Blanc contour noir, tout centré horizontalement — hook et slides suivantes.",
    titleSize: 72, titleStroke: 8, titleLeading: 88,
    subSize: 44, subStroke: 6, subLeading: 58,
    titleToSubGap: 20,
    margin: 70,
    textWidthRatio: 0.76,
    hookWidthRatio: 0.72,
    titleTopRatio: 0.12,
    hookTopRatio: 0.34,
    anchor: "top",
    align: "center",
  },
  {
    ...COMMON,
    key: "bottom",
    label: "Bas de slide",
    description: "Texte posé en bas de l'image, centré. L'asset se place au-dessus du texte.",
    titleSize: 70, titleStroke: 8, titleLeading: 86,
    subSize: 44, subStroke: 6, subLeading: 58,
    titleToSubGap: 18,
    margin: 70,
    textWidthRatio: 0.78,
    hookWidthRatio: 0.74,
    titleTopRatio: 0.90,
    hookTopRatio: 0.72,
    anchor: "bottom",
    align: "center",
  },
];

export const DEFAULT_PRESET_KEY = "onceaday";

export function getSlidePreset(key?: string): SlidePreset {
  return SLIDE_PRESETS.find((p) => p.key === key)
    ?? SLIDE_PRESETS.find((p) => p.key === DEFAULT_PRESET_KEY)!;
}
