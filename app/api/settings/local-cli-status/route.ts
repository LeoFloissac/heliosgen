import { NextResponse } from "next/server";
import { isLocalCliInstalled, localCliBinary } from "@/lib/localCli";

/**
 * The local CLIs have no per-user credentials to save from the browser — they run
 * on whatever `claude` / `codex` session is logged in on this host. This just
 * reports whether each binary is reachable, for the Settings status badges.
 */
export async function GET() {
  const [claude, codex] = await Promise.all([
    isLocalCliInstalled("claude-cli"),
    isLocalCliInstalled("codex-cli"),
  ]);
  return NextResponse.json({
    claude: { installed: claude, binary: localCliBinary("claude-cli") },
    codex:  { installed: codex,  binary: localCliBinary("codex-cli")  },
  });
}
