# Dev Layout — Multi-Pane Development Environment

Set up a split-pane development environment with editor, server, and test runner.

## Recipe

```
1. create_session(mode: "window", name: "dev")
   → main_session_id

2. create_session(mode: "split", target_session_id: main_session_id, direction: "vertical", name: "server")
   → server_session_id

3. create_session(mode: "split", target_session_id: main_session_id, direction: "horizontal", name: "tests")
   → test_session_id
```

This creates a layout:
```
┌──────────┬──────────┐
│          │          │
│  editor  │  server  │
│          │          │
├──────────┤          │
│  tests   │          │
└──────────┴──────────┘
```

## Starting Services

```
run_command(server_session_id, "npm run dev")
run_command(test_session_id, "npm run test:watch")
```

## Monitoring

Use `get_contents(session_id)` to check the output of any pane at any time.

## Cleanup

Close all panes when done:
```
close_session(test_session_id)
close_session(server_session_id)
close_session(main_session_id)
```
