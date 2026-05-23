import { escapeAppleScript } from "./escape.js";

// Used inside `tell s` context — properties resolve against the session
const SESSION_INFO_FIELDS = `(unique id) & "|" & wid & "|" & tabIdx & "|" & (tty) & "|" & (columns) & "|" & (rows) & "|" & (name) & "|" & (profile name)`;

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
          tell s
${actionBlock
  .split("\n")
  .map((line) => "            " + line)
  .join("\n")}
          end tell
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
  set wid to id of newWindow
  tell current session of current tab of newWindow
    return (unique id) & "|" & wid & "|1|" & (tty) & "|" & (columns) & "|" & (rows) & "|" & (name) & "|" & (profile name)
  end tell
end tell`;
}

export function buildCreateTab(windowId: number): string {
  return `tell application "iTerm2"
  set targetWindow to window id ${windowId}
  tell targetWindow
    set newTab to (create tab with default profile)
    set wid to ${windowId}
    set tabIdx to count of tabs of targetWindow
    tell current session of newTab
      return (unique id) & "|" & wid & "|" & tabIdx & "|" & (tty) & "|" & (columns) & "|" & (rows) & "|" & (name) & "|" & (profile name)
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
return (unique id of newSession) & "|" & wid & "|" & tabIdx & "|" & (tty of newSession) & "|" & (columns of newSession) & "|" & (rows of newSession) & "|" & (name of newSession) & "|" & (profile name of newSession)`,
  );
}

export function buildWriteText(
  sessionId: string,
  text: string,
  newline: boolean,
): string {
  const escaped = escapeAppleScript(text);
  const suffix = newline ? "" : " without newline";
  return withSession(sessionId, `write text "${escaped}"${suffix}\nreturn ""`);
}

export function buildWriteControl(
  sessionId: string,
  asciiCode: number,
): string {
  return withSession(
    sessionId,
    `write text (ASCII character ${asciiCode})\nreturn ""`,
  );
}

export function buildGetContents(sessionId: string): string {
  return withSession(sessionId, "return contents");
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
        tell s
          set line_ to "SESSION:" & (unique id) & "|" & wid & "|" & tabIdx & "|" & (tty) & "|" & (columns) & "|" & (rows) & "|" & (name)
        end tell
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
  return withSession(sessionId, "select\nreturn \"\"");
}

export function buildCloseSession(sessionId: string): string {
  return withSession(sessionId, "close\nreturn \"\"");
}

export function buildSetName(sessionId: string, name: string): string {
  const escaped = escapeAppleScript(name);
  return withSession(sessionId, `set name to "${escaped}"\nreturn ""`);
}

export function buildGetFrontWindowId(): string {
  return `tell application "iTerm2"
  return id of current window
end tell`;
}

export function buildGetVariable(sessionId: string, name: string): string {
  const escapedName = escapeAppleScript(name);
  return withSession(
    sessionId,
    `try
  return variable named "${escapedName}"
on error
  return ""
end try`,
  );
}
