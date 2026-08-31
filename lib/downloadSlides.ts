"use client";
// ─────────────────────────────────────────────────────────────────────────────
// Downloads a carousel's composed slides as one zip, numbered in slide order
// and wrapped in a folder so unzipping doesn't scatter files.
//
// Numbering follows the slide's position in the carousel, not its position in
// the download: if slide 3 hasn't been composed yet you get 1, 2, 4, 5 — a gap
// you can see, rather than a silent renumbering that hides it.
// ─────────────────────────────────────────────────────────────────────────────
import type { Node } from "@xyflow/react";
import { makeZip, type ZipEntry } from "./makeZip";
import type { NodeData } from "./store";

/** "Slide #3" → 3. The template labels them; a hand-added node may not. */
function labelOrder(node: Node<NodeData>): number | null {
  const match = /#\s*(\d+)/.exec((node.data.label as string) ?? "");
  return match ? Number(match[1]) : null;
}

/** Slide order: the label's number when there is one, left-to-right otherwise. */
export function orderedSlideNodes(nodes: Node<NodeData>[]): Node<NodeData>[] {
  return nodes
    .filter((n) => n.type === "slideNode")
    .sort((a, b) => {
      const [na, nb] = [labelOrder(a), labelOrder(b)];
      if (na !== null && nb !== null) return na - nb;
      return a.position.x - b.position.x || a.position.y - b.position.y;
    });
}

/** How many slides are composed and ready — drives the button's enabled state. */
export function composedSlideCount(nodes: Node<NodeData>[]): number {
  return orderedSlideNodes(nodes).filter((n) => n.data.slideUrl).length;
}

const slugify = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "carrousel";

export async function downloadSlides(
  nodes: Node<NodeData>[],
  spaceName: string,
): Promise<{ downloaded: number; missing: number }> {
  const slides = orderedSlideNodes(nodes);
  const folder = slugify(spaceName);
  const pad = String(slides.length).length;

  const wanted = slides
    .map((node, i) => ({ url: node.data.slideUrl as string | undefined, position: i + 1 }))
    .filter((s): s is { url: string; position: number } => !!s.url);

  if (wanted.length === 0) return { downloaded: 0, missing: slides.length };

  const entries: ZipEntry[] = await Promise.all(
    wanted.map(async ({ url, position }) => {
      const name = `${folder}/slide_${String(position).padStart(pad, "0")}.jpg`;
      const res = await fetch(`/api/download?url=${encodeURIComponent(url)}&filename=${name}`);
      if (!res.ok) throw new Error(`Slide ${position} : téléchargement impossible (${res.status})`);
      return { name, data: new Uint8Array(await res.arrayBuffer()) };
    }),
  );

  const objUrl = URL.createObjectURL(makeZip(entries));
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = `${folder}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objUrl);

  return { downloaded: entries.length, missing: slides.length - entries.length };
}
