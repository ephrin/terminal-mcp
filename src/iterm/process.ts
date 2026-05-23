import { execFile } from "node:child_process";
import { platform as osPlatform } from "node:os";

/**
 * Programs that, when foregrounded in a session, indicate the session is no
 * longer executing commands against the local filesystem. The `file` and
 * `user_var` marker strategies write tmp files using local paths; under any
 * of these, those paths don't exist on the other side, so we must fall back
 * to the `echo` strategy.
 *
 * Match by basename (`comm` from `ps`) so wrapper scripts like `/usr/bin/ssh`
 * still resolve. `mosh` is a wrapper; the actual foreground binary is usually
 * `mosh-client`.
 */
const REMOTE_SHELL_COMMS = new Set([
  "ssh",
  "mosh",
  "mosh-client",
  "docker",
  "kubectl",
  "podman",
  "telnet",
  "lxc",
  "incus",
]);

export function isRemoteShell(comm: string | null): boolean {
  if (!comm) return false;
  return REMOTE_SHELL_COMMS.has(comm);
}

export type ForegroundProcessProbe = (tty: string) => Promise<string | null>;

/**
 * Read the foreground-pgrp command on the given tty via `ps`. macOS (BSD ps)
 * and Linux (procps) both accept this invocation, both use `+` in STAT to
 * mark the foreground process group, and both report `comm` as the executable
 * basename. The shell itself sits in the foreground pgrp when nothing else
 * runs, so an idle shell shows up as e.g. `zsh`.
 */
const psProbe: ForegroundProcessProbe = async (tty) => {
  const ttyName = tty.replace(/^\/dev\//, "");
  return new Promise((resolve) => {
    execFile(
      "ps",
      ["-t", ttyName, "-o", "stat=,comm="],
      { timeout: 2000 },
      (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        for (const line of stdout.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const space = trimmed.indexOf(" ");
          if (space === -1) continue;
          const stat = trimmed.slice(0, space);
          const comm = trimmed.slice(space + 1).trim();
          if (stat.includes("+") && comm) {
            const basename = comm.split("/").pop() ?? comm;
            resolve(basename);
            return;
          }
        }
        resolve(null);
      },
    );
  });
};

const nullProbe: ForegroundProcessProbe = async () => null;

/**
 * Pick the foreground-process probe for the host OS once at module load.
 * Exposed so tests / diagnostics can read what was picked.
 */
export function selectProbeForPlatform(
  platform: NodeJS.Platform,
): { probe: ForegroundProcessProbe; supported: boolean } {
  switch (platform) {
    case "darwin":
    case "linux":
      return { probe: psProbe, supported: true };
    default:
      // win32 / aix / sunos / freebsd / openbsd / android / haiku — no
      // supported probe yet. `auto` will keep its iTerm2 default and won't
      // warn about remote shells (the iTerm2 backend is macOS-only anyway;
      // this only matters once other backends land).
      return { probe: nullProbe, supported: false };
  }
}

const SELECTION = selectProbeForPlatform(osPlatform());

export const PROBE_SUPPORTED: boolean = SELECTION.supported;
export const getForegroundProcess: ForegroundProcessProbe = SELECTION.probe;
