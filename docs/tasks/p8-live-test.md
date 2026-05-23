# Live test: P8 remote-shell auto-detect

## Why this file exists

Just shipped P8 (`src/iterm/process.ts`, `pickStrategyForSession` in
`src/iterm/strategies/index.ts`, warning passthrough in
`src/tools/run-command.ts`). The MCP server only picks up the new code after
Claude Code restarts the stdio process. Work through this file in a fresh
session to confirm the new behavior live.

## Variables

- `<HOST>` — the ssh target you bring (any host you can log into
  interactively). Examples: `dev.example.com`, `localhost` if Remote Login is
  enabled. Replace placeholders below.
- `<SID>` — session_id from step 0.

## 0. Setup

- `create_session(mode: "tab")` — record `session_id` as `<SID>`.
- Quick probe to confirm new build is loaded: `run_command(<SID>, "echo hi",
  marker_strategy: "auto")`. Response must include `strategy: "file"` and NO
  `warning` field. If the call rejects unknown fields or the response shape
  doesn't include `strategy`, the old `dist/index.js` is still loaded —
  restart Claude Code and try again.

## 1. Local baseline (control)

- `run_command(<SID>, "pwd", marker_strategy: "auto")`
- Expect:
  - `strategy: "file"`
  - `exit_code: 0`
  - `completed: true`
  - no `warning`
- `run_command(<SID>, "false", marker_strategy: "auto")`
- Expect `exit_code: 1` (file strategy captures it).

## 2. Continuous ssh session — the headline scenario

This is the case that motivated P8: an interactive remote shell that stays
open across many commands.

### 2a. Open the ssh

- `send_text(<SID>, "ssh <HOST>", press_enter: true)`
- Wait ~2s, then `get_contents(<SID>, lines: 30)` to confirm the remote prompt
  is visible. If the first connection prompts for a host key, accept it via
  `send_text(<SID>, "yes", press_enter: true)`.

### 2b. First remote command (auto → echo fallback)

