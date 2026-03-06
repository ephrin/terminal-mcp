import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

export function registerSendText(server: McpServer): void {
  server.tool(
    "send_text",
    "Send text to a session as if typed by the user",
    {
      session_id: z.string().describe("Target session UUID"),
      text: z.string().describe("Text to send"),
      press_enter: z
        .boolean()
        .default(true)
        .describe("Whether to press Enter after text"),
    },
    async (args) => {
      try {
        await bridge.writeText(args.session_id, args.text, args.press_enter);
        return {
          content: [{ type: "text", text: JSON.stringify({ sent: true }) }],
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
