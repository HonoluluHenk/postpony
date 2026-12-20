import { connect, type Socket } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { takeBlockedRequests } from './no-network';

/** Resolves once the socket is closed, so no handle outlives the test. */
function closed(socket: Socket): Promise<void> {
  return new Promise((resolve) => {
    socket.on('error', () => undefined);
    socket.on('close', () => {
      resolve();
    });
  });
}

describe('no-network test guard (vitest setup file)', () => {
  afterEach(() => {
    // The guard fails a test that tried the network; drain what this spec triggered on purpose.
    takeBlockedRequests();
  });

  it('rejects a fetch to an external host and records it', async () => {
    await expect(fetch('https://www.click-tt.ch/index.htm'))
      .rejects
      .toThrow('Blocked network access to https://www.click-tt.ch/index.htm');
    expect(takeBlockedRequests())
      .toEqual(['https://www.click-tt.ch/index.htm']);
  });

  it('throws on a socket to an external host, by options or by port and host', () => {
    expect(() => connect({host: 'example.com', port: 443}))
      .toThrow('Blocked network access to socket example.com');
    expect(() => connect(80, 'example.com'))
      .toThrow('Blocked network access to socket example.com');
    expect(takeBlockedRequests())
      .toEqual(['socket example.com', 'socket example.com']);
  });

  it('lets loopback hosts and local sockets through', async () => {
    // Port 9 (discard) on loopback is normally closed: the connection is refused, not blocked.
    await expect(fetch('http://127.0.0.1:9/'))
      .rejects
      .toThrow('fetch failed');
    await closed(connect(9));
    await closed(connect({host: 'game-scheduler.localhost', port: 9}));
    await closed(connect({host: '::1', port: 9}));
    await closed(connect({path: '/nonexistent/no-network.sock'}));
    expect(takeBlockedRequests())
      .toEqual([]);
  });
});
