# terminal-mcp Overview

## Tools

### Session Lifecycle
- **create_session** — Create a new terminal window, tab, or split pane
- **close_session** — Close a terminal session
- **list_sessions** — List all sessions in a window/tab tree
- **get_session** — Get details about a specific session
- **focus_session** — Bring a session to the foreground

### Text I/O
- **send_text** — Send text to a session (optionally press Enter)
- **send_control** — Send a control character (Ctrl+C, Ctrl+D, etc.)
- **get_contents** — Read the visible terminal contents

### Command Execution
- **run_command** — Execute a command and capture its output (blocks until done or timeout)

### Help
- **help** — This guide system

## Quick Start

1. Create a session: `create_session` with mode "window"
2. Run a command: `run_command` with the session_id and your command
3. Read output: it's returned directly from `run_command`

## Tips

- Use `run_command` for commands where you need the output
- Use `send_text` for interactive programs or when you don't need to capture output
- Use `send_control` with character "c" to interrupt running commands
- Use `list_sessions` to see all active sessions

## run_command marker strategies

`run_command` needs to know when your command finished. It supports four strategies via the `marker_strategy` parameter:

- `auto` (default) — picks the cleanest reliable option for the session. On iTerm2 this is `file`, but if the session foregrounds a remote shell (`ssh`, `mosh`, `docker exec`, `kubectl exec`, `podman`, `telnet`, ...) `auto` falls back to `echo` because `file`/`user_var` write tmp files on the local machine and those paths don't exist on the remote side.
- `file` — Completion signaled via tmp-file sentinel; output also captured to a tmp file. Returns `exit_code`. **Local only**: the wrapping shell writes to local-fs paths like `/var/folders/...` (macOS tmpdir), so it breaks when the session is foregrounding a remote shell.
- `user_var` — iTerm-only. Completion signaled via OSC 1337 `SetUserVar`; output captured to a tmp file. No visible scrollback noise. Returns `exit_code`. **Local only**, same caveat as `file`. Also requires iTerm AppleScript user-var support.
- `echo` — Appends `__MCP_<id>__` to scrollback and parses output between command and marker. No `exit_code`. The only strategy whose sentinel crosses a remote-shell boundary cleanly, which is why `auto` falls back to it in that case.

If `auto` falls back due to remote-shell detection, the response includes a `warning` field explaining why. Override by passing `marker_strategy` explicitly.

The result includes the strategy used so callers can confirm dispatch:

```json
{ "output": "...", "exit_code": 0, "completed": true, "timed_out": false, "strategy": "file" }
```
