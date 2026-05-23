import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile, stat, unlink } from "node:fs/promises";
import * as bridge from "../bridge.js";
import { shortId } from "./echo.js";
import type { MarkerStrategy, RunHandle, RunResult } from "./types.js";

interface FileHandle extends RunHandle {
  readonly strategy: "file";
  readonly outPath: string;
  readonly ecPath: string;
  readonly donePath: string;
}

export function paths(id: string): {
  outPath: string;
  ecPath: string;
  donePath: string;
} {
  const dir = tmpdir();
  return {
    outPath: join(dir, `mcp-${id}.out`),
    ecPath: join(dir, `mcp-${id}.ec`),
    donePath: join(dir, `mcp-${id}.done`),
  };
}

export function buildFileCommand(
  command: string,
  outPath: string,
  ecPath: string,
  donePath: string,
): string {
  // The brace group captures cmd's exit status before the pipe; tee streams the
  // output so the user still sees it; the trailing : > donePath signals
  // completion only after tee closes (i.e. command fully done).
  return `{ ${command}; printf %s "$?" > '${ecPath}'; } 2>&1 | tee '${outPath}'; : > '${donePath}'`;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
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

export const fileStrategy: MarkerStrategy = {
  name: "file",

  async start(sessionId, userCommand) {
    const id = shortId();
    const { outPath, ecPath, donePath } = paths(id);
    const wrappedCommand = buildFileCommand(
      userCommand,
      outPath,
      ecPath,
      donePath,
    );
    await bridge.writeText(sessionId, wrappedCommand, true);
    const handle: FileHandle = {
      strategy: "file",
      id,
      sessionId,
      outPath,
      ecPath,
      donePath,
    };
    return { wrappedCommand, handle };
  },

  async poll(handle) {
    const h = handle as FileHandle;
    if (!(await exists(h.donePath))) return null;
    const [output, ecRaw] = await Promise.all([
      readOrEmpty(h.outPath),
      readOrEmpty(h.ecPath),
    ]);
    const trimmed = ecRaw.trim();
    const exit_code = trimmed === "" ? null : Number(trimmed);
    const result: RunResult = {
      output: output.replace(/\s+$/, ""),
      exit_code: Number.isFinite(exit_code) ? exit_code : null,
    };
    return result;
  },

  async partial(handle) {
    const h = handle as FileHandle;
    const out = await readOrEmpty(h.outPath);
    return out.replace(/\s+$/, "");
  },

  async cleanup(handle) {
    const h = handle as FileHandle;
    await Promise.all([
      safeUnlink(h.outPath),
      safeUnlink(h.ecPath),
      safeUnlink(h.donePath),
    ]);
  },
};
