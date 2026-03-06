# Command Pipeline — Chain Commands Across Panes

Execute a sequence of commands across multiple terminal sessions.

## Sequential Pipeline

Run commands in order, using output from one to inform the next:

```
1. create_session(mode: "window", name: "pipeline")
   → session_id

2. run_command(session_id, "git status")
   → check for changes

3. run_command(session_id, "npm run build")
   → check for build errors

4. run_command(session_id, "npm test")
   → check test results

5. run_command(session_id, "npm run deploy")
   → only if all previous steps passed
```

## Parallel Pipeline

Run independent steps simultaneously:

```
1. create_session(mode: "window", name: "lint")
   → lint_id
2. create_session(mode: "tab", target_session_id: lint_id, name: "typecheck")
   → tc_id
3. create_session(mode: "tab", target_session_id: lint_id, name: "test")
   → test_id

4. Run all three in parallel:
   run_command(lint_id, "npm run lint", timeout_ms: 30000)
   run_command(tc_id, "npx tsc --noEmit", timeout_ms: 60000)
   run_command(test_id, "npm test", timeout_ms: 60000)
```

## Error Handling

If a command times out, send Ctrl+C to clean up:

```
result = run_command(session_id, "long-command", timeout_ms: 5000)
if result.timed_out:
   send_control(session_id, "c")
```
