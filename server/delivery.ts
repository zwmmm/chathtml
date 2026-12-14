export function queueUnavailableBeforeSend(error: unknown): boolean {
  // This SDK guard runs before constructing or sending the request. A server
  // error or lost response gives no equivalent guarantee.
  return error instanceof Error &&
    error.message === "Update the Paseo host to queue a message behind a running turn without an agent sender." &&
    /\bat [\w.]*\.activeTurnBehaviorForHost\b/.test(error.stack ?? "");
}
