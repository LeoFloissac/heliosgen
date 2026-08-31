// ─────────────────────────────────────────────────────────────────────────────
// SLIDE TEMPLATE — the look of a carousel slide, in one place.
//
// Ported from the Pillow script behind the OnceADay carousels: white text with a
// black outline, laid over the generated image. Text is drawn as SVG (librsvg
// honours `paint-order: stroke`, which is what gives the outline) and composited
// with sharp, the same library r2.ts already uses.
//
// The numbers that used to live here now come from a SlidePreset, so a carousel
// template can pick its own look. The "onceaday" preset reproduces the original
// layout exactly.
// ─────────────────────────────────────────────────────────────────────────────
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getSlidePreset, type SlidePreset } from "./slidePresets";

export const SLIDE_WIDTH = 1440;

/**
 * librsvg resolves fonts through fontconfig, which only looks at system
 * directories — it ignores `@font-face`, embedded or not (verified). Pointing
 * FONTCONFIG_FILE at a config that lists the repo's own font directory is what
 * makes the render identical on every machine.
 */
function bootstrapFontconfig(): void {
  if (process.env.FONTCONFIG_FILE) return;

  const fontDir = join(process.cwd(), "public", "fonts");
  const confDir = join(tmpdir(), "heliosgen-fontconfig");
  const confFile = join(confDir, "fonts.conf");

  mkdirSync(confDir, { recursive: true });
  writeFileSync(confFile, `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${fontDir}</dir>
  <cachedir>${join(confDir, "cache")}</cachedir>
</fontconfig>
`, "utf8");

  process.env.FONTCONFIG_FILE = confFile;
}

bootstrapFontconfig();

/** Width of one line, measured with the same font file the SVG will be drawn in. */
async function measure(text: string, size: number, bold: boolean, preset: SlidePreset): Promise<number> {
  if (!text) return 0;
  const meta = await sharp({
    text: {
      text,
      font: `${preset.fontFamily} ${bold ? "Bold " : ""}${size}`,
      fontfile: join(process.cwd(), "public", "fonts", preset.fontFile),
      rgba: true,
    },
  }).metadata();
  return meta.width ?? 0;
}

/** Greedy word wrap — the same rule as the Pillow original. */
async function wrap(
  text: string,
  size: number,
  bold: boolean,
  maxWidth: number,
  preset: SlidePreset,
): Promise<string[]> {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (await measure(candidate, size, bold, preset) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type SlideText = {
  title: string;
  subtitle?: string;
  /** Opening slide: title only, centred, sitting lower on the image. */
  hook?: boolean;
};

/**
 * Builds the text layer and reports the band it occupies, so the caller knows
 * where an asset (logo, badge, screenshot) can be dropped clear of it.
 *
 * Lines are wrapped before anything is positioned, because a bottom-anchored
 * preset needs the height of the whole block to know where it starts.
 */
export async function buildTextLayer(
  text: SlideText,
  height: number,
  preset: SlidePreset = getSlidePreset(),
): Promise<{ svg: string; textTop: number; textBottom: number }> {
  const titleStyle = `font-family:'${preset.fontFamily}';font-weight:700;font-size:${preset.titleSize}px;fill:${preset.fill};stroke:${preset.strokeColor};stroke-width:${preset.titleStroke}px;paint-order:stroke;`;
  const subStyle = `font-family:'${preset.fontFamily}';font-weight:400;font-size:${preset.subSize}px;fill:${preset.fill};stroke:${preset.strokeColor};stroke-width:${preset.subStroke}px;paint-order:stroke;`;

  // The opening slide is always centred, whatever the preset does elsewhere.
  const centred = text.hook || preset.align === "center";
  const wrapWidth = text.hook
    ? Math.round(SLIDE_WIDTH * preset.hookWidthRatio)
    : Math.round(SLIDE_WIDTH * preset.textWidthRatio) - preset.margin;

  const titleLines = await wrap(text.title, preset.titleSize, true, wrapWidth, preset);
  const subLines = !text.hook && text.subtitle
    ? await wrap(text.subtitle, preset.subSize, false, wrapWidth, preset)
    : [];

  const blockHeight =
    titleLines.length * preset.titleLeading +
    (subLines.length ? preset.titleToSubGap + subLines.length * preset.subLeading : 0);

  const ratio = text.hook ? preset.hookTopRatio : preset.titleTopRatio;
  const anchored = Math.round(height * ratio);
  const textTop = preset.anchor === "bottom" ? anchored - blockHeight : anchored;

  const parts: string[] = [];
  let y = textTop;

  const emit = async (line: string, size: number, bold: boolean, style: string, leading: number) => {
    const x = centred
      ? Math.round((SLIDE_WIDTH - (await measure(line, size, bold, preset))) / 2)
      : preset.margin;
    parts.push(`<text x="${x}" y="${y + size}" style="${style}">${escapeXml(line)}</text>`);
    y += leading;
  };

  for (const line of titleLines) await emit(line, preset.titleSize, true, titleStyle, preset.titleLeading);
  if (subLines.length) {
    y += preset.titleToSubGap;
    for (const line of subLines) await emit(line, preset.subSize, false, subStyle, preset.subLeading);
  }

  return {
    svg: `<svg width="${SLIDE_WIDTH}" height="${height}" xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`,
    textTop,
    textBottom: y,
  };
}

/**
 * Composes one slide: image resized to the carousel width, text layer on top,
 * and an optional asset (App Store badge, logo, screenshot) clear of the text —
 * below it, or above it when the preset anchors the text to the bottom.
 */
export async function composeSlide(opts: {
  image: Buffer;
  text: SlideText;
  asset?: Buffer;
  preset?: SlidePreset;
}): Promise<Buffer> {
  const preset = opts.preset ?? getSlidePreset();
  const base = await sharp(opts.image).resize(SLIDE_WIDTH).toBuffer();
  const height = (await sharp(base).metadata()).height ?? 0;

  const { svg, textTop, textBottom } = await buildTextLayer(opts.text, height, preset);
  const layers: sharp.OverlayOptions[] = [{ input: Buffer.from(svg), top: 0, left: 0 }];

  if (opts.asset) {
    const asset = await sharp(opts.asset).resize(preset.assetWidth).png().toBuffer();
    const assetHeight = (await sharp(asset).metadata()).height ?? 0;
    const top = preset.anchor === "bottom"
      ? textTop - preset.assetGap - preset.assetOffset.y - assetHeight
      : textBottom + preset.assetGap + preset.assetOffset.y;
    const left = preset.align === "center"
      ? Math.round((SLIDE_WIDTH - preset.assetWidth) / 2)
      : preset.margin + preset.assetOffset.x;
    // Skip it rather than letting sharp throw when the text ran long.
    if (top >= 0 && top + assetHeight <= height) {
      layers.push({ input: asset, top, left });
    }
  }

  return sharp(base).composite(layers).jpeg({ quality: 95 }).toBuffer();
}
