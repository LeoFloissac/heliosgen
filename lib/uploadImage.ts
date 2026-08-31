"use client";
import { createClient } from "./supabase/client";

/**
 * Uploads one image to R2 and returns its CDN URL. Deduplication happens
 * server-side in uploadBuffer, so the same file uploaded twice costs nothing.
 */
export async function uploadImage(file: File): Promise<string> {
  const { data: { session } } = await createClient().auth.getSession();
  const headers: Record<string, string> = { "Content-Type": file.type || "image/jpeg" };
  if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

  const res = await fetch("/api/upload-asset", {
    method: "POST",
    headers,
    body: await file.arrayBuffer(),
  });
  const json = (await res.json()) as { cdnUrl?: string; error?: string };
  if (!res.ok || !json.cdnUrl) throw new Error(json.error ?? `Upload failed (${res.status})`);
  return json.cdnUrl;
}
