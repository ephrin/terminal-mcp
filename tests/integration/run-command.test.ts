import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as bridge from "../../src/iterm/bridge.js";
import {
  generateMarker,
  buildMarkedCommand,
  containsMarker,
  extractOutput,
} from "../../src/iterm/marker.js";
import type { SessionInfo } from "../../src/types.js";

const SKIP = !process.env.ITERM_INTEGRATION;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runCommand(
  sessionId: string,
  command: string,
  timeoutMs = 10000,
  pollIntervalMs = 300,
): Promise<{ output: string; completed: boolean; timed_out: boolean }> {
  const marker = generateMarker();
  const markedCmd = buildMarkedCommand(command, marker);
  const contentsBefore = await bridge.getContents(sessionId);

  await bridge.writeText(sessionId, markedCmd, true);

  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    await sleep(pollIntervalMs);
    const current = await bridge.getContents(sessionId);
    if (containsMarker(current, marker)) {
      const output = extractOutput(contentsBefore, current, marker, markedCmd);
      return { output, completed: true, timed_out: false };
    }
  }

  const finalContents = await bridge.getContents(sessionId);
  const partialOutput = extractOutput(
    contentsBefore,
    finalContents,
    marker,
    markedCmd,
  );
  return { output: partialOutput, completed: false, timed_out: true };
}

describe.skipIf(SKIP)("run_command", () => {
  let session: SessionInfo;

  beforeAll(async () => {
    session = await bridge.createWindow();
    await sleep(1000); // Wait for shell
  });

  afterAll(async () => {
    try {
      await bridge.closeSession(session.session_id);
    } catch {
      // ignore
    }
  });

  it("runs a simple echo and returns output", async () => {
    const result = await runCommand(session.session_id, "echo HELLO_RUN_CMD");
    expect(result.completed).toBe(true);
    expect(result.timed_out).toBe(false);
    expect(result.output).toContain("HELLO_RUN_CMD");
  });

  it("captures multi-line output", async () => {
    const result = await runCommand(
      session.session_id,
      "echo LINE1 && echo LINE2 && echo LINE3",
    );
    expect(result.completed).toBe(true);
    expect(result.output).toContain("LINE1");
    expect(result.output).toContain("LINE2");
    expect(result.output).toContain("LINE3");
  });

  it("waits for a command that takes time", async () => {
    const result = await runCommand(
      session.session_id,
      "sleep 1 && echo DELAYED_DONE",
    );
    expect(result.completed).toBe(true);
    expect(result.output).toContain("DELAYED_DONE");
  });

  it("times out for long-running commands", async () => {
    const result = await runCommand(
      session.session_id,
      "sleep 999",
      2000,
      500,
    );
    expect(result.completed).toBe(false);
    expect(result.timed_out).toBe(true);

    // Clean up: send Ctrl+C
    await bridge.writeControl(session.session_id, 3);
    await sleep(500);
  });

  it("handles sequential commands without marker collision", async () => {
    const r1 = await runCommand(session.session_id, "echo SEQ_A");
    const r2 = await runCommand(session.session_id, "echo SEQ_B");

    expect(r1.output).toContain("SEQ_A");
    expect(r1.output).not.toContain("SEQ_B");
    expect(r2.output).toContain("SEQ_B");
  });
});
