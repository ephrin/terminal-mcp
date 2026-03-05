import type { SessionInfo, WindowTree } from "../types.js";

export function parseSessionInfo(raw: string): SessionInfo {
  const parts = raw.trim().split("|");
  if (parts.length < 6) {
    throw new Error(`Invalid session info format: ${raw}`);
  }
  return {
    session_id: parts[0],
    window_id: parseInt(parts[1], 10),
    tab_index: parseInt(parts[2], 10),
    tty: parts[3],
    columns: parseInt(parts[4], 10),
    rows: parseInt(parts[5], 10),
    name: parts[6] || undefined,
    profile_name: parts[7] || undefined,
  };
}

export function parseWindowTree(raw: string): WindowTree {
  const tree: WindowTree = { windows: [] };
  if (!raw.trim()) return tree;

  const windowMap = new Map<
    number,
    Map<number, SessionInfo[]>
  >();

  const lines = raw.trim().split("\\n");
  for (const line of lines) {
    if (!line.startsWith("SESSION:")) continue;
    const data = line.slice("SESSION:".length);
    const parts = data.split("|");
    if (parts.length < 7) continue;

    const session: SessionInfo = {
      session_id: parts[0],
      window_id: parseInt(parts[1], 10),
      tab_index: parseInt(parts[2], 10),
      tty: parts[3],
      columns: parseInt(parts[4], 10),
      rows: parseInt(parts[5], 10),
      name: parts[6] || undefined,
    };

    if (!windowMap.has(session.window_id)) {
      windowMap.set(session.window_id, new Map());
    }
    const tabs = windowMap.get(session.window_id)!;
    if (!tabs.has(session.tab_index)) {
      tabs.set(session.tab_index, []);
    }
    tabs.get(session.tab_index)!.push(session);
  }

  for (const [windowId, tabs] of windowMap) {
    const tabInfos = [];
    for (const [tabIndex, sessions] of tabs) {
      tabInfos.push({ tab_index: tabIndex, sessions });
    }
    tabInfos.sort((a, b) => a.tab_index - b.tab_index);
    tree.windows.push({ window_id: windowId, tabs: tabInfos });
  }

  return tree;
}

export function parseContents(raw: string): string {
  return raw.replace(/\s+$/, "");
}