- `run_command(<SID>, "uname -a", marker_strategy: "auto")`
- Expect:
  - `strategy: "echo"` ← key signal
  - `warning` present, containing `'ssh'` and `'echo'`
  - `exit_code: null` (echo can't capture)
  - `completed: true`
  - `output` contains the remote uname line

### 2c. Multiple commands in the same ssh session

The probe runs per call, so each call should independently detect ssh and use
echo. Run these one by one:

- `run_command(<SID>, "hostname", marker_strategy: "auto")` → `strategy: "echo"` + warning, output is the remote hostname.
- `run_command(<SID>, "whoami", marker_strategy: "auto")` → echo + warning, output is the remote user.
- `run_command(<SID>, "ls /tmp | head -5", marker_strategy: "auto")` → echo + warning, multi-line output captured. Confirms echo handles pipelines and multi-line output across the ssh boundary.
- `run_command(<SID>, "for i in 1 2 3; do echo line_$i; done", marker_strategy: "auto")` → output contains `line_1`, `line_2`, `line_3`.

### 2d. Scrollback inspection — no local-fs error noise

- `get_contents(<SID>, lines: 60)`
- Expect to see short `__MCP_<8hex>__` markers after each command line.
- Must **not** contain `tee: /var/folders/.../mcp-*: No such file or directory` or `-bash: /var/folders/.../mcp-*.done: No such file or directory`. Their presence means a file/user_var strategy was attempted — which would be the original P8 bug.

### 2e. Leave ssh and confirm probe re-runs

- `send_text(<SID>, "exit", press_enter: true)`
- Wait ~1s, then `get_contents(<SID>, lines: 10)` to confirm the local prompt is back.
- `run_command(<SID>, "pwd", marker_strategy: "auto")`
- Expect:
  - `strategy: "file"` ← we're back to local
  - no `warning`
  - `exit_code: 0`
- This proves the probe runs per call (not cached) and correctly re-picks `file` once the foreground process is the local shell again.

## 3. Explicit override behavior

Re-enter ssh: `send_text(<SID>, "ssh <HOST>", press_enter: true)`. Wait for prompt.

### 3a. Explicit echo (matches auto's pick, but no warning)

- `run_command(<SID>, "uname -n", marker_strategy: "echo")`
- Expect: `strategy: "echo"`, no `warning` (warning is only emitted when auto *falls back*).

### 3b. Explicit file (skips the probe — should fail)

This proves explicit choices bypass the auto-detect entirely.

- `run_command(<SID>, "echo will_not_complete", marker_strategy: "file", timeout_ms: 4000)`
- Expect:
  - `timed_out: true`, `completed: false`
  - `strategy: "file"`
- `get_contents(<SID>, lines: 20)` should show the `tee: /var/folders/.../mcp-*.out: No such file or directory` error — confirming the file strategy ran and failed exactly as it did pre-P8. (Tmp files on the local machine are also cleaned up — `ls /tmp/mcp-*` and `ls $TMPDIR/mcp-*` in a *different* local session should show nothing for this id.)
- Send Ctrl+C to clean up any leftover process on the remote: `send_control(<SID>, "c")`.

### 3c. Explicit user_var (also skips probe — also fails)

- `run_command(<SID>, "echo user_var_test", marker_strategy: "user_var", timeout_ms: 4000)`
- Expect `timed_out: true`, `strategy: "user_var"`. Same failure mode as 3b.
- `send_control(<SID>, "c")` to clean up.

Exit ssh: `send_text(<SID>, "exit", press_enter: true)`.

## 4. Other remote-shell wrappers (run whichever you have)

### 4a. docker exec (if Docker is installed locally)

- `send_text(<SID>, "docker run -it --rm alpine sh", press_enter: true)`
- Wait for the `/ #` prompt.
- `run_command(<SID>, "uname -a", marker_strategy: "auto")`
- Expect: `strategy: "echo"`, `warning` contains `'docker'`.
- `send_text(<SID>, "exit", press_enter: true)`.

### 4b. Nested ssh inside ssh (if you have a second reachable host)

Inside `ssh <HOST>`, ssh again to a different host:

- `send_text(<SID>, "ssh <HOST2>", press_enter: true)`
- Wait for the inner prompt.
- `run_command(<SID>, "hostname", marker_strategy: "auto")`
- Expect: `strategy: "echo"`, `warning` still mentions `ssh` (the local tty's foreground process is still ssh; the inner ssh is invisible to our probe — and that's fine, echo handles arbitrary nesting). Output should be `<HOST2>`'s hostname.
- `exit` twice to leave both layers.

## 5. Known caveats to verify out

### 5a. tmux locally + ssh inside (not auto-detected)

This is the documented limitation: when `tmux` is the foreground process on
the local tty, our probe sees `tmux` (not in the remote-shell list), so auto
picks `file`. If you then ssh inside tmux, file-strategy paths break.

- `send_text(<SID>, "tmux new -s p8test", press_enter: true)`
- `send_text(<SID>, "ssh <HOST>", press_enter: true)`. Wait for prompt.
- `run_command(<SID>, "echo tmux_test", marker_strategy: "auto", timeout_ms: 4000)`
- Expect: `strategy: "file"`, `timed_out: true` — confirming the documented limitation.
- Workaround: `run_command(<SID>, "echo tmux_test", marker_strategy: "echo")` should succeed.
- `send_control(<SID>, "c")`, exit ssh, then `send_text(<SID>, "tmux kill-session -t p8test", press_enter: true)`.

## 6. Cleanup

- `close_session(<SID>)`.
- Mark this file deletable once steps 0–4 pass. Section 5 is informational
  (limitation, not regression).

## What to report back

For each section, capture the JSON of the relevant `run_command` calls (just
the `strategy`, `warning`, `completed`, `timed_out` fields) so the test
trail is reviewable. If anything diverges from expectations — especially in
2b–2e — that's the bug.

## Likely failure modes

1. **Probe returns null on ssh sessions** (auto stays at `file`, no warning).
   - Look in `src/iterm/process.ts`: ps might be missing the `+` flag on this
     macOS version. Run `ps -t <ttyname> -o stat=,comm=` manually on the tty
     iTerm reports for `<SID>` and see what STAT looks like while ssh is
     foregrounded.
2. **Warning shows but file strategy was still used.**
   - `pickStrategyForSession` wired wrong. Check the picker returns
     `REGISTRY[REMOTE_FALLBACK]` (`echo`) not the default.
3. **New behavior absent entirely (no `warning` field even when ssh is
   foregrounded).**
   - Old `dist/index.js` still loaded. Restart Claude Code.
4. **Probe times out (>2s).**
   - Shouldn't happen — `ps` is local and cheap — but the 2s budget in
     `getForegroundProcess` would surface as `null`, falling back to default.
     Confirm `ps -t <tty>` runs fast on your machine.
