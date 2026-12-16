import { createServer } from 'node:http';

export async function site(t, serve) {
  const requests = [];
  const server = createServer(async (req, res) => {
    if (t) requests.push(req.url);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(await serve(req.url, res, req));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t?.after(() => server.close());
  return { requests, url: 'http://127.0.0.1:' + server.address().port + '/' };
}
