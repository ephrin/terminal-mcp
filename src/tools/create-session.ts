import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";
import { SessionNotFoundError } from "../iterm/errors.js";

export function registerCreateSession(server: McpServer): void {
  server.tool(
    "create_session",
    "Create a new terminal session (window, tab, or split pane) in iTerm2",
    {
      mode: z.enum(["window", "tab", "split"]).describe("Session creation mode"),
      direction: z
        .enum(["vertical", "horizontal"])
        .optional()
        .describe("Split direction (required for split mode)"),
      target_session_id: z
        .string()
        .optional()
        .describe("Session to split or window to add tab to"),
      command: z.string().optional().describe("Initial command to execute"),
      name: z.string().optional().describe("Display name for the session"),
      working_directory: z
        .string()
        .optional()
        .describe("Directory to cd into after creation"),
      focus: z
        .boolean()
        .optional()
        .describe("Bring the new session to the foreground after creation"),
    },
    async (args) => {
      try {
        let session;

        if (args.mode === "window") {
          session = await bridge.createWindow(
            args.command ? { command: args.command } : undefined,
          );
        } else if (args.mode === "tab") {
          let windowId: number;
          if (args.target_session_id) {
            const info = await bridge.getSessionInfo(args.target_session_id);
            windowId = info.window_id;
          } else {
            windowId = await bridge.getFrontWindowId();
          }
          session = await bridge.createTab(windowId);
        } else if (args.mode === "split") {
          if (!args.direction) {
            return {
              content: [
                {
                  type: "text",
                  text: "Error: direction is required for split mode",
                },
              ],
              isError: true,
            };
          }
          if (!args.target_session_id) {
            return {
              content: [
                {
                  type: "text",
                  text: "Error: target_session_id is required for split mode",
                },
              ],
              isError: true,
            };
          }
          session = await bridge.splitSession(
            args.target_session_id,
            args.direction,
          );
        } else {
          return {
            content: [{ type: "text", text: "Error: invalid mode" }],
            isError: true,
          };
        }

        if (args.working_directory) {
          await bridge.writeText(
            session.session_id,
            `cd "${args.working_directory}"`,
            true,
          );
        }

        if (args.name) {
          await bridge.setName(session.session_id, args.name);
        }

        // For tab/split mode, send command via write text (window mode handles it natively)
        if (args.command && args.mode !== "window") {
          await bridge.writeText(session.session_id, args.command, true);
        }

        if (args.focus) {
          await bridge.selectSession(session.session_id);
        }

        return {
          content: [{ type: "text", text: JSON.stringify(session, null, 2) }],
        };
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text", text: `Error: ${msg}` }],
          isError: true,
        };
      }
    },
  );
}
