import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

export function registerGetSession(server: McpServer): void {
  server.tool(
    "get_session",
    "Get detailed info about a specific session",
    {
      session_id: z.string().describe("Target session UUID"),
    },
    async (args) => {
      try {
        const info = await bridge.getSessionInfo(args.session_id);
        return {
          content: [{ type: "text", text: JSON.stringify(info, null, 2) }],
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
