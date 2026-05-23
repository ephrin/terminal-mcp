import * as bridge from "../bridge.js";
import { getForegroundProcess, isRemoteShell } from "../process.js";
import { echoStrategy } from "./echo.js";
import { fileStrategy } from "./file.js";
import { userVarStrategy } from "./user-var.js";
import type { MarkerStrategy, MarkerStrategyName } from "./types.js";

export type { MarkerStrategy, MarkerStrategyName, RunHandle, RunResult } from "./types.js";

export type MarkerStrategyChoice = "auto" | MarkerStrategyName;

// `file` is the default for `auto`: it captures exit codes via temp files and
// keeps scrollback clean, and unlike `user_var` it doesn't depend on iTerm
// AppleScript's user-variable lookup (which has been observed to silently
// return empty in some setups). Callers can still opt into `user_var`
// explicitly when they prefer to avoid /tmp altogether.
export const ITERM2_DEFAULT: MarkerStrategyName = "file";

// Fallback when `auto` detects the session is foregrounding a remote shell
// (ssh, docker exec, kubectl exec, ...). The file/user_var strategies wrap the
// user's command with references to local-fs tmp paths; those paths don't
// exist on the remote side, so completion is never signaled locally. The echo
// strategy writes its sentinel into the tty stream itself, which crosses the
// boundary cleanly at the cost of a small visible marker.
export const REMOTE_FALLBACK: MarkerStrategyName = "echo";

const REGISTRY: Record<MarkerStrategyName, MarkerStrategy> = {
  echo: echoStrategy,
  file: fileStrategy,
  user_var: userVarStrategy,
};

export function resolveStrategy(choice: MarkerStrategyChoice): MarkerStrategy {
  const name: MarkerStrategyName = choice === "auto" ? ITERM2_DEFAULT : choice;
  return REGISTRY[name];
}

export interface PickResult {
  strategy: MarkerStrategy;
  warning?: string;
}

export interface PickOptions {
  // Override the foreground-process probe (used by tests).
  probe?: (sessionId: string) => Promise<string | null>;
}

async function defaultProbe(sessionId: string): Promise<string | null> {
  try {
    const info = await bridge.getSessionInfo(sessionId);
    return await getForegroundProcess(info.tty);
  } catch {
    return null;
  }
}

/**
 * Pick a marker strategy for a specific session. Identical to
 * `resolveStrategy` for explicit choices, but for `auto` it also checks the
 * foreground process: if a remote shell is detected, it falls back to `echo`
 * (the only strategy whose sentinel reliably crosses the session boundary)
 * and surfaces a warning so the caller can override on subsequent calls.
 */
export async function pickStrategyForSession(
  sessionId: string,
  choice: MarkerStrategyChoice,
  options: PickOptions = {},
): Promise<PickResult> {
  if (choice !== "auto") {
    return { strategy: REGISTRY[choice] };
  }

  const probe = options.probe ?? defaultProbe;
  const comm = await probe(sessionId);

  if (isRemoteShell(comm)) {
    return {
      strategy: REGISTRY[REMOTE_FALLBACK],
      warning: `Foreground process '${comm}' looks like a remote shell; the 'file' strategy's local-fs tmp paths won't exist across the session boundary. Falling back to 'echo'. Pass marker_strategy explicitly to override.`,
    };
  }

  return { strategy: REGISTRY[ITERM2_DEFAULT] };
}

export { echoStrategy, fileStrategy, userVarStrategy };
