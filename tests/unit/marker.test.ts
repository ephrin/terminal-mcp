import { describe, it, expect } from "vitest";
import {
  generateMarker,
  buildMarkedCommand,
  containsMarker,
  extractOutput,
} from "../../src/iterm/marker.js";

describe("marker", () => {
  describe("generateMarker", () => {
    it("returns a marker matching expected format", () => {
      const marker = generateMarker();
      expect(marker).toMatch(/^___MCP_[a-f0-9]{32}___$/);
    });

    it("generates unique markers", () => {
      const m1 = generateMarker();
      const m2 = generateMarker();
      expect(m1).not.toBe(m2);
    });
  });

  describe("buildMarkedCommand", () => {
    it("wraps command with stderr redirect and marker echo", () => {
      const result = buildMarkedCommand("ls /usr", "___MCP_abc___");
      expect(result).toBe("ls /usr 2>&1; echo '___MCP_abc___'");
    });
  });

  describe("containsMarker", () => {
    it("returns true when marker is present", () => {
      expect(
        containsMarker("some output\n___MCP_abc___\nprompt", "___MCP_abc___"),
      ).toBe(true);
    });

    it("returns false when marker is absent", () => {
      expect(containsMarker("some output\nprompt", "___MCP_abc___")).toBe(
        false,
      );
    });
  });

  describe("extractOutput", () => {
    it("extracts output between command and marker", () => {
      const before = "prompt $ ";
      const after = [
        "prompt $ ls /usr 2>&1; echo '___MCP_abc___'",
        "bin",
        "lib",
        "local",
        "___MCP_abc___",
        "prompt $ ",
      ].join("\n");

      const output = extractOutput(
        before,
        after,
        "___MCP_abc___",
        "ls /usr 2>&1; echo '___MCP_abc___'",
      );
      expect(output).toContain("bin");
      expect(output).toContain("lib");
      expect(output).toContain("local");
      expect(output).not.toContain("___MCP_abc___");
    });

    it("returns empty string for command with no output", () => {
      const before = "prompt $ ";
      const after = [
        "prompt $ true 2>&1; echo '___MCP_abc___'",
        "___MCP_abc___",
        "prompt $ ",
      ].join("\n");

      const output = extractOutput(
        before,
        after,
        "___MCP_abc___",
        "true 2>&1; echo '___MCP_abc___'",
      );
      expect(output).toBe("");
    });

    it("handles multi-line output", () => {
      const before = "prompt $ ";
      const after = [
        "prompt $ echo -e 'a\\nb\\nc' 2>&1; echo '___MCP_abc___'",
        "a",
        "b",
        "c",
        "___MCP_abc___",
        "prompt $ ",
      ].join("\n");

      const output = extractOutput(
        before,
        after,
        "___MCP_abc___",
        "echo -e 'a\\nb\\nc' 2>&1; echo '___MCP_abc___'",
      );
      expect(output).toContain("a");
      expect(output).toContain("b");
      expect(output).toContain("c");
    });

    it("returns empty when marker not found", () => {
      const output = extractOutput(
        "before",
        "after without marker",
        "___MCP_abc___",
        "cmd",
      );
      expect(output).toBe("");
    });
  });
});
