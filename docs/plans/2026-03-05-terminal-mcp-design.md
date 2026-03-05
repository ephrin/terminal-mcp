# terminal-mcp Design Document

## Overview

An MCP server that gives AI agents programmatic control over terminal sessions. Primary backend: iTerm2 on macOS via AppleScript. Designed as composable primitives that agents combine for complex workflows — dev environment setup, parallel test runners, agent spawning.

## iTerm2 AppleScript API — Verified Capabilities

All capabilities below were tested and confirmed working on macOS.

### Object Model

```
Application
  └─ Window (id: integer)
       └─ Tab (position: 1-based index)
            └─ Session (unique id: UUID string)
                 ├─ name: string (tab title display)
                 ├─ tty: string (/dev/ttysNNN)
                 ├─ columns: integer
                 ├─ rows: integer
                 ├─ profile name: string
                 └─ contents: string (visible text + scrollback)
```

### Verified Operations

#### Window Management

| Operation | AppleScript | Returns |
|---|---|---|
| Create window | `create window with default profile` | window reference (has `id`) |
| Create window with command | `create window with default profile command "cmd"` | window reference |
| Close window | `tell window id N to close` | — |
| List windows | `every window` / iterate `windows` | window references |

#### Tab Management

| Operation | AppleScript | Returns |
|---|---|---|
| Create tab | `tell window id N to create tab with default profile` | tab reference |
| Close tab | close all sessions in tab, or `close` the tab's session | — |
| Iterate tabs | `tabs of window id N` | tab references (1-based counter) |

**Note:** Tabs do not have a native `index` property. Use a 1-based counter when iterating.

#### Session (Pane) Management

| Operation | AppleScript | Returns |
|---|---|---|
| Split vertical | `tell session to split vertically with default profile` | new session reference |
| Split horizontal | `tell session to split horizontally with default profile` | new session reference |
| Multi-level split | Split an already-split session | new session reference |
| Get session ID | `unique id of session` | UUID string |
| Get session info | `{name, tty, unique id, columns, rows}` | properties |
| Set session name | `set name to "X"` | — |
| Select/focus session | `select session` (within tab) | — |
| Close session | `tell session to close` | — |

#### Text I/O

| Operation | AppleScript | Notes |
|---|---|---|
| Send text + Enter | `write text "command"` | Executes immediately |
| Send text, no Enter | `write text "partial" without newline` | For building input incrementally |
| Send Ctrl+C | `write text (ASCII character 3)` | Interrupts running command |
| Send any control char | `write text (ASCII character N)` | N = ASCII code |
| Read visible output | `get contents` | Returns full visible text + scrollback |

#### Command Completion Detection

**`is at shell prompt`** — exists but requires iTerm2 Shell Integration to be installed. Cannot be relied upon as a default.

**Sentinel marker pattern (recommended):**
```
write text "user_command 2>&1; echo ___MCP_MARKER_<uuid>___"
-- poll `get contents` until marker appears
-- extract output between command echo and marker
```

This is reliable, requires no user setup, and works with any shell.

#### Full Session Tree Enumeration

```applescript
tell application "iTerm2"
  repeat with w in windows
    set wid to id of w
    set tabIdx to 0
    repeat with t in tabs of w
      set tabIdx to tabIdx + 1
      repeat with s in sessions of t
        -- access: unique id, name, tty, columns, rows of s
      end repeat
    end repeat
  end repeat
end tell
```

### Limitations

- **`is at shell prompt`**: Always returns `false` without shell integration
- **Profile listing**: No `every profile` / `profiles` collection in AppleScript dictionary
- **Tab index**: Tabs lack a native index property; must count during iteration
- **Resize splits**: No AppleScript API for resizing individual split panes
- **Session environment**: Cannot read environment variables of a session

---

## MCP Tools — Core Primitives

### Tier 1: Session Lifecycle

#### `create_session`

Create a new terminal session in a window, tab, or split pane.

