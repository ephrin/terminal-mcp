import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { pickStrategyForSession } from "../iterm/strategies/index.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function registerRunCommand(server: McpServer): void {
  server.tool(
    "run_command",
    "Execute a command in a session and return its output. Blocks until completion or timeout. Use marker_strategy to control how completion is detected: 'auto' (recommended) picks the cleanest reliable option for the session — iTerm2 → 'file', but if the session foregrounds a remote shell (ssh, docker exec, kubectl exec, mosh, ...) 'auto' falls back to 'echo' because local-fs tmp paths don't cross the session boundary; 'echo' adds a small visible sentinel to scrollback; 'file' uses /tmp files (clean scrollback, returns exit code, local-only); 'user_var' uses iTerm OSC 1337 user variables (zero-noise, returns exit code, local-only, requires AppleScript user-var support).",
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
      marker_strategy: z
        .enum(["auto", "echo", "file", "user_var"])
        .default("auto")
        .describe(
          "How completion is detected. Switch off 'auto' if a strategy interferes with the command's own output. Pass 'echo' explicitly for remote shells if auto-detect misses.",
        ),
    },
    async (args) => {
      let strategy;
      let warning: string | undefined;
      try {
        const picked = await pickStrategyForSession(
          args.session_id,
          args.marker_strategy,
        );
        strategy = picked.strategy;
        warning = picked.warning;
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text", text: `Error: ${msg}` }],
          isError: true,
        };
      }

      let handle;
      try {
        const started = await strategy.start(args.session_id, args.command);
        handle = started.handle;
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text", text: `Error: ${msg}` }],
          isError: true,
        };
      }

      try {
        const startTime = Date.now();
        while (Date.now() - startTime < args.timeout_ms) {
          await sleep(args.poll_interval_ms);
          const result = await strategy.poll(handle);
          if (result) {
            await strategy.cleanup(handle);
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    output: result.output,
                    exit_code: result.exit_code,
                    completed: true,
                    timed_out: false,
                    strategy: strategy.name,
                    ...(warning ? { warning } : {}),
                  }),
                },
              ],
            };
          }
        }

        const partial = await strategy.partial(handle);
        await strategy.cleanup(handle);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                output: partial,
                exit_code: null,
                completed: false,
                timed_out: true,
                strategy: strategy.name,
                ...(warning ? { warning } : {}),
              }),
            },
          ],
        };
      } catch (error) {
        await strategy.cleanup(handle).catch(() => {});
        const msg = error instanceof Error ? error.message : "Unknown error";
        return {
          content: [{ type: "text", text: `Error: ${msg}` }],
          isError: true,
        };
      }
    },
  );
}
