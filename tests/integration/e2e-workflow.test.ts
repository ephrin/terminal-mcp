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

describe.skipIf(SKIP)("E2E Workflow", () => {
  let mainSession: SessionInfo;
  let tabSession: SessionInfo;
  let splitSession: SessionInfo;
  const sessionsToClean: string[] = [];

  beforeAll(async () => {
    mainSession = await bridge.createWindow();
    sessionsToClean.push(mainSession.session_id);
    await sleep(1000);
  });

  afterAll(async () => {
    for (const id of sessionsToClean.reverse()) {
      try {
        await bridge.closeSession(id);
      } catch {
        // ignore
      }
    }
  });

  it("step 1: creates tab in same window", async () => {
    const info = await bridge.getSessionInfo(mainSession.session_id);
    tabSession = await bridge.createTab(info.window_id);
    sessionsToClean.push(tabSession.session_id);
    await sleep(500);

    expect(tabSession.session_id).toBeTruthy();
    expect(tabSession.session_id).not.toBe(mainSession.session_id);
  });

  it("step 2: splits pane vertically", async () => {
    splitSession = await bridge.splitSession(
      mainSession.session_id,
      "vertical",
    );
    sessionsToClean.push(splitSession.session_id);
    await sleep(500);

    expect(splitSession.session_id).toBeTruthy();
  });

  it("step 3: list shows all sessions in tree", async () => {
    const tree = await bridge.listAll();
    const allSessionIds = tree.windows.flatMap((w) =>
      w.tabs.flatMap((t) => t.sessions.map((s) => s.session_id)),
    );

    expect(allSessionIds).toContain(mainSession.session_id);
    expect(allSessionIds).toContain(tabSession.session_id);
    expect(allSessionIds).toContain(splitSession.session_id);
  });

  it("step 4: runs commands in each pane", async () => {
    const r1 = await runCommand(mainSession.session_id, "echo MAIN_PANE");
    const r2 = await runCommand(tabSession.session_id, "echo TAB_PANE");
    const r3 = await runCommand(splitSession.session_id, "echo SPLIT_PANE");

    expect(r1.completed).toBe(true);
    expect(r1.output).toContain("MAIN_PANE");

    expect(r2.completed).toBe(true);
    expect(r2.output).toContain("TAB_PANE");

    expect(r3.completed).toBe(true);
    expect(r3.output).toContain("SPLIT_PANE");
  });

  it("step 5: send_text + send_control interrupt", async () => {
    await bridge.writeText(mainSession.session_id, "sleep 999", true);
    await sleep(500);

    await bridge.writeControl(mainSession.session_id, 3); // Ctrl+C
    await sleep(500);

    const contents = await bridge.getContents(mainSession.session_id);
    expect(contents).toContain("^C");
  });

  it("step 6: focus and get session metadata", async () => {
    await bridge.selectSession(tabSession.session_id);
    await sleep(300);

    const info = await bridge.getSessionInfo(tabSession.session_id);
    expect(info.session_id).toBe(tabSession.session_id);
    expect(info.columns).toBeGreaterThan(0);
    expect(info.rows).toBeGreaterThan(0);
  });

  it("step 7: close sessions and verify removal", async () => {
    await bridge.closeSession(splitSession.session_id);
    sessionsToClean.splice(sessionsToClean.indexOf(splitSession.session_id), 1);
    await sleep(300);

    const tree = await bridge.listAll();
    const allSessionIds = tree.windows.flatMap((w) =>
      w.tabs.flatMap((t) => t.sessions.map((s) => s.session_id)),
    );

    expect(allSessionIds).not.toContain(splitSession.session_id);
    expect(allSessionIds).toContain(mainSession.session_id);
    expect(allSessionIds).toContain(tabSession.session_id);
  });
});
