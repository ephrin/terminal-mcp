import { describe, it, expect } from "vitest";
import {
  buildMarker,
  buildMarkedCommand,
  containsMarkerLine,
  extractEchoOutput,
  shortId,
} from "../../src/iterm/strategies/echo.js";
import {
  buildFileCommand,
  paths as filePaths,
} from "../../src/iterm/strategies/file.js";
import {
  buildUserVarCommand,
  buildVarName,
  ecPathFor,
  outPathFor,
} from "../../src/iterm/strategies/user-var.js";
import {
  resolveStrategy,
  ITERM2_DEFAULT,
  REMOTE_FALLBACK,
  pickStrategyForSession,
} from "../../src/iterm/strategies/index.js";

describe("strategies", () => {
  describe("echo", () => {
    it("shortId is 8 hex chars", () => {
      const id = shortId();
      expect(id).toMatch(/^[a-f0-9]{8}$/);
    });

    it("buildMarker wraps the id with the short sentinel", () => {
      expect(buildMarker("abcd1234")).toBe("__MCP_abcd1234__");
    });

    it("buildMarkedCommand redirects stderr and echoes the marker", () => {
      expect(buildMarkedCommand("ls /tmp", "__MCP_xx__")).toBe(
        "ls /tmp 2>&1; echo '__MCP_xx__'",
      );
    });

    describe("containsMarkerLine (poll completion check)", () => {
      // Regression for: poll fired prematurely when the marker substring
      // appeared in the command-echo line (echo 'MARKER') before the marker
      // had actually been printed on its own line.
      it("returns false when the marker is only inside the command-echo line", () => {
        const contents = [
          "$ for i in 1 2 3; do echo $i; done 2>&1; echo '__MCP_x__'",
          "1",
          "2",
        ].join("\n");
        expect(containsMarkerLine(contents, "__MCP_x__")).toBe(false);
      });

      it("returns true once a line is exactly the marker", () => {
        const contents = [
          "$ slow_cmd 2>&1; echo '__MCP_x__'",
          "some output",
          "__MCP_x__",
          "$ ",
        ].join("\n");
        expect(containsMarkerLine(contents, "__MCP_x__")).toBe(true);
      });

      it("tolerates iTerm's trailing-space line padding on the marker line", () => {
        const contents = [
          "$ cmd 2>&1; echo '__MCP_x__'",
          "out",
          "__MCP_x__   ",
          "$ ",
        ].join("\n");
        expect(containsMarkerLine(contents, "__MCP_x__")).toBe(true);
      });

      it("returns false when the marker is absent entirely", () => {
        expect(containsMarkerLine("just some output", "__MCP_x__")).toBe(false);
      });
    });

    describe("extractEchoOutput (marker line vs command-echo line)", () => {
      it("ignores the command-echo line and finds the marker output line", () => {
        const before = "$ ";
        const after = [
          "$ for i in 1 2 3 4 5; do printf 'line_%d\\n' $i; sleep 0.05; done 2>&1; echo '__MCP_x__'",
          "line_1",
          "line_2",
          "line_3",
          "line_4",
          "line_5",
          "__MCP_x__",
          "$ ",
        ].join("\n");
        const out = extractEchoOutput(
          before,
          after,
          "__MCP_x__",
          "for i in 1 2 3 4 5; do printf 'line_%d\\n' $i; sleep 0.05; done 2>&1; echo '__MCP_x__'",
        );
        expect(out).toBe("line_1\nline_2\nline_3\nline_4\nline_5");
      });

      it("returns empty string when poll fires before the marker line exists (but command-echo line is visible)", () => {
        // Mirror of the live-test flake: marker substring is in the command
        // line, but the trailing `echo 'marker'` hasn't fired yet — extraction
        // must not pick the command-echo line as the marker line.
        const before = "$ ";
        const after = [
          "$ slow_cmd 2>&1; echo '__MCP_x__'",
          "partial_1",
        ].join("\n");
        const out = extractEchoOutput(
          before,
          after,
          "__MCP_x__",
          "slow_cmd 2>&1; echo '__MCP_x__'",
        );
        // No real marker line yet → extraction must return "" (poll should
        // also have returned null upstream and waited for the next cycle).
        expect(out).toBe("");
      });
    });
  });

  describe("file", () => {
    it("paths puts all three sentinels under tmpdir with the same id", () => {
      const { outPath, ecPath, donePath } = filePaths("abcd1234");
      expect(outPath).toMatch(/mcp-abcd1234\.out$/);
      expect(ecPath).toMatch(/mcp-abcd1234\.ec$/);
      expect(donePath).toMatch(/mcp-abcd1234\.done$/);
    });

    it("buildFileCommand groups command, captures exit code, tees output, signals done", () => {
      const wrapped = buildFileCommand(
        "ls /tmp",
        "/tmp/mcp-x.out",
        "/tmp/mcp-x.ec",
        "/tmp/mcp-x.done",
      );
      expect(wrapped).toContain("{ ls /tmp; printf %s \"$?\" > '/tmp/mcp-x.ec'; }");
      expect(wrapped).toContain("2>&1 | tee '/tmp/mcp-x.out'");
      expect(wrapped).toContain(": > '/tmp/mcp-x.done'");
    });

    it("buildFileCommand preserves user pipelines (tee chains after cmd output)", () => {
      const wrapped = buildFileCommand(
        "echo hi | grep h",
        "/tmp/o",
        "/tmp/e",
        "/tmp/d",
      );
      // user's pipeline must appear before the merge-and-tee
      expect(wrapped.indexOf("echo hi | grep h")).toBeLessThan(
        wrapped.indexOf("2>&1 | tee"),
      );
    });
  });

  describe("user_var", () => {
    it("buildVarName uses mcpDone_ prefix", () => {
      expect(buildVarName("abcd1234")).toBe("mcpDone_abcd1234");
    });

    it("outPathFor matches the file strategy out path naming", () => {
      expect(outPathFor("abcd1234")).toMatch(/mcp-abcd1234\.out$/);
    });

    it("ecPathFor matches the file strategy ec path naming", () => {
      expect(ecPathFor("abcd1234")).toMatch(/mcp-abcd1234\.ec$/);
    });

    it("buildUserVarCommand writes exit code inside the subshell so it survives the pipe", () => {
      const wrapped = buildUserVarCommand(
        "ls /tmp",
        "/tmp/mcp-x.out",
        "/tmp/mcp-x.ec",
        "mcpDone_x",
      );
      // exit code must be captured inside the brace group (LHS of the pipe is
      // a subshell — a shell variable set there is gone outside)
      expect(wrapped).toContain(
        "{ ls /tmp; printf %s \"$?\" > '/tmp/mcp-x.ec'; }",
      );
      expect(wrapped).toContain("2>&1 | tee '/tmp/mcp-x.out'");
      expect(wrapped).toContain(
        "printf '\\033]1337;SetUserVar=mcpDone_x=%s\\007'",
      );
      // base64 reads from the ec file rather than a (lost) shell variable
      expect(wrapped).toContain('"$(base64 < \'/tmp/mcp-x.ec\')"');
      expect(wrapped).not.toContain('"$ec"');
    });
  });

  describe("resolveStrategy", () => {
    it("ITERM2_DEFAULT is file (proven robust; user_var requires AppleScript user-var support)", () => {
      expect(ITERM2_DEFAULT).toBe("file");
    });

    it("auto resolves to the iTerm2 default", () => {
      expect(resolveStrategy("auto").name).toBe(ITERM2_DEFAULT);
    });

    it("named choices return the matching strategy", () => {
      expect(resolveStrategy("echo").name).toBe("echo");
      expect(resolveStrategy("file").name).toBe("file");
      expect(resolveStrategy("user_var").name).toBe("user_var");
    });
  });

  describe("pickStrategyForSession", () => {
    it("REMOTE_FALLBACK is echo (only strategy whose sentinel crosses the session boundary)", () => {
      expect(REMOTE_FALLBACK).toBe("echo");
    });

    it("returns the named strategy unchanged when choice is explicit", async () => {
      // Probe must NOT be called for explicit choices — pass a probe that
      // throws so the test fails loudly if it is.
      const probe = async () => {
        throw new Error("probe should not be called for explicit choice");
      };
      const echo = await pickStrategyForSession("sid", "echo", { probe });
      expect(echo.strategy.name).toBe("echo");
      expect(echo.warning).toBeUndefined();

      const file = await pickStrategyForSession("sid", "file", { probe });
      expect(file.strategy.name).toBe("file");
      expect(file.warning).toBeUndefined();
    });

    it("auto picks the iTerm2 default when foreground is a local shell", async () => {
      const probe = async () => "zsh";
      const picked = await pickStrategyForSession("sid", "auto", { probe });
      expect(picked.strategy.name).toBe(ITERM2_DEFAULT);
      expect(picked.warning).toBeUndefined();
    });

    it("auto falls back to echo with a warning when foreground is ssh", async () => {
      const probe = async () => "ssh";
      const picked = await pickStrategyForSession("sid", "auto", { probe });
      expect(picked.strategy.name).toBe("echo");
      expect(picked.warning).toBeDefined();
      expect(picked.warning).toContain("ssh");
      expect(picked.warning).toContain("echo");
    });

    it("auto falls back to echo for docker/kubectl exec sessions too", async () => {
      for (const comm of ["docker", "kubectl", "mosh-client"]) {
        const picked = await pickStrategyForSession("sid", "auto", {
          probe: async () => comm,
        });
        expect(picked.strategy.name).toBe("echo");
        expect(picked.warning).toContain(comm);
      }
    });

    it("auto uses the default when the probe returns null (unknown state)", async () => {
      const picked = await pickStrategyForSession("sid", "auto", {
        probe: async () => null,
      });
      expect(picked.strategy.name).toBe(ITERM2_DEFAULT);
      expect(picked.warning).toBeUndefined();
    });
  });
});
