#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "terminal-mcp",
  version: "0.1.0",
});

// --- Tier 1: Session Lifecycle ---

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
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

server.tool(
  "close_session",
  "Close a terminal session",
  {
    session_id: z.string().describe("UUID of the session to close"),
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

// --- Tier 2: Text I/O ---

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
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

server.tool(
  "send_control",
  "Send a control character to a session (Ctrl+C, Ctrl+D, etc.)",
  {
    session_id: z.string().describe("Target session UUID"),
    character: z
      .enum(["c", "d", "z", "l", "\\"])
      .describe("Control character name"),
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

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

server.tool(
  "get_contents",
  "Read the current visible text and scrollback from a session",
  {
    session_id: z.string().describe("Target session UUID"),
    lines: z
      .number()
      .optional()
      .describe("Number of lines from the end to return"),
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

// --- Tier 3: Session Info ---

server.tool(
  "list_sessions",
  "List all windows, tabs, and sessions in iTerm2",
  {},
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

server.tool(
  "get_session",
  "Get detailed info about a specific session",
  {
    session_id: z.string().describe("Target session UUID"),
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

server.tool(
  "focus_session",
  "Bring a session to the foreground (select its tab and pane)",
  {
    session_id: z.string().describe("Target session UUID"),
  },
  async () => {
    return { content: [{ type: "text", text: "Not implemented" }] };
  },
);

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
