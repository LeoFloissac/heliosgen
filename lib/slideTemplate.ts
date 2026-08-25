// ─────────────────────────────────────────────────────────────────────────────
// SLIDE TEMPLATE — the look of a carousel slide, in one place.
//
// Ported from the Pillow script behind the OnceADay carousels: white text with a
// black outline, laid over the generated image. Text is drawn as SVG (librsvg
// honours `paint-order: stroke`, which is what gives the outline) and composited
// with sharp, the same library r2.ts already uses.
// ─────────────────────────────────────────────────────────────────────────────
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const SLIDE_WIDTH = 1440;

const TEXT_WIDTH_RATIO = 0.70;   // wrapping width for a regular slide
const HOOK_WIDTH_RATIO = 0.68;   // the opening slide gets its own, slightly tighter
const MARGIN = 70;

const TITLE_SIZE = 76, TITLE_STROKE = 8, TITLE_LEADING = 92;
const SUB_SIZE = 46, SUB_STROKE = 6, SUB_LEADING = 60;
const TITLE_TO_SUB_GAP = 18;

const TITLE_TOP_RATIO = 0.14;    // where the first title line sits on a regular slide
const HOOK_TOP_RATIO = 0.30;     // …and on the opening slide

const ASSET_WIDTH = 640;
const ASSET_OFFSET = { x: 95, y: 52 };
const ASSET_GAP = 22;            // below the last line of text

const FONT_FAMILY = "Arimo";     // metric-compatible with Arial, like Liberation Sans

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
async function measure(text: string, size: number, bold: boolean): Promise<number> {
  if (!text) return 0;
  const meta = await sharp({
    text: {
      text,
      font: `${FONT_FAMILY} ${bold ? "Bold " : ""}${size}`,
      fontfile: join(process.cwd(), "public", "fonts", "Arimo-Variable.ttf"),
      rgba: true,
    },
  }).metadata();
  return meta.width ?? 0;
}

/** Greedy word wrap — the same rule as the Pillow original. */
async function wrap(text: string, size: number, bold: boolean, maxWidth: number): Promise<string[]> {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (await measure(candidate, size, bold) <= maxWidth) {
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
 * Builds the text layer and reports where it ends, so the caller knows where an
 * asset (logo, badge, screenshot) can be dropped underneath it.
 */
export async function buildTextLayer(
  text: SlideText,
  height: number,
): Promise<{ svg: string; textBottom: number }> {
  const maxWidth = Math.round(SLIDE_WIDTH * (text.hook ? HOOK_WIDTH_RATIO : TEXT_WIDTH_RATIO)) - MARGIN;
  const parts: string[] = [];

  const titleStyle = `font-family:'${FONT_FAMILY}';font-weight:700;font-size:${TITLE_SIZE}px;fill:#fff;stroke:#000;stroke-width:${TITLE_STROKE}px;paint-order:stroke;`;
  const subStyle = `font-family:'${FONT_FAMILY}';font-weight:400;font-size:${SUB_SIZE}px;fill:#fff;stroke:#000;stroke-width:${SUB_STROKE}px;paint-order:stroke;`;

  let y: number;

  if (text.hook) {
    y = Math.round(height * HOOK_TOP_RATIO);
    for (const line of await wrap(text.title, TITLE_SIZE, true, Math.round(SLIDE_WIDTH * HOOK_WIDTH_RATIO))) {
      const w = await measure(line, TITLE_SIZE, true);
      parts.push(`<text x="${Math.round((SLIDE_WIDTH - w) / 2)}" y="${y + TITLE_SIZE}" style="${titleStyle}">${escapeXml(line)}</text>`);
      y += TITLE_LEADING;
    }
  } else {
    y = Math.round(height * TITLE_TOP_RATIO);
    for (const line of await wrap(text.title, TITLE_SIZE, true, maxWidth)) {
      parts.push(`<text x="${MARGIN}" y="${y + TITLE_SIZE}" style="${titleStyle}">${escapeXml(line)}</text>`);
      y += TITLE_LEADING;
    }
    if (text.subtitle) {
      y += TITLE_TO_SUB_GAP;
      for (const line of await wrap(text.subtitle, SUB_SIZE, false, maxWidth)) {
        parts.push(`<text x="${MARGIN}" y="${y + SUB_SIZE}" style="${subStyle}">${escapeXml(line)}</text>`);
        y += SUB_LEADING;
      }
    }
  }

  return {
    svg: `<svg width="${SLIDE_WIDTH}" height="${height}" xmlns="http://www.w3.org/2000/svg">${parts.join("")}</svg>`,
    textBottom: y,
  };
}

/**
 * Composes one slide: image resized to the carousel width, text layer on top,
 * and an optional asset (App Store badge, logo, screenshot) below the text.
 */
export async function composeSlide(opts: {
  image: Buffer;
  text: SlideText;
  asset?: Buffer;
}): Promise<Buffer> {
  const base = await sharp(opts.image).resize(SLIDE_WIDTH).toBuffer();
  const height = (await sharp(base).metadata()).height ?? 0;

  const { svg, textBottom } = await buildTextLayer(opts.text, height);
  const layers: sharp.OverlayOptions[] = [{ input: Buffer.from(svg), top: 0, left: 0 }];

  if (opts.asset) {
    const asset = await sharp(opts.asset).resize(ASSET_WIDTH).png().toBuffer();
    const top = textBottom + ASSET_GAP + ASSET_OFFSET.y;
    const assetHeight = (await sharp(asset).metadata()).height ?? 0;
    // Skip it rather than letting sharp throw when the text ran long.
    if (top + assetHeight <= height) {
      layers.push({ input: asset, top, left: MARGIN + ASSET_OFFSET.x });
    }
  }

  return sharp(base).composite(layers).jpeg({ quality: 95 }).toBuffer();
}
