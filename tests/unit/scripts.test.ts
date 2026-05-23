import { describe, it, expect } from "vitest";
import * as scripts from "../../src/iterm/scripts.js";

describe("scripts", () => {
  describe("withSession", () => {
    it("wraps action in session-finder loop with tell s", () => {
      const result = scripts.withSession("abc-123", "close");
      expect(result).toContain('unique id of s is "abc-123"');
      expect(result).toContain("repeat with w in windows");
      expect(result).toContain("repeat with t in tabs of w");
      expect(result).toContain("repeat with s in sessions of t");
      expect(result).toContain("tell s");
      expect(result).toContain("close");
      expect(result).toContain('error "Session not found: abc-123"');
    });

    it("escapes session ID with special chars", () => {
      const result = scripts.withSession('id"with"quotes', "close");
      expect(result).toContain('unique id of s is "id\\"with\\"quotes"');
    });
  });

  describe("buildCreateWindow", () => {
    it("creates window with default profile", () => {
      const result = scripts.buildCreateWindow();
      expect(result).toContain("create window with default profile");
      expect(result).not.toContain("command");
    });

    it("creates window with command", () => {
      const result = scripts.buildCreateWindow({ command: "top" });
      expect(result).toContain(
        'create window with default profile command "top"',
      );
    });

    it("escapes command with quotes", () => {
      const result = scripts.buildCreateWindow({
        command: 'echo "hello"',
      });
      expect(result).toContain('command "echo \\"hello\\""');
    });
  });

  describe("buildCreateTab", () => {
    it("creates tab in specified window", () => {
      const result = scripts.buildCreateTab(12345);
      expect(result).toContain("window id 12345");
      expect(result).toContain("create tab with default profile");
    });
  });

  describe("buildSplitSession", () => {
    it("splits vertically", () => {
      const result = scripts.buildSplitSession("uuid-1", "vertical");
      expect(result).toContain("split vertically with default profile");
      expect(result).toContain('unique id of s is "uuid-1"');
    });

    it("splits horizontally", () => {
      const result = scripts.buildSplitSession("uuid-1", "horizontal");
      expect(result).toContain("split horizontally with default profile");
    });
  });

  describe("buildWriteText", () => {
    it("writes text with newline", () => {
      const result = scripts.buildWriteText("uuid-1", "hello", true);
      expect(result).toContain('write text "hello"');
      expect(result).not.toContain("without newline");
    });

    it("writes text without newline", () => {
      const result = scripts.buildWriteText("uuid-1", "hello", false);
      expect(result).toContain('write text "hello" without newline');
    });

    it("escapes special characters in text", () => {
      const result = scripts.buildWriteText("uuid-1", 'say "hi"', true);
      expect(result).toContain('write text "say \\"hi\\""');
    });
  });

  describe("buildWriteControl", () => {
    it("sends ASCII character 3 for Ctrl+C", () => {
      const result = scripts.buildWriteControl("uuid-1", 3);
      expect(result).toContain("write text (ASCII character 3)");
    });
  });

  describe("buildGetContents", () => {
    it("gets contents of session", () => {
      const result = scripts.buildGetContents("uuid-1");
      expect(result).toContain("return contents");
      expect(result).toContain('unique id of s is "uuid-1"');
    });
  });

  describe("buildListAll", () => {
    it("produces tree enumeration script", () => {
      const result = scripts.buildListAll();
      expect(result).toContain("repeat with w in windows");
      expect(result).toContain("SESSION:");
      expect(result).toContain("unique id");
    });
  });

  describe("buildSelectSession", () => {
    it("selects the session", () => {
      const result = scripts.buildSelectSession("uuid-1");
      expect(result).toContain("select");
    });
  });

  describe("buildCloseSession", () => {
    it("closes the session", () => {
      const result = scripts.buildCloseSession("uuid-1");
      expect(result).toContain("close");
    });
  });

  describe("buildSetName", () => {
    it("sets session name", () => {
      const result = scripts.buildSetName("uuid-1", "Server");
      expect(result).toContain('set name to "Server"');
    });

    it("escapes name with quotes", () => {
      const result = scripts.buildSetName("uuid-1", 'My "App"');
      expect(result).toContain('set name to "My \\"App\\""');
    });
  });

  describe("buildGetFrontWindowId", () => {
    it("returns front window id script", () => {
      const result = scripts.buildGetFrontWindowId();
      expect(result).toContain("id of current window");
    });
  });

  describe("buildGetVariable", () => {
    it("wraps variable read in session lookup with try/on error fallback", () => {
      const result = scripts.buildGetVariable("uuid-1", "user.mcpDone_x");
      expect(result).toContain('unique id of s is "uuid-1"');
      expect(result).toContain('variable named "user.mcpDone_x"');
      expect(result).toContain("try");
      expect(result).toContain("on error");
    });

    it("escapes variable names with quotes", () => {
      const result = scripts.buildGetVariable("uuid-1", 'name"with"quote');
      expect(result).toContain('variable named "name\\"with\\"quote"');
    });
  });
});
