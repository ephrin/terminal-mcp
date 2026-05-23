# Terminal-MCP Improvements

## 1. Expose `set_name` as a tool
- `bridge.setName` already exists
- Create `src/tools/set-name.ts`, register in `index.ts`
- Parameters: `session_id` (required), `name` (required)
- Trivial — one-liner tool

## 2. Improve `get_contents` pagination
- Add `offset` and `limit` parameters for line range selection
- Keep existing `lines` param as shorthand for "last N lines" (tail)
- Prevents 72KB+ dumps when you only need recent output
- Consider max output size cap with truncation notice

## 3. Add `wait_for_text` tool
- Poll `get contents` until a string or regex appears
- Parameters: `session_id`, `text` or `pattern`, `timeout_ms`, `poll_interval_ms`
- Returns: matched text, line it appeared on, whether it timed out
- Essential for "launch X, wait until ready, then do Y" workflows

## 4. Add `get_running_process` tool
- Check what process is running in a session via its tty
- Use `ps -t <tty>` to find processes
- Parameters: `session_id`
- Returns: process list with pid, command, state

## 5. Add `send_text` multi-line mode
- New option like `multiline: true` that uses heredoc or temp file approach
- Avoids newlines being interpreted as Enter presses
- Solves the problem of sending complex multi-line commands

## 6. Add `snapshot` tool
- Combines: get_contents (last N lines) + session info + running process
- Single tool call instead of three round trips
- Parameters: `session_id`, `lines` (default 30)

## 7. Tmp file post-timeout race (minor)

If a `file`-strategy command runs *longer* than `timeout_ms`, cleanup deletes the tmp files immediately. The user's command keeps running in the terminal; when it finishes naturally, `: > donePath` and `printf > ecPath` recreate orphan files. Mitigated if caller sends Ctrl+C. Possible improvement: have `run_command` send SIGINT on timeout (opt-in), or make cleanup a deferred sweep rather than immediate.

## 8. `file` strategy breaks when the session is a remote shell (high impact) — [implemented 2026-05-22]

**Resolution:** option 1 from the suggested fixes (auto-detect remote shell). `run_command` with `marker_strategy: "auto"` now probes the session's foreground process via `ps -t <tty> -o stat=,comm=` (looking for the `+` foreground-pgrp flag). When the foreground basename is `ssh`/`mosh`/`mosh-client`/`docker`/`kubectl`/`podman`/`telnet`/`lxc`/`incus`, `auto` falls back to the `echo` strategy and the JSON response gains a `warning` field explaining the fallback. Explicit `marker_strategy` choices skip the probe entirely. The probe is dispatched per host OS at module load (`selectProbeForPlatform`): darwin/linux share the BSD-ps / procps invocation; other platforms get a null probe that returns null (auto keeps the iTerm2 default with no warning — only relevant once non-macOS backends land). Implementation: `src/iterm/process.ts` (probe + predicate + OS dispatch), `src/iterm/strategies/index.ts:pickStrategyForSession` (picker), `src/tools/run-command.ts` (warning passthrough). Tests: `tests/unit/process.test.ts`, `tests/unit/strategies.test.ts` (picker covered with stubbed probe).

**Observed:** 2026-05-21, debugging an orchestration API token from inside an interactive `ssh api.webpros-dev1.cloud` opened in an MCP tab. Every `run_command` call with default `marker_strategy=auto` (resolves to `file` on iTerm2) emitted lines like:

```
tee: /var/folders/5f/69cyld597w9fnw548ctcxh640000gn/T/mcp-be7cc9a6.out: No such file or directory
-bash: /var/folders/5f/69cyld597w9fnw548ctcxh640000gn/T/mcp-be7cc9a6.done: No such file or directory
```

The macOS-specific tmp path is hard-coded into the wrapping shell snippet sent to the session. When the foreground process is a remote shell, the path does not exist on the remote, so `tee`/`:` fail. The wrapped command itself runs to completion in the remote shell, but the local MCP poller never sees the `.done` sentinel and `run_command` times out. The actual output is recoverable only by reading scrollback via `get_contents`.

