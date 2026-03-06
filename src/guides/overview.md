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
