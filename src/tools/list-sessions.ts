import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

export function registerListSessions(server: McpServer): void {
  server.tool(
    "list_sessions",
    "List all windows, tabs, and sessions in iTerm2",
    {},
    async () => {
      try {
        const tree = await bridge.listAll();
        return {
          content: [{ type: "text", text: JSON.stringify(tree, null, 2) }],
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
