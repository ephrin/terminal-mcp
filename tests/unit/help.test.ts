import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const guidesDir = join(__dirname, "..", "..", "src", "guides");

const TOPICS = [
  "overview",
  "dev-layout",
  "test-runner",
  "agent-spawner",
  "command-pipeline",
  "patterns",
];

describe("help guides", () => {
  for (const topic of TOPICS) {
    it(`guide "${topic}" exists and is non-empty`, () => {
      const filePath = join(guidesDir, `${topic}.md`);
      expect(existsSync(filePath)).toBe(true);
      const content = readFileSync(filePath, "utf-8");
      expect(content.length).toBeGreaterThan(50);
    });
  }

  it("overview guide contains tool list", () => {
    const content = readFileSync(join(guidesDir, "overview.md"), "utf-8");
    expect(content).toContain("create_session");
    expect(content).toContain("run_command");
    expect(content).toContain("send_text");
    expect(content).toContain("get_contents");
  });

  it("all guide files start with a markdown heading", () => {
    for (const topic of TOPICS) {
      const content = readFileSync(join(guidesDir, `${topic}.md`), "utf-8");
      expect(content.startsWith("#")).toBe(true);
    }
  });
});
