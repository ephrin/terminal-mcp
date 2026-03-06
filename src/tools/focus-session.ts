import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

export function registerFocusSession(server: McpServer): void {
  server.tool(
    "focus_session",
    "Bring a session to the foreground (select its tab and pane)",
    {
      session_id: z.string().describe("Target session UUID"),
    },
    async (args) => {
      try {
        await bridge.selectSession(args.session_id);
        return {
          content: [
            { type: "text", text: JSON.stringify({ focused: true }) },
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
