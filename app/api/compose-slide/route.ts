/**
 * POST /api/compose-slide
 * Body: { imageUrl: string, title: string, subtitle?: string, hook?: boolean,
 *         assetUrl?: string, preset?: string }
 * Burns the carousel text (and an optional brand asset) onto a generated image
 * and uploads the result. Returns: { cdnUrl: string }
 */
import { NextRequest, NextResponse } from "next/server";
import { uploadBuffer } from "@/lib/r2";
import { composeSlide } from "@/lib/slideTemplate";
import { getSlidePreset } from "@/lib/slidePresets";

export const maxDuration = 60;

/** Same-origin paths (guest mode stores under /generated/…) never reach the network. */
async function fetchImage(url: string, req: NextRequest): Promise<Buffer> {
  const absolute = url.startsWith("/") ? new URL(url, req.nextUrl.origin).toString() : url;
  const res = await fetch(absolute);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function POST(req: NextRequest) {
  try {
    const { imageUrl, title, subtitle, hook = false, assetUrl, preset } = (await req.json()) as {
      imageUrl?: string;
      title?: string;
      subtitle?: string;
      hook?: boolean;
      assetUrl?: string;
      preset?: string;
    };

    if (!imageUrl) return NextResponse.json({ error: "imageUrl is required" }, { status: 400 });
    if (!title?.trim()) return NextResponse.json({ error: "title is required" }, { status: 400 });

    const [image, asset] = await Promise.all([
      fetchImage(imageUrl, req),
      assetUrl ? fetchImage(assetUrl, req) : Promise.resolve(undefined),
    ]);

    const slide = await composeSlide({
      image,
      asset,
      text: { title: title.trim(), subtitle: subtitle?.trim() || undefined, hook },
      preset: getSlidePreset(preset),
    });

    const cdnUrl = await uploadBuffer(slide, "image/jpeg", "slides");
    return NextResponse.json({ cdnUrl });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[compose-slide]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
