export class AppleScriptError extends Error {
  constructor(
    message: string,
    public readonly stderr: string,
  ) {
    super(message);
    this.name = "AppleScriptError";
  }
}

export class SessionNotFoundError extends AppleScriptError {
  constructor(public readonly sessionId: string) {
    super(
      `Session not found: ${sessionId}`,
      `Session not found: ${sessionId}`,
    );
    this.name = "SessionNotFoundError";
  }
}
