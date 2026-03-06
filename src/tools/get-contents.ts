import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

export function registerGetContents(server: McpServer): void {
  server.tool(
    "get_contents",
    "Read the current visible text and scrollback from a session",
    {
      session_id: z.string().describe("Target session UUID"),
      lines: z
        .number()
        .optional()
        .describe("Number of lines from the end to return"),
    },
    async (args) => {
      try {
        let contents = await bridge.getContents(args.session_id);
        const allLines = contents.split("\n");

        if (args.lines !== undefined) {
          const lastN = allLines.slice(-args.lines);
          contents = lastN.join("\n");
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                contents,
                line_count: allLines.length,
              }),
            },
          ],
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text", text: `Error: ${msg}` }],
          isError: true,
        };
      }
    },
  );
}
