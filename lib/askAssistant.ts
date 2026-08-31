"use client";
// ─────────────────────────────────────────────────────────────────────────────
// Accumulates the Anthropic-shaped SSE that /api/assistant emits into one reply.
// Shared by every caller that wants a whole answer rather than a live stream.
// ─────────────────────────────────────────────────────────────────────────────

export async function askAssistant(opts: {
  systemPrompt: string;
  message: string;
  model?: string;
  signal?: AbortSignal;
}): Promise<string> {
  const res = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model ?? "claude-cli",
      systemPrompt: opts.systemPrompt,
      messages: [{ role: "user", content: opts.message }],
    }),
    signal: opts.signal,
  });
  if (!res.ok) {
    throw new Error((await res.json().catch(() => ({}))).error ?? `Assistant failed (${res.status})`);
  }
  if (!res.body) throw new Error("Assistant returned no stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload);
        reply += parsed.delta?.text ?? parsed.choices?.[0]?.delta?.content ?? "";
      } catch { /* skip malformed SSE */ }
    }
  }
  return reply;
}
