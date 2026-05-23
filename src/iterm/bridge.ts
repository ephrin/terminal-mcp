import { execFile } from "node:child_process";
import { AppleScriptError, SessionNotFoundError } from "./errors.js";
import * as scripts from "./scripts.js";
import { parseSessionInfo, parseWindowTree, parseContents } from "./parser.js";
import type { SessionInfo, WindowTree } from "../types.js";

const DEFAULT_TIMEOUT = 10000;

export async function execAppleScript(
  script: string,
  timeout = DEFAULT_TIMEOUT,
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "osascript",
      ["-e", script],
      { timeout },
      (error, stdout, stderr) => {
        if (error) {
          const msg = stderr.trim() || error.message;
          if (msg.includes("Session not found:")) {
            const match = msg.match(/Session not found: (.+)/);
            reject(new SessionNotFoundError(match?.[1] ?? "unknown"));
          } else {
            reject(new AppleScriptError(msg, stderr));
          }
          return;
        }
        resolve(stdout.trimEnd());
      },
    );
  });
}

export async function createWindow(opts?: {
  command?: string;
}): Promise<SessionInfo> {
  const script = scripts.buildCreateWindow(opts);
  const raw = await execAppleScript(script);
  return parseSessionInfo(raw);
}

export async function createTab(windowId: number): Promise<SessionInfo> {
  const script = scripts.buildCreateTab(windowId);
  const raw = await execAppleScript(script);
  return parseSessionInfo(raw);
}

export async function splitSession(
  sessionId: string,
  direction: "vertical" | "horizontal",
): Promise<SessionInfo> {
  const script = scripts.buildSplitSession(sessionId, direction);
  const raw = await execAppleScript(script);
  return parseSessionInfo(raw);
}

export async function closeSession(sessionId: string): Promise<void> {
  const script = scripts.buildCloseSession(sessionId);
  await execAppleScript(script);
}

export async function writeText(
  sessionId: string,
  text: string,
  newline: boolean,
): Promise<void> {
  const script = scripts.buildWriteText(sessionId, text, newline);
  await execAppleScript(script);
}

export async function writeControl(
  sessionId: string,
  asciiCode: number,
): Promise<void> {
  const script = scripts.buildWriteControl(sessionId, asciiCode);
  await execAppleScript(script);
}

export async function getContents(sessionId: string): Promise<string> {
  const script = scripts.buildGetContents(sessionId);
  const raw = await execAppleScript(script);
  return parseContents(raw);
}

export async function getSessionInfo(
  sessionId: string,
): Promise<SessionInfo> {
  const script = scripts.buildGetSessionInfo(sessionId);
  const raw = await execAppleScript(script);
  return parseSessionInfo(raw);
}

export async function listAll(): Promise<WindowTree> {
  const script = scripts.buildListAll();
  const raw = await execAppleScript(script);
  return parseWindowTree(raw);
}

export async function selectSession(sessionId: string): Promise<void> {
  const script = scripts.buildSelectSession(sessionId);
  await execAppleScript(script);
}

export async function setName(
  sessionId: string,
  name: string,
): Promise<void> {
  const script = scripts.buildSetName(sessionId, name);
  await execAppleScript(script);
}

export async function getFrontWindowId(): Promise<number> {
  const script = scripts.buildGetFrontWindowId();
  const raw = await execAppleScript(script);
  return parseInt(raw.trim(), 10);
}

export async function getVariable(
  sessionId: string,
  name: string,
): Promise<string> {
  const script = scripts.buildGetVariable(sessionId, name);
  const raw = await execAppleScript(script);
  return raw;
}
