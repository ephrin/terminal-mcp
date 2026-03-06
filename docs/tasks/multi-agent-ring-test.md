# Multi-Agent Ring Communication Test

## Objective

Validate terminal-mcp's ability to orchestrate multi-agent workflows by spawning Claude Code instances across terminal sessions that communicate with each other and close the loop.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│  Tab 1: Orchestrator (you, the agent reading this)  │
│                                                     │
│  1. Spawns Agent-A in Tab 2                         │
│  2. Spawns Agent-B in Tab 3                         │
│  3. Waits for both to report completion             │
│  4. Verifies results and closes the loop            │
└──────────────┬──────────────────────┬───────────────┘
               │                      │
    ┌──────────▼──────────┐ ┌────────▼────────────┐
    │  Tab 2: Agent-A     │ │  Tab 3: Agent-B     │
    │                     │ │                     │
    │  - Writes a message │ │  - Reads Agent-A's  │
    │    to a shared file │ │    message           │
    │  - Reads Agent-B's  │ │  - Writes a reply   │
    │    reply            │ │    to shared file    │
    │  - Writes "done"    │ │  - Writes "done"    │
    └─────────────────────┘ └─────────────────────┘
```

## Communication Protocol

Agents communicate via shared files in a temp directory. This avoids terminal I/O parsing complexities and gives clean, verifiable state.

**Shared directory:** `/tmp/terminal-mcp-ring-test-<timestamp>/`

**Files:**
- `a-to-b.txt` — Agent-A writes, Agent-B reads
- `b-to-a.txt` — Agent-B writes, Agent-A reads
- `a-done.txt` — Agent-A signals completion
- `b-done.txt` — Agent-B signals completion

## Step-by-Step Execution

### Step 1: Setup

```
# Create shared directory
run_command(<your-session>, "export RING_DIR=/tmp/terminal-mcp-ring-test-$(date +%s) && mkdir -p $RING_DIR && echo $RING_DIR")
→ capture RING_DIR path
```

### Step 2: Spawn Agent-A

```
create_session(mode: "tab", target_session_id: <your-session>, name: "agent-a")
→ agent_a_session_id

send_text(agent_a_session_id, "claude --print 'You are Agent-A in a multi-agent test. Do these steps in order:\n1. Write the message \"Hello from Agent-A\" to <RING_DIR>/a-to-b.txt\n2. Wait for <RING_DIR>/b-to-a.txt to exist (poll every 2 seconds, max 30 seconds)\n3. Read the contents of b-to-a.txt and verify it contains a reply\n4. Write \"done\" to <RING_DIR>/a-done.txt\n5. Print AGENT_A_COMPLETE when finished'")
```

### Step 3: Spawn Agent-B

```
create_session(mode: "tab", target_session_id: <your-session>, name: "agent-b")
→ agent_b_session_id

send_text(agent_b_session_id, "claude --print 'You are Agent-B in a multi-agent test. Do these steps in order:\n1. Wait for <RING_DIR>/a-to-b.txt to exist (poll every 2 seconds, max 30 seconds)\n2. Read the contents of a-to-b.txt\n3. Write \"Hello from Agent-B, received: <contents of a-to-b.txt>\" to <RING_DIR>/b-to-a.txt\n4. Write \"done\" to <RING_DIR>/b-done.txt\n5. Print AGENT_B_COMPLETE when finished'")
```

### Step 4: Wait for Completion

```
# Poll for both done files
run_command(<your-session>, "while [ ! -f <RING_DIR>/a-done.txt ] || [ ! -f <RING_DIR>/b-done.txt ]; do sleep 2; done && echo RING_COMPLETE", timeout_ms: 60000)
```

### Step 5: Verify

```
run_command(<your-session>, "cat <RING_DIR>/a-to-b.txt")
→ should contain "Hello from Agent-A"

run_command(<your-session>, "cat <RING_DIR>/b-to-a.txt")
→ should contain "Hello from Agent-B, received: Hello from Agent-A"

run_command(<your-session>, "cat <RING_DIR>/a-done.txt && cat <RING_DIR>/b-done.txt")
→ both should contain "done"
```

### Step 6: Verify Agent Terminal Output

```
get_contents(agent_a_session_id)
→ should contain "AGENT_A_COMPLETE"

get_contents(agent_b_session_id)
→ should contain "AGENT_B_COMPLETE"
```

### Step 7: Cleanup

```
run_command(<your-session>, "rm -rf <RING_DIR>")
close_session(agent_b_session_id)
close_session(agent_a_session_id)
```

## Success Criteria

1. Three terminal tabs created (orchestrator + 2 agents)
2. Agent-A writes a message that Agent-B reads
3. Agent-B writes a reply that Agent-A reads
4. Both agents signal completion
5. Orchestrator verifies all artifacts
6. All sessions cleaned up

## Notes

- Uses `claude --print` for non-interactive single-task execution
- File-based communication is deterministic and easy to verify
- Timeout of 60s should be plenty for two simple file operations
- If `claude` CLI is not available, substitute with simple shell scripts:
  ```
  # Agent-A substitute:
  send_text(agent_a_id, "echo 'Hello from Agent-A' > $RING_DIR/a-to-b.txt && while [ ! -f $RING_DIR/b-to-a.txt ]; do sleep 2; done && cat $RING_DIR/b-to-a.txt && echo done > $RING_DIR/a-done.txt && echo AGENT_A_COMPLETE")
  ```
