import { randomUUID } from "node:crypto";

export function generateMarker(): string {
  return `___MCP_${randomUUID().replace(/-/g, "")}___`;
}

export function buildMarkedCommand(command: string, marker: string): string {
  return `${command} 2>&1; echo '${marker}'`;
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
  const lines = contentsAfter.split("\n");

  // Find the marker line
  // Search from end — the command echo line also contains the marker text
  let markerIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].includes(marker)) {
      markerIdx = i;
      break;
    }
  }
  if (markerIdx === -1) return "";

  // Find the command echo line (the line where the marked command was sent)
  // Walk backwards from marker to find where the command was echoed
  const beforeLines = contentsBefore.split("\n");
  const beforeLen = beforeLines.length;

  // Find the first line after the "before" content that contains our command
  // The command echo usually appears right after the existing content
  let cmdIdx = -1;
  for (let i = Math.max(0, beforeLen - 2); i < markerIdx; i++) {
    if (lines[i] && lines[i].includes(markedCommand.slice(0, 30))) {
      cmdIdx = i;
      break;
    }
  }

  // Extract lines between command echo and marker (exclusive of both)
  const startIdx = cmdIdx === -1 ? Math.max(0, beforeLen - 1) : cmdIdx + 1;
  const outputLines = lines.slice(startIdx, markerIdx);

  return outputLines.join("\n").trim();
}
