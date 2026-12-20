/**
 * Vitest setup file (both projects, see vitest.config.ts): tests never reach the
 * network (CODING_STANDARDS.md, Testing). `fetch` and, on Node, every TCP socket
 * (node:http/https, undici, database clients all end in `Socket#connect`) to a
 * non-loopback host throw. Each blocked attempt is also recorded and fails the
 * test in `afterEach`, so code that swallows the error can't hide it.
 */
import type { Socket } from 'node:net';
import { afterEach } from 'vitest';

// ponytail: module-level list, fine for a per-worker setup file; drained after every test.
const blocked: string[] = [];

/** Returns and clears the requests blocked since the last call. */
export function takeBlockedRequests(): string[] {
  return blocked.splice(0);
}

function isLoopbackHost(host: string): boolean {
  const name = host.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    name === 'localhost' || name.endsWith('.localhost') || name === '::1' || name.startsWith('127.')
  );
}

function blockedError(target: string): Error {
  blocked.push(target);
  return new Error(
    `Blocked network access to ${target}: tests never reach the network; use the click-tt fixtures or a stub (CODING_STANDARDS.md, Testing)`,
  );
}

const realFetch = globalThis.fetch;
globalThis.fetch = function guardedFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  // A relative URL means the page's own (loopback) origin.
  const url = new URL(input instanceof Request ? input.url : input, 'http://localhost/');
  if (!isLoopbackHost(url.hostname)) {
    return Promise.reject(blockedError(url.href));
  }
  return realFetch(input, init);
};

/** The host a `Socket#connect` call dials; `undefined` for a local (Unix/IPC) socket path. */
function dialledHost(args: readonly unknown[]): string | undefined {
  const [first, second] = args;
  // net.connect() hands over its normalized [options, callback] pair.
  const options: unknown = Array.isArray(first) ? first[0] : first;
  if (typeof options === 'number') {
    return typeof second === 'string' ? second : 'localhost';
  }
  if (typeof options !== 'object' || options === null || 'path' in options) {
    return undefined;
  }
  return 'host' in options && typeof options.host === 'string' ? options.host : 'localhost';
}

// In the browser project there is no `process`: only the fetch guard applies there
// (Chromium also resolves no host but localhost, see vitest.config.ts).
if (typeof process !== 'undefined') {
  const socketProto = process.getBuiltinModule('node:net').Socket.prototype;
  // eslint-disable-next-line @typescript-eslint/unbound-method -- re-applied below with the socket as `this`
  const realConnect = socketProto.connect;
  socketProto.connect = function guardedConnect(this: Socket, ...args: unknown[]): Socket {
    const host = dialledHost(args);
    if (host !== undefined && !isLoopbackHost(host)) {
      throw blockedError(`socket ${host}`);
    }
    Reflect.apply(realConnect, this, args);
    return this; // what Socket#connect returns
  };
}

afterEach(() => {
  const attempts = takeBlockedRequests();
  if (attempts.length > 0) {
    throw new Error(
      `Test tried to reach the network: ${attempts.join(', ')}. Tests never fetch external resources; use the click-tt fixtures or a stub (CODING_STANDARDS.md, Testing).`,
    );
  }
});
