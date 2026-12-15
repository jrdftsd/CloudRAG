// Loopback by default. The container image sets 0.0.0.0 so that Docker can
// forward the port, which compose.yaml publishes on the host's loopback only.
export function serverListenHost(env = process.env) {
  const host = env.CLOUDRAG_LISTEN_HOST ?? '127.0.0.1';
  if (!['127.0.0.1', '0.0.0.0'].includes(host)) throw new Error('CLOUDRAG_LISTEN_HOST must be 127.0.0.1 or 0.0.0.0.');
  return host;
}
