import { describe, it, expect } from "vitest";
import { execFile } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverPath = join(__dirname, "..", "..", "dist", "index.js");

function sendJsonRpc(
  method: string,
  params: Record<string, unknown> = {},
  id = 1,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = execFile("node", [serverPath], { timeout: 5000 }, (error, stdout, stderr) => {
      // Server exits when stdin closes, which is expected
      resolve({ stdout, stderr });
    });

    // Send initialize first, then our request
    const initMsg = JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test", version: "0.0.1" },
      },
    });

    const reqMsg = JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params,
    });

    child.stdin!.write(initMsg + "\n");
    child.stdin!.write(reqMsg + "\n");

    // Close stdin after a brief delay to let messages process
    setTimeout(() => {
      child.stdin!.end();
    }, 500);
  });
}

function parseResponses(stdout: string): unknown[] {
  return stdout
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

describe("MCP Protocol", () => {
  it("tools/list returns all 10 tools", async () => {
    const { stdout } = await sendJsonRpc("tools/list");
    const responses = parseResponses(stdout);

    // Find the response for id=1 (our tools/list request)
    const toolsResponse = responses.find(
      (r: any) => r.id === 1,
    ) as any;

    expect(toolsResponse).toBeDefined();
    expect(toolsResponse.result).toBeDefined();

    const toolNames = toolsResponse.result.tools.map(
      (t: any) => t.name,
    );
    expect(toolNames).toContain("create_session");
    expect(toolNames).toContain("close_session");
    expect(toolNames).toContain("list_sessions");
    expect(toolNames).toContain("get_session");
    expect(toolNames).toContain("focus_session");
    expect(toolNames).toContain("send_text");
    expect(toolNames).toContain("send_control");
    expect(toolNames).toContain("get_contents");
    expect(toolNames).toContain("run_command");
    expect(toolNames).toContain("help");
    expect(toolNames).toHaveLength(10);
  });

  it("tools/call help returns guide content", async () => {
    const { stdout } = await sendJsonRpc("tools/call", {
      name: "help",
      arguments: { topic: "overview" },
    });
    const responses = parseResponses(stdout);

    const helpResponse = responses.find((r: any) => r.id === 1) as any;
    expect(helpResponse).toBeDefined();
    expect(helpResponse.result).toBeDefined();
    expect(helpResponse.result.content[0].text).toContain("terminal-mcp");
    expect(helpResponse.result.content[0].text).toContain("create_session");
  });
});
