import { describe, it, expect } from "vitest";
import { escapeAppleScript } from "../../src/iterm/escape.js";

describe("escapeAppleScript", () => {
  it("returns empty string unchanged", () => {
    expect(escapeAppleScript("")).toBe("");
  });

  it("returns plain text unchanged", () => {
    expect(escapeAppleScript("hello world")).toBe("hello world");
  });

  it("escapes double quotes", () => {
    expect(escapeAppleScript('say "hello"')).toBe('say \\"hello\\"');
  });

  it("escapes backslashes", () => {
    expect(escapeAppleScript("path\\to\\file")).toBe("path\\\\to\\\\file");
  });

  it("escapes backslashes before quotes", () => {
    expect(escapeAppleScript('\\"test')).toBe('\\\\\\"test');
  });

  it("escapes newlines", () => {
    expect(escapeAppleScript("line1\nline2")).toBe("line1\\nline2");
  });

  it("escapes carriage returns", () => {
    expect(escapeAppleScript("line1\rline2")).toBe("line1\\rline2");
  });

  it("escapes tabs", () => {
    expect(escapeAppleScript("col1\tcol2")).toBe("col1\\tcol2");
  });

  it("handles mixed special characters", () => {
    expect(escapeAppleScript('say "hi\\there"\n')).toBe(
      'say \\"hi\\\\there\\"\\n',
    );
  });
});
