import test from 'node:test';
import assert from 'node:assert/strict';
import { serverListenHost } from '../src/server/listenHost.js';

test('server listens on loopback unless the container setting is explicit', () => {
  assert.equal(serverListenHost({}), '127.0.0.1');
  assert.equal(serverListenHost({ CLOUDRAG_LISTEN_HOST: '127.0.0.1' }), '127.0.0.1');
  assert.equal(serverListenHost({ CLOUDRAG_LISTEN_HOST: '0.0.0.0' }), '0.0.0.0');
});
test('server rejects any other listen host', () => {
  for (const value of ['', '::', 'localhost', '192.168.1.5', ' 0.0.0.0']) assert.throws(() => serverListenHost({ CLOUDRAG_LISTEN_HOST: value }), /CLOUDRAG_LISTEN_HOST/);
});