**Parameters:**
| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `mode` | enum | yes | — | `"window"`, `"tab"`, or `"split"` |
| `direction` | enum | if split | — | `"vertical"` or `"horizontal"` (split only) |
| `target_session_id` | string | no | current | Session to split (split mode) or window to add tab to |
| `command` | string | no | — | Initial command to execute (window mode only via native API; tab/split via `write text`) |
| `name` | string | no | — | Display name for the session |
| `working_directory` | string | no | — | Directory to `cd` into after creation |

**Returns:**
```json
{
  "session_id": "UUID",
  "window_id": 12345,
  "tab_index": 1,
  "tty": "/dev/ttys007",
  "columns": 80,
  "rows": 24
}
```

**Behavior:**
1. Execute the appropriate AppleScript (`create window`, `create tab`, or `split vertically/horizontally`)
2. If `working_directory` provided, `write text "cd <path>"`
3. If `name` provided, `set name to "<name>"`
4. If `command` provided (and not handled natively), `write text "<command>"`
5. Return session metadata

#### `close_session`

Close a terminal session.

**Parameters:**
| Param | Type | Required | Description |
|---|---|---|---|
| `session_id` | string | yes | UUID of session to close |

**Returns:** `{ "closed": true }`

**Behavior:** Finds the session by UUID across all windows/tabs, sends `close`.

### Tier 2: Text I/O

#### `send_text`

Send text to a session as if typed by the user. Does not wait for completion.

**Parameters:**
| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `session_id` | string | yes | — | Target session UUID |
| `text` | string | yes | — | Text to send |
| `press_enter` | boolean | no | `true` | Whether to press Enter after text |

**Returns:** `{ "sent": true }`

**Behavior:**
- If `press_enter` is true: `write text "<text>"`
- If `press_enter` is false: `write text "<text>" without newline`

#### `send_control`

Send a control character to a session (Ctrl+C, Ctrl+D, etc.).

**Parameters:**
| Param | Type | Required | Description |
|---|---|---|---|
| `session_id` | string | yes | Target session UUID |
| `character` | string | yes | Control character name: `"c"`, `"d"`, `"z"`, `"l"`, `"\\"` |

**Returns:** `{ "sent": true }`

**Behavior:** Maps character name to ASCII code (c=3, d=4, z=26, l=12, \\=28), sends via `write text (ASCII character N)`.

#### `run_command`

Execute a command in a session and return its output. Blocks until completion.

**Parameters:**
| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `session_id` | string | yes | — | Target session UUID |
| `command` | string | yes | — | Shell command to execute |
| `timeout_ms` | number | no | `30000` | Maximum wait time in milliseconds |
| `poll_interval_ms` | number | no | `500` | How often to check for completion |

**Returns:**
```json
{
  "output": "command stdout/stderr text",
  "completed": true,
  "timed_out": false
}
```

**Behavior:**
1. Generate a unique marker: `___MCP_<uuid>___`
2. Capture contents before command (to know where new output starts)
3. Send: `write text "<command> 2>&1; echo <marker>"`
4. Poll `get contents` every `poll_interval_ms`
5. When marker found, extract text between command echo and marker
6. If `timeout_ms` exceeded, return `{ "completed": false, "timed_out": true }` with partial output

#### `get_contents`

Read the current visible text and scrollback from a session.

**Parameters:**
| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `session_id` | string | yes | — | Target session UUID |
| `lines` | number | no | all | Number of lines from the end to return |

**Returns:**
```json
{
  "contents": "full text content",
  "line_count": 42
}
```

**Behavior:** Calls `get contents` on the session. If `lines` specified, returns only the last N lines.

### Tier 3: Session Info

#### `list_sessions`

Enumerate all windows, tabs, and sessions.

**Parameters:** none

**Returns:**
```json
{
  "windows": [
    {
      "window_id": 12345,
      "tabs": [
        {
          "tab_index": 1,
          "sessions": [
            {
              "session_id": "UUID",
              "name": "-zsh",
              "tty": "/dev/ttys007",
              "columns": 80,
              "rows": 24
            }
          ]
        }
      ]
    }
  ]
}
```

