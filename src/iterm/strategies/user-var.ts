import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile, unlink } from "node:fs/promises";
import * as bridge from "../bridge.js";
import { shortId } from "./echo.js";
import type { MarkerStrategy, RunHandle, RunResult } from "./types.js";

interface UserVarHandle extends RunHandle {
  readonly strategy: "user_var";
  readonly varName: string;
  readonly outPath: string;
  readonly ecPath: string;
}

export function buildVarName(id: string): string {
  return `mcpDone_${id}`;
}

export function outPathFor(id: string): string {
  return join(tmpdir(), `mcp-${id}.out`);
}

export function ecPathFor(id: string): string {
  return join(tmpdir(), `mcp-${id}.ec`);
}

export function buildUserVarCommand(
  command: string,
  outPath: string,
  ecPath: string,
  varName: string,
): string {
  // Capture cmd's exit status to a file *inside* the subshell — the brace
  // group is the LHS of a pipe, so any shell variable set there is gone
  // outside. base64 reads the exit code back via stdin, then we emit an iTerm
  // OSC 1337 SetUserVar so AppleScript can read it via `variable named
  // "user.<name>"` without polluting scrollback.
  return `{ ${command}; printf %s "$?" > '${ecPath}'; } 2>&1 | tee '${outPath}'; printf '\\033]1337;SetUserVar=${varName}=%s\\007' "$(base64 < '${ecPath}')"`;
}

async function readOrEmpty(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return "";
  }
}

async function safeUnlink(path: string): Promise<void> {
  try {
    await unlink(path);
  } catch {
    // ignore
  }
}

function decodeExitCode(b64: string): number | null {
  if (!b64) return null;
  try {
    const decoded = Buffer.from(b64, "base64").toString("utf8").trim();
    if (decoded === "") return null;
    const n = Number(decoded);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export const userVarStrategy: MarkerStrategy = {
  name: "user_var",

  async start(sessionId, userCommand) {
    const id = shortId();
    const varName = buildVarName(id);
    const outPath = outPathFor(id);
    const ecPath = ecPathFor(id);
    const wrappedCommand = buildUserVarCommand(
      userCommand,
      outPath,
      ecPath,
      varName,
    );
    await bridge.writeText(sessionId, wrappedCommand, true);
    const handle: UserVarHandle = {
      strategy: "user_var",
      id,
      sessionId,
      varName,
      outPath,
      ecPath,
    };
    return { wrappedCommand, handle };
  },

  async poll(handle) {
    const h = handle as UserVarHandle;
    const raw = await bridge.getVariable(h.sessionId, `user.${h.varName}`);
    if (!raw) return null;
    const exit_code = decodeExitCode(raw);
    const output = (await readOrEmpty(h.outPath)).replace(/\s+$/, "");
    return { output, exit_code };
  },

  async partial(handle) {
    const h = handle as UserVarHandle;
    const out = await readOrEmpty(h.outPath);
    return out.replace(/\s+$/, "");
  },

  async cleanup(handle) {
    const h = handle as UserVarHandle;
    await Promise.all([safeUnlink(h.outPath), safeUnlink(h.ecPath)]);
    // No way to clear an iTerm user-var; the per-call unique varName makes
    // collisions across calls a non-issue.
  },
};
