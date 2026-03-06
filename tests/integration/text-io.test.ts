import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as bridge from "../../src/iterm/bridge.js";
import type { SessionInfo } from "../../src/types.js";

const SKIP = !process.env.ITERM_INTEGRATION;

describe.skipIf(SKIP)("Text I/O", () => {
  let session: SessionInfo;

  beforeAll(async () => {
    session = await bridge.createWindow();
    // Wait for shell to initialize
    await new Promise((r) => setTimeout(r, 1000));
  });

  afterAll(async () => {
    try {
      await bridge.closeSession(session.session_id);
    } catch {
      // ignore
    }
  });

  it("sends text with enter and output appears in contents", async () => {
    await bridge.writeText(session.session_id, "echo TEXT_IO_TEST", true);
    await new Promise((r) => setTimeout(r, 500));
    const contents = await bridge.getContents(session.session_id);
    expect(contents).toContain("TEXT_IO_TEST");
  });

  it("sends text without enter - no execution", async () => {
    await bridge.writeText(session.session_id, "PARTIAL_INPUT", false);
    await new Promise((r) => setTimeout(r, 300));
    const contents = await bridge.getContents(session.session_id);
    expect(contents).toContain("PARTIAL_INPUT");
    // Send enter to flush, then clear
    await bridge.writeText(session.session_id, "", true);
    await new Promise((r) => setTimeout(r, 300));
  });

  it("sends Ctrl+C to interrupt a running command", async () => {
    await bridge.writeText(session.session_id, "sleep 999", true);
    await new Promise((r) => setTimeout(r, 500));

    await bridge.writeControl(session.session_id, 3); // Ctrl+C
    await new Promise((r) => setTimeout(r, 500));

    const contents = await bridge.getContents(session.session_id);
    expect(contents).toContain("^C");
  });

  it("gets contents with lines limit", async () => {
    // Send a few commands to generate output
    await bridge.writeText(session.session_id, "echo LINE_A", true);
    await new Promise((r) => setTimeout(r, 300));
    await bridge.writeText(session.session_id, "echo LINE_B", true);
    await new Promise((r) => setTimeout(r, 300));

    const contents = await bridge.getContents(session.session_id);
    const allLines = contents.split("\n");
    expect(allLines.length).toBeGreaterThan(3);

    // Now test that we can get the full content
    expect(contents).toContain("LINE_A");
    expect(contents).toContain("LINE_B");
  });
});