**Behavior:** Iterates all windows → tabs → sessions, collecting metadata.

#### `get_session`

Get detailed info about a specific session.

**Parameters:**
| Param | Type | Required | Description |
|---|---|---|---|
| `session_id` | string | yes | Target session UUID |

**Returns:**
```json
{
  "session_id": "UUID",
  "name": "Server",
  "tty": "/dev/ttys007",
  "columns": 80,
  "rows": 24,
  "window_id": 12345,
  "tab_index": 1,
  "profile_name": "Default"
}
```

#### `focus_session`

Bring a session to the foreground (select its tab and pane).

**Parameters:**
| Param | Type | Required | Description |
|---|---|---|---|
| `session_id` | string | yes | Target session UUID |

**Returns:** `{ "focused": true }`

### Tier 4: Help

#### `help`

Return usage guides for common patterns.

**Parameters:**
| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `topic` | string | no | `"overview"` | Guide topic |

**Available topics:**
- `overview` — tool list and quick reference
- `dev-layout` — set up multi-pane development environment
- `test-runner` — run tests in a pane, capture results
- `agent-spawner` — launch Claude Code or other agents in splits
- `command-pipeline` — chain commands across panes
- `patterns` — general composition tips and idioms

**Returns:** `{ "guide": "markdown content" }`

---

## Building Blocks Architecture

```
┌─────────────────────────────────────┐
│           MCP Server (index.ts)     │
│  Registers tools, handles protocol  │
├─────────────────────────────────────┤
│           Tool Handlers             │
│  create_session, send_text,         │
│  run_command, get_contents,         │
│  list_sessions, get_session,        │
│  close_session, send_control,       │
│  focus_session, help                │
├─────────────────────────────────────┤
│        iTerm2 Bridge (core)         │
│  Translates tool calls into         │
│  AppleScript, executes via          │
│  osascript, parses responses        │
├─────────────────────────────────────┤
│       AppleScript Templates         │
│  Parameterized script builders      │
│  for each iTerm2 operation          │
├─────────────────────────────────────┤
│        Guides (static markdown)     │
│  Embedded usage patterns            │
└─────────────────────────────────────┘
```

### Core Module: iTerm2 Bridge

The bridge is the only component that knows about AppleScript. It exposes typed functions:

```typescript
// Core primitives the bridge must expose:
createWindow(opts?: { profile?: string; command?: string }): Promise<SessionInfo>
createTab(windowId: number, opts?: { profile?: string }): Promise<SessionInfo>
splitSession(sessionId: string, direction: 'vertical' | 'horizontal'): Promise<SessionInfo>
closeSession(sessionId: string): Promise<void>
writeText(sessionId: string, text: string, newline: boolean): Promise<void>
writeControl(sessionId: string, asciiCode: number): Promise<void>
getContents(sessionId: string): Promise<string>
getSessionInfo(sessionId: string): Promise<SessionInfo>
listAll(): Promise<WindowTree>
selectSession(sessionId: string): Promise<void>
```

Each function constructs an AppleScript string and executes it via `child_process.execFile("osascript", ["-e", script])`.

### Session Resolution

Every tool that takes `session_id` must locate the session across all windows and tabs. The bridge uses a helper:

```applescript
tell application "iTerm2"
  repeat with w in windows
    repeat with t in tabs of w
      repeat with s in sessions of t
        if unique id of s is "<session_id>" then
          -- operate on s
        end if
      end repeat
    end repeat
  end repeat
end tell
```

This is wrapped in a reusable AppleScript template that takes the session ID and an action block.

---

## Project Structure

