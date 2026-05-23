// Compatibility shim: original module surface, now delegating to the echo
// strategy. Marker strings here are the short form (__MCP_<8hex>__).

import {
  buildMarker,
  buildMarkedCommand as buildMarkedCommandImpl,
  extractEchoOutput,
  shortId,
} from "./strategies/echo.js";

export function generateMarker(): string {
  return buildMarker(shortId());
}

export function buildMarkedCommand(command: string, marker: string): string {
  return buildMarkedCommandImpl(command, marker);
}

export function containsMarker(contents: string, marker: string): boolean {
  return contents.includes(marker);
}

export function extractOutput(
  contentsBefore: string,
  contentsAfter: string,
  marker: string,
  markedCommand: string,
): string {
  return extractEchoOutput(contentsBefore, contentsAfter, marker, markedCommand);
}
