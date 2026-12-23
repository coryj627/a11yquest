// Shared verbatim with standalone tests. Keep this function self-contained.
export async function restrictRequests(page, origin, run) {
  const context = page.context();
  // A normal route continuation can follow redirects without another
  // interception. Inspect one response at a time and refuse redirects.
  await context.routeWebSocket('**/*', socket => {
    run.blockedRequests++;
    return socket.close();
  });
  await context.route('**/*', async route => {
    const request = route.request();
    function block() {
      run.blockedRequests++;
      return route.abort('blockedbyclient');
    }
    if (new URL(request.url()).origin !== origin ||
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return block();
    let response;
    try {
      response = await route.fetch({ maxRedirects: 0, timeout: 15000 });
    } catch (error) {
      // Closing the whole context disposes the HTTP client along with the
      // paused browser request. A failure during an active visit still fails.
      if (context.isClosed()) return;
      throw error;
    }
    if (context.isClosed()) return;
    try {
      if (response.status() >= 300 && response.status() < 400 && response.headers().location) return block();
      await route.fulfill({ response });
    } finally {
      await response.dispose();
    }
  });
}