**Workaround that worked in this session:** explicitly pass `marker_strategy: "echo"` on every call. `echo` writes a sentinel into the tty stream itself, which crosses the SSH boundary cleanly.

**Suggested fixes (any one):**

1. **Auto-detect remote shell.** Before sending the wrapped command, probe the session's running process via tty (e.g. `ps -t <tty> -o stat=,comm=` or what tab #4 already plans to expose). If the foreground process is `ssh`/`mosh`/`docker exec`/`kubectl exec`, fall back to `echo` automatically and surface a one-line warning on `run_command` return.
2. **Negotiate a remote-safe tmp dir.** Have `auto` issue a one-shot probe (`mktemp -ut mcp-XXXX 2>/dev/null || echo /tmp/mcp-$$`) the first time it touches a session, cache the resulting prefix per `session_id`, and use it for subsequent `file`-strategy calls. Invalidate on a sentinel-write failure.
3. **Document loudly.** At minimum, the README / tool description for `run_command` should call out: "if your session foregrounds a non-local shell (ssh, docker exec, kubectl exec, tmux on a remote, etc.), pass `marker_strategy: 'echo'` — `file`/`user_var` rely on local-filesystem tmp paths."

Option 1 is the most user-friendly; option 3 is the cheapest immediate mitigation.

## 9. No structural signal that a session has been "taken over" by a user (medium)

**Observed:** during the same session, the user manually typed `ssh api.webpros-dev1.cloud` into the MCP tab to follow along. Subsequent `run_command` calls (sent before the agent realized the session was now on the remote) prefixed the command with another `ssh api.webpros-dev1.cloud "..."`, attempting ssh-inside-ssh — which hit a host-key prompt for the inner IP and had to be Ctrl+C'd by the user.

The agent only discovered the state change by calling `get_contents` and seeing the remote prompt in scrollback.

**Possible improvements:**

- Return the current foreground process / prompt-host hint as part of `run_command` results (or as a cheap, separate `session_status` tool) so agents can avoid sending host-rooted commands into a session that has moved.
- Optionally, on session creation, allow the caller to declare an "expected host" and have the MCP warn when it drifts.

These two ideas pair well with #4 (`get_running_process`) — they're really facets of the same "what is this session right now" question.

## Already done
- [x] Add `focus` parameter to `create_session` (2026-03-06)
- [x] Marker strategy switch on `run_command`: `auto` | `echo` | `file` | `user_var`. `echo` marker shortened from `___MCP_<32hex>___` to `__MCP_<8hex>__`. (2026-05-08)
- [x] Live test of marker strategies on iTerm2 (2026-05-08): `file` PASS, `echo` PASS, sequential concurrency PASS. Found bug in `user_var` (subshell scope lost `$ec` in `{ ...; ec=$?; } | tee ...`).
- [x] Fix `user_var` subshell scope (2026-05-09): write `$?` to `ecPath` inside the brace group, then `base64 < '${ecPath}'` after the pipe; `cleanup` unlinks both `outPath` and `ecPath`. Confirmed via live shell test in interactive zsh that the wrapped command now captures the exit code correctly and the OSC is consumed by iTerm.
- [x] Switch `auto` default to `file` on iTerm2 (2026-05-09): `file` is the proven-robust path; `user_var` still requires iTerm AppleScript user-var support, which not all iTerm setups expose. Callers can opt into `user_var` explicitly. `ITERM2_DEFAULT = "file"`.
- [x] P8: auto-detect remote shell and fall back to `echo` strategy (2026-05-22). See section 8 above for resolution details.
- [x] Echo-strategy premature-completion bug (2026-05-22). Surfaced during the P8 live test on a slow `for … sleep 0.1; done` inside ssh: poll's `current.includes(marker)` matched the command-echo line (which contains `echo 'MARKER'`) before the marker's own echo had fired, so `extractEchoOutput` returned `""` despite `completed: true`. Fix: marker detection now requires a line whose trimmed content equals the marker exactly (`containsMarkerLine` / `findMarkerLineIdx` in `src/iterm/strategies/echo.ts`). Reproducer + regression tests added in `tests/unit/strategies.test.ts`.
