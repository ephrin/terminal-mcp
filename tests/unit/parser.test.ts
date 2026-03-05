import { describe, it, expect } from "vitest";
import {
  parseSessionInfo,
  parseWindowTree,
  parseContents,
} from "../../src/iterm/parser.js";

describe("parseSessionInfo", () => {
  it("parses valid pipe-delimited string", () => {
    const result = parseSessionInfo(
      "uuid-1|12345|1|/dev/ttys007|80|24|zsh|Default",
    );
    expect(result).toEqual({
      session_id: "uuid-1",
      window_id: 12345,
      tab_index: 1,
      tty: "/dev/ttys007",
      columns: 80,
      rows: 24,
      name: "zsh",
      profile_name: "Default",
    });
  });

  it("handles missing optional fields", () => {
    const result = parseSessionInfo("uuid-1|12345|1|/dev/ttys007|80|24||");
    expect(result.name).toBeUndefined();
    expect(result.profile_name).toBeUndefined();
  });

  it("trims whitespace", () => {
    const result = parseSessionInfo(
      "  uuid-1|12345|1|/dev/ttys007|80|24|zsh|Default  \n",
    );
    expect(result.session_id).toBe("uuid-1");
  });

  it("throws on invalid format", () => {
    expect(() => parseSessionInfo("invalid")).toThrow("Invalid session info");
  });

  it("throws on empty string", () => {
    expect(() => parseSessionInfo("")).toThrow("Invalid session info");
  });
});

describe("parseWindowTree", () => {
  it("parses multi-session output", () => {
    const raw = [
      "SESSION:uuid-1|100|1|/dev/ttys000|80|24|zsh",
      "SESSION:uuid-2|100|1|/dev/ttys001|40|24|vim",
      "SESSION:uuid-3|100|2|/dev/ttys002|80|24|zsh",
    ].join("\\n");

    const result = parseWindowTree(raw);
    expect(result.windows).toHaveLength(1);
    expect(result.windows[0].window_id).toBe(100);
    expect(result.windows[0].tabs).toHaveLength(2);
    expect(result.windows[0].tabs[0].sessions).toHaveLength(2);
    expect(result.windows[0].tabs[1].sessions).toHaveLength(1);
  });

  it("handles multiple windows", () => {
    const raw = [
      "SESSION:uuid-1|100|1|/dev/ttys000|80|24|zsh",
      "SESSION:uuid-2|200|1|/dev/ttys001|80|24|zsh",
    ].join("\\n");

    const result = parseWindowTree(raw);
    expect(result.windows).toHaveLength(2);
  });

  it("returns empty tree for empty input", () => {
    const result = parseWindowTree("");
    expect(result.windows).toHaveLength(0);
  });

  it("skips malformed lines", () => {
    const raw = ["garbage", "SESSION:uuid-1|100|1|/dev/ttys000|80|24|zsh"].join(
      "\\n",
    );
    const result = parseWindowTree(raw);
    expect(result.windows).toHaveLength(1);
  });
});

describe("parseContents", () => {
  it("trims trailing whitespace", () => {
    expect(parseContents("hello world   \n\n")).toBe("hello world");
  });

  it("preserves leading content", () => {
    expect(parseContents("  hello")).toBe("  hello");
  });

  it("handles empty string", () => {
    expect(parseContents("")).toBe("");
  });
});
