export interface SessionInfo {
  session_id: string;
  window_id: number;
  tab_index: number;
  tty: string;
  columns: number;
  rows: number;
  name?: string;
  profile_name?: string;
}

export interface TabInfo {
  tab_index: number;
  sessions: SessionInfo[];
}

export interface WindowInfo {
  window_id: number;
  tabs: TabInfo[];
}

export interface WindowTree {
  windows: WindowInfo[];
}
