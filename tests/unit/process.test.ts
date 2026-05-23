import { describe, it, expect } from "vitest";
import {
  isRemoteShell,
  selectProbeForPlatform,
  PROBE_SUPPORTED,
  getForegroundProcess,
} from "../../src/iterm/process.js";

describe("isRemoteShell", () => {
  it("returns false for null/empty", () => {
    expect(isRemoteShell(null)).toBe(false);
    expect(isRemoteShell("")).toBe(false);
  });

  it("returns true for known remote-shell comms", () => {
    for (const comm of [
      "ssh",
      "mosh",
      "mosh-client",
      "docker",
      "kubectl",
      "podman",
      "telnet",
      "lxc",
      "incus",
    ]) {
      expect(isRemoteShell(comm)).toBe(true);
    }
  });

  it("returns false for ordinary shells/programs", () => {
    for (const comm of ["bash", "zsh", "fish", "vim", "python", "node"]) {
      expect(isRemoteShell(comm)).toBe(false);
    }
  });
});

describe("selectProbeForPlatform", () => {
  it("uses the ps-based probe on darwin and linux", () => {
    const darwin = selectProbeForPlatform("darwin");
    const linux = selectProbeForPlatform("linux");
    expect(darwin.supported).toBe(true);
    expect(linux.supported).toBe(true);
    // Both platforms share the same probe implementation (BSD ps and procps
    // accept the same -t/-o invocation).
    expect(darwin.probe).toBe(linux.probe);
  });

  it("returns a null probe on unsupported platforms", async () => {
    const win = selectProbeForPlatform("win32");
    expect(win.supported).toBe(false);
    expect(await win.probe("/dev/anything")).toBeNull();

    const freebsd = selectProbeForPlatform("freebsd");
    expect(freebsd.supported).toBe(false);
    expect(await freebsd.probe("/dev/anything")).toBeNull();
  });

  it("module-level export matches the host platform's selection", () => {
    const hostSelection = selectProbeForPlatform(process.platform);
    expect(PROBE_SUPPORTED).toBe(hostSelection.supported);
    expect(getForegroundProcess).toBe(hostSelection.probe);
  });
});
