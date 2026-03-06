# Patterns — Composition Tips

## run_command vs send_text

- **run_command**: Use when you need the output. Blocks until complete or timeout.
- **send_text**: Use for interactive programs, long-running processes, or when you don't need output capture.

## Session Naming

Always name sessions for easy identification:
```
create_session(mode: "window", name: "server")
```

Names appear in `list_sessions` output and `get_session` details.

## Polling Long Processes

For processes that run indefinitely (servers, watchers), use send_text to start them, then poll with get_contents:

```
send_text(session_id, "npm run dev")
# ... later ...
get_contents(session_id)  # Check current output
```

## Cleanup Pattern

Always clean up sessions when done to avoid terminal clutter:

```
sessions = list_sessions()
# Close sessions you created, in reverse order (splits first, then tabs, then windows)
close_session(split_id)
close_session(tab_id)
close_session(window_id)
```

## Control Characters

Common control characters for send_control:
- **c** — Ctrl+C: Interrupt/kill current command
- **d** — Ctrl+D: EOF / exit shell
- **z** — Ctrl+Z: Suspend current command
- **l** — Ctrl+L: Clear screen
- **\\** — Ctrl+\\: Force quit

## Timeout Strategy

- Quick commands (ls, echo): 5-10 seconds
- Build commands: 60-120 seconds
- Test suites: 120-300 seconds
- Default (30s) works for most commands
