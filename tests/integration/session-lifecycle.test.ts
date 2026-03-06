import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as bridge from "../../src/iterm/bridge.js";
import type { SessionInfo } from "../../src/types.js";

const SKIP = !process.env.ITERM_INTEGRATION;

describe.skipIf(SKIP)("Session Lifecycle", () => {
  let testWindowId: number;
  let windowSession: SessionInfo;

  afterAll(async () => {
    try {
      // Close the test window by closing all its sessions
      const tree = await bridge.listAll();
      for (const win of tree.windows) {
        if (win.window_id === testWindowId) {
          for (const tab of win.tabs) {
            for (const session of tab.sessions) {
              try {
                await bridge.closeSession(session.session_id);
              } catch {
                // ignore cleanup errors
              }
            }
          }
        }
      }
    } catch {
      // ignore cleanup errors
    }
  });

  it("creates a window and returns valid session info", async () => {
    windowSession = await bridge.createWindow();
    testWindowId = windowSession.window_id;

    expect(windowSession.session_id).toBeTruthy();
    expect(windowSession.session_id).toMatch(
      /^[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}$/i,
    );
    expect(windowSession.window_id).toBeTypeOf("number");
    expect(windowSession.tty).toMatch(/^\/dev\/ttys\d+$/);
    expect(windowSession.columns).toBeGreaterThan(0);
    expect(windowSession.rows).toBeGreaterThan(0);
  });

  it("creates a tab in the same window", async () => {
    const tabSession = await bridge.createTab(testWindowId);

    expect(tabSession.session_id).toBeTruthy();
    expect(tabSession.session_id).not.toBe(windowSession.session_id);
    expect(tabSession.window_id).toBe(testWindowId);
  });

  it("splits a session vertically", async () => {
    const splitSession = await bridge.splitSession(
      windowSession.session_id,
      "vertical",
    );

    expect(splitSession.session_id).toBeTruthy();
    expect(splitSession.session_id).not.toBe(windowSession.session_id);
  });

  it("splits a session horizontally", async () => {
    const splitSession = await bridge.splitSession(
      windowSession.session_id,
      "horizontal",
    );

    expect(splitSession.session_id).toBeTruthy();
    expect(splitSession.session_id).not.toBe(windowSession.session_id);
  });

  it("sets session name", async () => {
    // setName succeeds without error (name may be overridden by shell title)
    await bridge.setName(windowSession.session_id, "TestSession");
    // Verify the command completes without error
    const info = await bridge.getSessionInfo(windowSession.session_id);
    expect(info.session_id).toBe(windowSession.session_id);
  });

  it("lists all sessions including test sessions", async () => {
    const tree = await bridge.listAll();
    const testWindow = tree.windows.find(
      (w) => w.window_id === testWindowId,
    );
    expect(testWindow).toBeDefined();

    const allSessions = testWindow!.tabs.flatMap((t) => t.sessions);
    // We created: 1 window session + 1 tab + 2 splits = 4 sessions
    expect(allSessions.length).toBeGreaterThanOrEqual(4);

    const found = allSessions.find(
      (s) => s.session_id === windowSession.session_id,
    );
    expect(found).toBeDefined();
  });

  it("closes a session and verifies removal", async () => {
    const extraSplit = await bridge.splitSession(
      windowSession.session_id,
      "vertical",
    );
    const extraId = extraSplit.session_id;

    // Verify it exists
    const infoBefore = await bridge.getSessionInfo(extraId);
    expect(infoBefore.session_id).toBe(extraId);

    // Close it
    await bridge.closeSession(extraId);
    await new Promise((r) => setTimeout(r, 500));

    // Verify it's gone
    try {
      await bridge.getSessionInfo(extraId);
      expect.fail("Should have thrown SessionNotFoundError");
    } catch (error) {
      expect((error as Error).message).toContain("Session not found");
    }
  });

  it("focuses a session", async () => {
    const result = await bridge.selectSession(windowSession.session_id);
    // selectSession returns void, just verify no error
    expect(result).toBeUndefined();
  });
});
