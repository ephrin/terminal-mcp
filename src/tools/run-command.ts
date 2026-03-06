import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as bridge from "../iterm/bridge.js";
import {
  generateMarker,
  buildMarkedCommand,
  containsMarker,
  extractOutput,
} from "../iterm/marker.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function registerRunCommand(server: McpServer): void {
  server.tool(
    "run_command",
    "Execute a command in a session and return its output. Blocks until completion or timeout.",
    {
      session_id: z.string().describe("Target session UUID"),
      command: z.string().describe("Shell command to execute"),
      timeout_ms: z
        .number()
        .default(30000)
        .describe("Maximum wait time in milliseconds"),
      poll_interval_ms: z
        .number()
        .default(500)
        .describe("How often to check for completion"),
    },
    async (args) => {
      try {
        const marker = generateMarker();
        const markedCmd = buildMarkedCommand(args.command, marker);

        // Capture contents before running the command
        const contentsBefore = await bridge.getContents(args.session_id);

        // Send the marked command
        await bridge.writeText(args.session_id, markedCmd, true);

        // Poll for completion
        const startTime = Date.now();
        while (Date.now() - startTime < args.timeout_ms) {
          await sleep(args.poll_interval_ms);

          const current = await bridge.getContents(args.session_id);

          if (containsMarker(current, marker)) {
            const output = extractOutput(
              contentsBefore,
              current,
              marker,
              markedCmd,
            );
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    output,
                    completed: true,
                    timed_out: false,
                  }),
                },
              ],
            };
          }
        }

        // Timed out — get partial output
        const finalContents = await bridge.getContents(args.session_id);
        const partialOutput = extractOutput(
          contentsBefore,
          finalContents,
          marker,
          markedCmd,
        );

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                output: partialOutput,
                completed: false,
                timed_out: true,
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
