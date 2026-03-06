# Test Runner — Execute and Capture Test Results

Run tests in a terminal session and capture the results.

## Simple Test Run

```
1. create_session(mode: "window", name: "tests")
   → session_id

2. run_command(session_id, "npm test", timeout_ms: 60000)
   → { output: "...", completed: true }
```

## Parallel Test Suites

Run multiple test suites simultaneously in separate panes:

```
1. create_session(mode: "window", name: "unit")
   → unit_id

2. create_session(mode: "tab", target_session_id: unit_id, name: "integration")
   → integration_id

3. run_command(unit_id, "npm run test:unit", timeout_ms: 60000)
   run_command(integration_id, "npm run test:integration", timeout_ms: 120000)
```

## Watching Test Output

For long-running test watchers, use `send_text` instead of `run_command`:

```
send_text(session_id, "npm run test:watch")
```

Then periodically check output:
```
get_contents(session_id)
```

## Stopping Tests

```
send_control(session_id, "c")   # Ctrl+C to interrupt
```
