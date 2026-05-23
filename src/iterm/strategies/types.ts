export type MarkerStrategyName = "echo" | "file" | "user_var";

export interface RunResult {
  output: string;
  exit_code: number | null;
}

export interface RunHandle {
  readonly strategy: MarkerStrategyName;
  readonly id: string;
  readonly sessionId: string;
}

export interface MarkerStrategy {
  readonly name: MarkerStrategyName;

  start(
    sessionId: string,
    userCommand: string,
  ): Promise<{ wrappedCommand: string; handle: RunHandle }>;

  poll(handle: RunHandle): Promise<RunResult | null>;

  partial(handle: RunHandle): Promise<string>;

  cleanup(handle: RunHandle): Promise<void>;
}
