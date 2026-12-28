// Serves the yard to a browser on this machine, and to nobody else.
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { follow } from './live.js';
import { listingCost } from './pick.js';
import { skillUse, transcripts } from './replay.js';
import { ROOT, shelves } from './shelf.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};
// The yard runs the real gates and the real picker, so these are served as they are.
const SHARED = new Set(['/src/gates.js', '/src/shell.js', '/src/pick.js']);
const YARD = /^\/yard\/(?:[\w-]+\/)?[\w-]+(?:\.[\w-]+)*\.(?:html|js|css|woff2)$/;

export function serve({ port = 4175, extra = [] } = {}) {
  let shelf;
  const loadShelf = async () => {
    // Someone is waiting, and transcripts reach gigabytes, so read only the recent end of each.
    const used = await skillUse(transcripts(20), 32 * 1024 * 1024);
    return shelves({ extra }).map(({ name, description, shelf: from }) => ({
      name,
      description,
      shelf: from,
      cost: listingCost({ name, description, shelf: from }),
      used: used.get(name) ?? 0,
    }));
  };

  const server = createServer(async (request, response) => {
    const refuse = code => response.writeHead(code).end();
    // Transcripts are private. A page elsewhere could point its own domain at 127.0.0.1,
    // so the Host header has to be ours as well as the socket.
    const host = (request.headers.host ?? '').replace(/:\d+$/, '');
    if (!['localhost', '127.0.0.1'].includes(host)) return refuse(403);
    if (request.method !== 'GET') return refuse(405);
    const { pathname } = new URL(request.url, 'http://localhost');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

    if (pathname === '/api/live') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      const stop = follow(event => response.write(`data: ${JSON.stringify(event)}\n\n`));
      request.on('close', stop);
      return;
    }
    if (pathname === '/api/shelf') {
      try {
        const body = JSON.stringify(await (shelf ??= loadShelf()));
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
      } catch (error) {
        shelf = undefined;
        console.error(error.message);
        refuse(500);
      }
      return;
    }
    const path = pathname === '/' ? '/yard/index.html' : pathname;
    if (!SHARED.has(path) && !YARD.test(path)) return refuse(404);
    response.setHeader('Content-Type', TYPES[extname(path)]);
    response.setHeader('Cache-Control', 'no-cache');
    createReadStream(join(ROOT, path))
      .on('error', () => (response.headersSent ? response.destroy() : refuse(404)))
      .pipe(response);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
