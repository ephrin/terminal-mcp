import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";

const CONTROL_MAP: Record<string, number> = {
  c: 3,
  d: 4,
  z: 26,
  l: 12,
  "\\": 28,
};

export function registerSendControl(server: McpServer): void {
  server.tool(
    "send_control",
    "Send a control character to a session (Ctrl+C, Ctrl+D, etc.)",
    {
      session_id: z.string().describe("Target session UUID"),
      character: z
        .enum(["c", "d", "z", "l", "\\"])
        .describe("Control character name"),
    },
    async (args) => {
      try {
        const code = CONTROL_MAP[args.character];
        await bridge.writeControl(args.session_id, code);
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
