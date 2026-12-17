const clients = new Set();

export const SseBroadcaster = {
  connect(req, res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write('retry: 3000\n\n');

    clients.add(res);

    let heartbeat;
    const cleanup = () => {
      clearInterval(heartbeat);
      clients.delete(res);
    };

    heartbeat = setInterval(() => {
      try {
        res.write(':ping\n\n');
      } catch {
        cleanup();
      }
    }, 30_000);

    // A dropped connection can surface as 'error' on res; without a listener that would throw.
    res.on('error', cleanup);
    res.on('close', cleanup);
    req.on('close', cleanup);
  },

  broadcast(event) {
    let payload;
    try {
      payload = `data: ${JSON.stringify(event)}\n\n`;
    } catch (e) {
      console.error('[sse] could not serialise event:', e);
      return;
    }
    for (const res of clients) {
      try {
        res.write(payload);
      } catch {
        clients.delete(res);
      }
    }
  },

  get clientCount() {
    return clients.size;
  },
};
