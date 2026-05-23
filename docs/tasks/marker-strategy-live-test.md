# Post-reload live test: marker_strategy switch on run_command

## Why this file exists

Just shipped `marker_strategy: "auto"|"echo"|"file"|"user_var"` on `run_command` (see `src/iterm/strategies/`). The running MCP server is still the *old* `dist/index.js` because stdio MCP servers don't hot-reload. After Claude Code is restarted, work through this file to verify the new build live.

## Pre-reload baseline (already captured)

iTerm session left open for after/before comparison:
- session_id: `83C8D3A3-DFED-49C4-968E-3C1B87F82698`
- window_id: `10831`, tab_index: `1`, tty: `/dev/ttys009`
- iTerm keeps the session alive across MCP server respawn.

Old-build behavior demonstrated against this session:
- Command: `echo before_reload_demo && false`
- Marker visible in scrollback: `___MCP_17b095aa3cba41bb8d5d290aa0a460ba___` (32 hex chars, surrounded by triple underscores)
- Result shape: `{output, completed, timed_out}` — exit code 1 silently lost.

## Confirming new build is loaded

Quickest probe: call `run_command` with `marker_strategy: "user_var"`. If the server rejects an unknown param, restart didn't take effect. If accepted, the response must include both `exit_code` and `strategy` fields.

## Test plan

For each test below, target the open session above unless otherwise noted. Don't close it until step 8.

### 1. `user_var` (the iTerm2 default for `auto`)

- `run_command(session_id, "echo userVar_test && false", marker_strategy: "user_var")`
- Expect: `output="userVar_test"`, `exit_code=1`, `strategy="user_var"`, `completed=true`.
- Then `get_contents(session_id, lines: 20)` — scrollback must NOT contain `__MCP_` or `___MCP_`. Visible should be just the wrapped command line and `userVar_test`.
- Watch for: stray `\033]1337;...` text in scrollback. iTerm should swallow the OSC, but if any shell config (e.g. broken `precmd` hooks) interferes, it may show up.

### 2. `file`

- `run_command(session_id, "echo file_test && (exit 2)", marker_strategy: "file")`
- Expect: `output="file_test"`, `exit_code=2`, `strategy="file"`.
- `get_contents` should show the wrapped `... | tee '/tmp/mcp-<id>.out'; : > '/tmp/mcp-<id>.done'` command line plus `file_test` output. No sentinel echoed.
- Verify cleanup: `ls /tmp/mcp-* 2>/dev/null` (in a *different* session via run_command) should not list this run's id files.

### 3. `echo` (legacy with shortened marker)

- `run_command(session_id, "echo echo_test", marker_strategy: "echo")`
- Expect: `output="echo_test"`, `exit_code=null`, `strategy="echo"`.
- `get_contents` should show the new short marker matching `/__MCP_[a-f0-9]{8}__/` — and *not* the old long form.

### 4. `auto` resolves correctly

- `run_command(session_id, "echo auto_test", marker_strategy: "auto")` (or omit the param)
- Expect `strategy="user_var"` in the response.

### 5. Edge cases under `file`

- Command with internal `;`: `echo a; echo b` — both lines captured (proves brace grouping `{ ...; }` keeps both inside the tee'd stdout).
- Pipeline: `seq 1 5 | grep 3` — captures `3` (proves the user pipeline isn't broken by the wrapping).

### 6. Concurrency sanity (sequential)

- Two consecutive `file`-strategy calls with different commands — IDs must differ, second call's output must not contain first call's output.

### 7. Failure modes to watch for

- **`user_var` never completes** (polls forever to timeout): means `variable named "user.<name>"` returned empty even after the OSC sequence was sent. Could be an iTerm version that doesn't expose SetUserVar in AppleScript without Shell Integration. Fallback: instruct caller to switch to `marker_strategy: "file"`.
- **OSC sequence printed literally**: indicates the terminal isn't interpreting the escape, very unusual in iTerm itself.
- **Tmp file leak**: after a forced timeout (`timeout_ms` exceeded), `cleanup` still runs, but if the underlying poll throws, files may persist. Spot-check `/tmp/mcp-*` after a deliberate timeout.

### 8. Cleanup

- `close_session(83C8D3A3-DFED-49C4-968E-3C1B87F82698)`
- Mark this file deletable once all steps pass; or update `docs/tasks/mcp-improvements.md` with any follow-ups discovered.

## If something fails

Likely suspects, ranked:
1. iTerm AppleScript variable read returns empty — check `src/iterm/scripts.ts:buildGetVariable` (try/on-error wrapper).
2. tee+exit-code wrapping breaks for non-bash/zsh shells — check `src/iterm/strategies/file.ts:buildFileCommand` and `user-var.ts:buildUserVarCommand`. The brace group + `$?` assumes POSIX-ish shell semantics.
3. base64 decode of exit code yielding NaN — check `src/iterm/strategies/user-var.ts:decodeExitCode`.
