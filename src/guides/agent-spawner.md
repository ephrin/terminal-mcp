# Agent Spawner — Launch AI Agents in Terminal Sessions

Spawn AI agents (Claude Code, aider, etc.) in separate terminal panes.

## Launch an Agent

```
1. create_session(mode: "window", name: "agent-1")
   → agent_id

2. send_text(agent_id, "claude --resume")
```

## Multi-Agent Setup

Launch multiple agents working on different tasks:

```
1. create_session(mode: "window", name: "agent-frontend")
   → frontend_id

2. create_session(mode: "tab", target_session_id: frontend_id, name: "agent-backend")
   → backend_id

3. send_text(frontend_id, "claude 'Fix the login form validation'")
   send_text(backend_id, "claude 'Add rate limiting to the API'")
```

## Monitor Agent Progress

```
get_contents(frontend_id)
get_contents(backend_id)
```

## Stop an Agent

```
send_control(agent_id, "c")    # Ctrl+C to interrupt
send_control(agent_id, "c")    # Send again if needed
```

## Working Directory

Set a working directory when creating the session:

```
create_session(mode: "window", working_directory: "/path/to/project", name: "agent")
```
