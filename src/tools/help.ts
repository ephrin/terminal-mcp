import { z } from "zod";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const guidesDir = join(__dirname, "..", "guides");

const TOPICS = [
  "overview",
  "dev-layout",
  "test-runner",
  "agent-spawner",
  "command-pipeline",
  "patterns",
] as const;

function loadGuide(topic: string): string {
  const filePath = join(guidesDir, `${topic}.md`);
  return readFileSync(filePath, "utf-8");
}

export function registerHelp(server: McpServer): void {
  server.tool(
    "help",
    "Get usage guides for common terminal-mcp patterns",
    {
      topic: z
        .enum(TOPICS)
        .default("overview")
        .describe("Guide topic"),
    },
    async (args) => {
      try {
        const content = loadGuide(args.topic);
        return {
          content: [{ type: "text", text: content }],
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text", text: `Error loading guide: ${msg}` }],
          isError: true,
        };
      }
    },
  );
}