```
terminal-mcp/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts                 # MCP server setup, tool registration
│   ├── tools/
│   │   ├── create-session.ts
│   │   ├── close-session.ts
│   │   ├── send-text.ts
│   │   ├── send-control.ts
│   │   ├── run-command.ts
│   │   ├── get-contents.ts
│   │   ├── list-sessions.ts
│   │   ├── get-session.ts
│   │   ├── focus-session.ts
│   │   └── help.ts
│   ├── iterm/
│   │   ├── bridge.ts            # Typed functions → AppleScript execution
│   │   ├── scripts.ts           # AppleScript template builders
│   │   └── parser.ts            # Parse osascript output into typed results
│   └── guides/
│       ├── overview.md
│       ├── dev-layout.md
│       ├── test-runner.md
│       ├── agent-spawner.md
│       ├── command-pipeline.md
│       └── patterns.md
├── tests/
│   ├── integration/
│   │   ├── session-lifecycle.test.ts
│   │   ├── text-io.test.ts
│   │   ├── run-command.test.ts
│   │   └── list-sessions.test.ts
│   └── unit/
│       ├── scripts.test.ts
│       └── parser.test.ts
└── docs/
    └── plans/
```

---

## Test Scenarios

### Unit Tests (no iTerm2 required)

**AppleScript template generation (`scripts.test.ts`):**
1. `buildCreateWindow()` produces valid AppleScript with default profile
2. `buildCreateWindow({ command: "top" })` includes command parameter
3. `buildSplitSession("UUID", "vertical")` produces correct split script
4. `buildWriteText("UUID", "hello", true)` includes newline
5. `buildWriteText("UUID", "hello", false)` uses `without newline`
6. `buildWriteControl("UUID", 3)` sends ASCII character 3
7. `buildGetContents("UUID")` produces contents retrieval script
8. `buildListAll()` produces full tree enumeration script
9. `buildFindSession("UUID")` wraps action in session-search loop
10. Special characters in text are properly escaped (quotes, backslashes)

**Output parsing (`parser.test.ts`):**
1. Parse `create window` output → `{ windowId, sessionId, tty, ... }`
2. Parse `split` output → `{ sessionId }`
3. Parse `list all` output → nested `WindowTree` structure
4. Parse `get contents` output → plain string
5. Handle empty output gracefully
6. Handle error output from osascript

### Integration Tests (require iTerm2 running)

**Session lifecycle (`session-lifecycle.test.ts`):**
1. Create window → returns valid windowId and sessionId
2. Create tab in window → returns sessionId, correct windowId
3. Split session vertically → returns new sessionId
4. Split session horizontally → returns new sessionId
5. Multi-level split (split a split) → returns new sessionId
6. Set session name → name persists in get_session
7. Close session → session no longer in list_sessions
8. Close window → window and all sessions removed
9. Create session with working_directory → session is in that directory
10. Create session with command → command is running

**Text I/O (`text-io.test.ts`):**
1. send_text with enter → command executes, output visible in get_contents
2. send_text without enter → text appears but no execution
3. send_control "c" → interrupts running command (start `sleep 999`, send ctrl+c, verify prompt returns)
4. send_control "d" → sends EOF
5. Special characters in text are sent correctly (quotes, $, backticks)

**Run command (`run-command.test.ts`):**
1. Simple command → returns correct output, `completed: true`
2. Command with stderr → stderr included in output (via 2>&1)
3. Long-running command within timeout → waits and returns
4. Command exceeding timeout → returns `timed_out: true` with partial output
5. Command with multi-line output → all lines captured
6. Rapid sequential commands → each returns its own output (markers don't collide)
7. Command with special characters in output → correctly captured

**List sessions (`list-sessions.test.ts`):**
1. Single window, single tab → correct tree
2. Multiple tabs → all tabs enumerated with correct indices
3. Split panes → all sessions within tab listed
4. Multiple windows → all windows in result
5. Session metadata (tty, columns, rows) → populated correctly

---

## Not in v1

- Terminal adapter abstraction / multi-backend
- Ghostty, Terminal.app, Kitty backends
- Resize splits
- Session environment variable access
- Profile listing/selection
- Recording/macro/skill generation
- Notification on command completion (webhook/callback)
