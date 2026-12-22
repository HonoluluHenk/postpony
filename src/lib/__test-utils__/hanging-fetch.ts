/** Never settles until the request's signal aborts, then rejects with its reason, as `fetch` does. */
export function hangUntilAborted(init?: RequestInit): Promise<never> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal;
    signal?.addEventListener('abort', () => {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- `reason` is typed any; fetch rejects with it as is
      reject(signal.reason);
    });
  });
}
