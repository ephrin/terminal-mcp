import { randomUUID } from "node:crypto";
import * as bridge from "../bridge.js";
import type { MarkerStrategy, RunHandle, RunResult } from "./types.js";

interface EchoHandle extends RunHandle {
  readonly strategy: "echo";
  readonly marker: string;
  readonly markedCommand: string;
  readonly contentsBefore: string;
}

export function shortId(): string {
  return randomUUID().replace(/-/g, "").slice(0, 8);
}

export function buildMarker(id: string): string {
  return `__MCP_${id}__`;
}

export function buildMarkedCommand(command: string, marker: string): string {
  return `${command} 2>&1; echo '${marker}'`;
}

/**
 * Find the index of the line that IS the marker (allowing iTerm's trailing
 * space padding), scanning from the end. Returns -1 if no such line exists.
 *
 * Why not `lines[i].includes(marker)`: the wrapped command itself contains
 * `echo 'MARKER'`, so the command-echo line always includes the marker
 * substring. Using `.includes` here makes poll think the command is done as
 * soon as the command is *typed*, which yields empty output if the real
 * marker echo hasn't fired yet (observed live with `for … sleep 0.1; done`).
 * The actual marker output is `echo`'s own line — just the marker followed
 * by a newline — so equality-after-trim is the correct test.
 */
export function findMarkerLineIdx(lines: string[], marker: string): number {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].trim() === marker) return i;
  }
  return -1;
}

export function containsMarkerLine(contents: string, marker: string): boolean {
  return findMarkerLineIdx(contents.split("\n"), marker) !== -1;
}

export function extractEchoOutput(
  contentsBefore: string,
  contentsAfter: string,
  marker: string,
  markedCommand: string,
): string {
  const lines = contentsAfter.split("\n");
  const markerIdx = findMarkerLineIdx(lines, marker);
  if (markerIdx === -1) return "";

  const beforeLen = contentsBefore.split("\n").length;

  // Locate the command-echo line by looking for a prefix of the wrapped command
  // somewhere after where "before" content ended.
  const probe = markedCommand.slice(0, Math.min(30, markedCommand.length));
  let cmdIdx = -1;
  for (let i = Math.max(0, beforeLen - 2); i < markerIdx; i++) {
    if (lines[i] && lines[i].includes(probe)) {
      cmdIdx = i;
      break;
    }
  }

  const startIdx = cmdIdx === -1 ? Math.max(0, beforeLen - 1) : cmdIdx + 1;
  return lines.slice(startIdx, markerIdx).join("\n").trim();
}

export const echoStrategy: MarkerStrategy = {
  name: "echo",

  async start(sessionId, userCommand) {
    const id = shortId();
    const marker = buildMarker(id);
    const markedCommand = buildMarkedCommand(userCommand, marker);
    const contentsBefore = await bridge.getContents(sessionId);
    await bridge.writeText(sessionId, markedCommand, true);
    const handle: EchoHandle = {
      strategy: "echo",
      id,
      sessionId,
      marker,
      markedCommand,
      contentsBefore,
    };
    return { wrappedCommand: markedCommand, handle };
  },

  async poll(handle) {
    const h = handle as EchoHandle;
    const current = await bridge.getContents(h.sessionId);
    if (!containsMarkerLine(current, h.marker)) return null;
    const output = extractEchoOutput(
      h.contentsBefore,
      current,
      h.marker,
      h.markedCommand,
    );
    const result: RunResult = { output, exit_code: null };
    return result;
  },

  async partial(handle) {
    const h = handle as EchoHandle;
    const current = await bridge.getContents(h.sessionId);
    return extractEchoOutput(
      h.contentsBefore,
      current,
      h.marker,
      h.markedCommand,
    );
  },

  async cleanup() {
    // Echo strategy keeps no external state.
  },
};
