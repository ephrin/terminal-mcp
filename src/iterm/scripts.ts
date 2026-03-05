import { escapeAppleScript } from "./escape.js";

const SESSION_INFO_FIELDS = `(unique id of s) & "|" & (id of w) & "|" & tabIdx & "|" & (tty of s) & "|" & (columns of s) & "|" & (rows of s) & "|" & (name of s) & "|" & (profile name of s)`;

/**
 * Wraps an action block in a session-finder loop that locates a session by UUID.
 * Available variables in actionBlock: w (window), t (tab), s (session), wid (window id), tabIdx (tab index).
 */
export function withSession(sessionId: string, actionBlock: string): string {
  const id = escapeAppleScript(sessionId);
  return `tell application "iTerm2"
  repeat with w in windows
    set wid to id of w
    set tabIdx to 0
    repeat with t in tabs of w
      set tabIdx to tabIdx + 1
      repeat with s in sessions of t
        if unique id of s is "${id}" then
${actionBlock
  .split("\n")
  .map((line) => "          " + line)
  .join("\n")}
        end if
      end repeat
    end repeat
  end repeat
  error "Session not found: ${id}"
end tell`;
}

export function buildCreateWindow(opts?: {
  command?: string;
}): string {
  const cmd = opts?.command
    ? ` command "${escapeAppleScript(opts.command)}"`
    : "";
  return `tell application "iTerm2"
  set newWindow to (create window with default profile${cmd})
  tell current session of current tab of newWindow
    set wid to id of newWindow
    set tabIdx to 1
    set s to it
    set w to newWindow
    return ${SESSION_INFO_FIELDS}
  end tell
end tell`;
}

export function buildCreateTab(windowId: number): string {
  return `tell application "iTerm2"
  tell window id ${windowId}
    set newTab to (create tab with default profile)
    tell current session of newTab
      set wid to ${windowId}
      set tabIdx to count of tabs of window id ${windowId}
      set s to it
      set w to window id ${windowId}
      return ${SESSION_INFO_FIELDS}
    end tell
  end tell
end tell`;
}

export function buildSplitSession(
  sessionId: string,
  direction: "vertical" | "horizontal",
): string {
  const splitCmd =
    direction === "vertical"
      ? "split vertically with default profile"
      : "split horizontally with default profile";
  return withSession(
    sessionId,
    `set newSession to (${splitCmd})
tell newSession
  set s to it
  return ${SESSION_INFO_FIELDS}
end tell`,
  );
}

export function buildWriteText(
  sessionId: string,
  text: string,
  newline: boolean,
): string {
  const escaped = escapeAppleScript(text);
  const suffix = newline ? "" : " without newline";
  return withSession(sessionId, `write text "${escaped}"${suffix}`);
}

export function buildWriteControl(
  sessionId: string,
  asciiCode: number,
): string {
  return withSession(
    sessionId,
    `write text (ASCII character ${asciiCode})`,
  );
}

export function buildGetContents(sessionId: string): string {
  return withSession(sessionId, "return contents of s");
}

export function buildGetSessionInfo(sessionId: string): string {
  return withSession(sessionId, `return ${SESSION_INFO_FIELDS}`);
}

export function buildListAll(): string {
  return `tell application "iTerm2"
  set output to ""
  repeat with w in windows
    set wid to id of w
    set tabIdx to 0
    repeat with t in tabs of w
      set tabIdx to tabIdx + 1
      repeat with s in sessions of t
        set line_ to "SESSION:" & (unique id of s) & "|" & wid & "|" & tabIdx & "|" & (tty of s) & "|" & (columns of s) & "|" & (rows of s) & "|" & (name of s)
        if output is "" then
          set output to line_
        else
          set output to output & "\\n" & line_
        end if
      end repeat
    end repeat
  end repeat
  return output
end tell`;
}

export function buildSelectSession(sessionId: string): string {
  return withSession(sessionId, "select s");
}

export function buildCloseSession(sessionId: string): string {
  return withSession(sessionId, "close s");
}

export function buildSetName(sessionId: string, name: string): string {
  const escaped = escapeAppleScript(name);
  return withSession(sessionId, `set name of s to "${escaped}"`);
}

export function buildGetFrontWindowId(): string {
  return `tell application "iTerm2"
  return id of current window
end tell`;
}
