// ─────────────────────────────────────────────────────────────────────────────
// LOCAL CLI — drives the `claude` and `codex` CLIs installed on this machine so
// the Assistant can run on your own subscriptions instead of Kie.ai credits.
//
// Like the codex-imagegen backend in /api/generate, this spawns processes on the
// host and uses whatever session those CLIs are logged into — a single shared
// identity, not a per-user key. Meant for local / self-hosted single-user setups.
// Both run without tool access (`--tools ""` / `--sandbox read-only`) and from a
// temp cwd, so they can't read or write the project they're serving.
// ─────────────────────────────────────────────────────────────────────────────
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

export const LOCAL_CLI_MODELS = ["claude-cli", "codex-cli"] as const;
export type LocalCliModelId = (typeof LOCAL_CLI_MODELS)[number];

export function isLocalCliModel(model: string): model is LocalCliModelId {
  return (LOCAL_CLI_MODELS as readonly string[]).includes(model);
}

const BINARIES: Record<LocalCliModelId, string> = {
  "claude-cli": process.env.CLAUDE_CLI_PATH || "claude",
  "codex-cli":  process.env.CODEX_CLI_PATH  || "codex",
};

export function localCliBinary(model: LocalCliModelId): string {
  return BINARIES[model];
}

/** `<bin> --version` — backs the Settings badge and the fail-fast check on send. */
export function isLocalCliInstalled(model: LocalCliModelId): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(BINARIES[model], ["--version"], { cwd: tmpdir() });
    proc.on("error", () => resolve(false));
    proc.on("close", (code) => resolve(code === 0));
  });
}

function buildArgs(model: LocalCliModelId, systemPrompt: string): string[] {
  if (model === "claude-cli") {
    return [
      "--print",
      "--tools", "",                    // text-only assistant — no file or shell access
      "--no-session-persistence",
      "--output-format", "stream-json",
      "--include-partial-messages",     // token-level deltas instead of whole messages
      "--verbose",                      // required alongside --output-format stream-json
      ...(systemPrompt ? ["--system-prompt", systemPrompt] : []),
      ...(process.env.CLAUDE_CLI_MODEL ? ["--model", process.env.CLAUDE_CLI_MODEL] : []),
    ];
  }
  return [
    "exec",
    "--json",
    "--sandbox", "read-only",
    "--skip-git-repo-check",
    "--ephemeral",                      // don't leave a session file behind per prompt
    ...(process.env.CODEX_CLI_MODEL ? ["--model", process.env.CODEX_CLI_MODEL] : []),
    "-",                                // read the prompt from stdin
  ];
}

/**
 * Pulls the assistant text (or the failure) out of one JSONL line.
 *
 * `claude --output-format stream-json` wraps raw Anthropic SSE events:
 *   {"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"…"}}}
 * and closes with a {"type":"result"} line carrying `is_error` — the process still
 * exits 0 on an API failure, so that flag is the only signal.
 *
 * `codex exec --json` emits thread.started / turn.* / item.* events. Assistant text
 * arrives as an item of type "agent_message" whose `text` is the message *so far*,
 * so `sent` tracks what has already been forwarded. Its `error` events are mostly
 * transient ("Reconnecting… 2/5"), so they come back as a `note` and only surface
 * if the turn ends up producing no text at all.
 */
function extractText(
  model: LocalCliModelId,
  line: string,
  sent: { text: string },
): { text: string; error?: string; note?: string } {
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(line); } catch { return { text: "" }; }

  if (model === "claude-cli") {
    const event = parsed.event as { type?: string; delta?: { type?: string; text?: string } } | undefined;
    if (parsed.type === "stream_event" && event?.type === "content_block_delta" && event.delta?.type === "text_delta") {
      return { text: event.delta.text ?? "" };
    }
    if (parsed.type === "result" && parsed.is_error) {
      return { text: "", error: typeof parsed.result === "string" ? parsed.result : "claude CLI returned an error" };
    }
    return { text: "" };
  }

  const item = parsed.item as { type?: string; text?: string; message?: string } | undefined;
  if ((parsed.type === "item.updated" || parsed.type === "item.completed") && item?.type === "agent_message") {
    const text = item.text ?? "";
    if (text.length <= sent.text.length) return { text: "" };
    const delta = text.slice(sent.text.length);
    sent.text = text;
    return { text: delta };
  }
  if (parsed.type === "turn.failed") {
    const error = parsed.error as { message?: string } | undefined;
    return { text: "", error: error?.message ?? "codex CLI returned an error" };
  }
  if (parsed.type === "error" && typeof parsed.message === "string") {
    return { text: "", note: parsed.message };
  }
  if (parsed.type === "item.completed" && item?.type === "error" && item.message) {
    return { text: "", note: item.message };
  }
  return { text: "" };
}

/** Streams the CLI's answer as text chunks. Throws on spawn / CLI failure. */
export async function* runLocalCli(opts: {
  model: LocalCliModelId;
  systemPrompt: string;
  prompt: string;
}): AsyncGenerator<string> {
  const bin = BINARIES[opts.model];
  // Only claude takes a --system-prompt flag; codex exec gets it inline instead.
  const supportsSystemPromptFlag = opts.model === "claude-cli";
  const systemPrompt = supportsSystemPromptFlag ? opts.systemPrompt : "";
  const stdin = supportsSystemPromptFlag || !opts.systemPrompt
    ? opts.prompt
    : `${opts.systemPrompt}\n\n---\n\n${opts.prompt}`;

  const proc = spawn(bin, buildArgs(opts.model, systemPrompt), { cwd: tmpdir() });

  // "error" fires instead of "close" when the binary isn't on PATH; whichever
  // lands first tells us how the process ended.
  const closed = new Promise<{ code: number; spawnError?: string }>((resolve) => {
    proc.on("error", (e) => resolve({ code: -1, spawnError: e.message }));
    proc.on("close", (c) => resolve({ code: c ?? -1 }));
  });

  let stderr = "";
  proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });

  proc.stdin.on("error", () => { /* CLI exited before reading stdin — `closed` explains why */ });
  proc.stdin.end(stdin);

  const sent = { text: "" };
  let cliError: string | null = null;
  let lastNote: string | null = null;
  let emitted = false;
  let buf = "";

  try {
    try {
      for await (const chunk of proc.stdout) {
        buf += (chunk as Buffer).toString();
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const { text, error, note } = extractText(opts.model, line.trim(), sent);
          if (error) { cliError = error; break; }
          if (note) lastNote = note;
          if (text) { emitted = true; yield text; }
        }
        if (cliError) break;
      }
      if (!cliError) {
        const { text, error, note } = extractText(opts.model, buf.trim(), sent);
        if (error) cliError = error;
        else if (note) lastNote = note;
        else if (text) { emitted = true; yield text; }
      }
    } catch { /* stdout torn down (e.g. spawn failure) — `closed` explains why */ }

    const { code, spawnError } = await closed;
    if (spawnError) throw new Error(`${bin} could not be started (${spawnError}) — is it installed and on PATH?`);
    if (cliError) throw new Error(cliError);
    if (code !== 0) throw new Error(`${bin} exited with code ${code}: ${stderr.trim().slice(0, 500) || "no stderr output"}`);
    // Exited cleanly but said nothing — the last non-fatal notice is the best clue.
    if (!emitted && lastNote) throw new Error(lastNote);
  } finally {
    // No-op once the process has exited; stops it when the browser disconnects
    // mid-answer and the consumer closes this generator early.
    proc.kill();
  }
}
