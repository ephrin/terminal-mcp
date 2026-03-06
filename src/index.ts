#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { registerCreateSession } from "./tools/create-session.js";
import { registerCloseSession } from "./tools/close-session.js";
import { registerListSessions } from "./tools/list-sessions.js";
import { registerGetSession } from "./tools/get-session.js";
import { registerFocusSession } from "./tools/focus-session.js";
import { registerSendText } from "./tools/send-text.js";
import { registerSendControl } from "./tools/send-control.js";
import { registerGetContents } from "./tools/get-contents.js";

const server = new McpServer({
  name: "terminal-mcp",
  version: "0.1.0",
});

// --- Tier 1: Session Lifecycle ---

registerCreateSession(server);
registerCloseSession(server);

// --- Tier 2: Text I/O ---

registerSendText(server);
registerSendControl(server);
registerGetContents(server);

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
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

// --- Tier 3: Session Info ---

registerListSessions(server);
registerGetSession(server);
registerFocusSession(server);

// --- Tier 4: Help ---

server.tool(
  "help",
  "Get usage guides for common terminal-mcp patterns",
  {
    topic: z
      .enum([
        "overview",
        "dev-layout",
        "test-runner",
        "agent-spawner",
        "command-pipeline",
        "patterns",
      ])
      .default("overview")
      .describe("Guide topic"),
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

// --- Start server ---

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("terminal-mcp server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
