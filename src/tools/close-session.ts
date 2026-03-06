import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

export function registerCloseSession(server: McpServer): void {
  server.tool(
    "close_session",
    "Close a terminal session",
    {
      session_id: z.string().describe("UUID of the session to close"),
    },
    async (args) => {
      try {
        await bridge.closeSession(args.session_id);
        return {
          content: [{ type: "text", text: JSON.stringify({ closed: true }) }],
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
