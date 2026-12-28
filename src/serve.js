// Serves the helm to a browser on this machine, and to nobody else.
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { redact } from './gates.js';
import { folder, follow } from './live.js';
import { INDEX, notes, slug } from './notes.js';
import { listingCost } from './pick.js';
import { skillUse, transcripts } from './replay.js';
import { ROOT, shelves } from './shelf.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};
// The helm runs the real gates and the real picker, so these are served as they are.
const SHARED = new Set(['/src/gates.js', '/src/shell.js', '/src/pick.js']);
const HELM = /^\/helm\/(?:[\w-]+\/)?[\w-]+(?:\.[\w-]+)*\.(?:html|js|css|woff2)$/;

/** Every memory note but the indexes. Links are positions in this list. */
async function loadNotes() {
  const all = notes().filter(n => n.name !== INDEX);
  // A folder that is gone leaves only a name with dashes for slashes. Take off what it shares with
  // the folders that are still there.
  const parents = [...new Set(all.map(n => n.home && slug(dirname(n.home))))]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const called = ({ home, project }) => {
    if (home) return folder(home);
    const parent = parents.find(p => project.startsWith(`${p}-`));
    return parent ? project.slice(parent.length + 1) : project;
  };
  const at = new Map(all.map((n, i) => [`${n.project}/${n.name}`, i]));
  return all.map(({ project, name, description, home, links, missing }) => ({
    project: called({ home, project }),
    name: name.slice(0, -3),
    description: redact(description),
    links: links.map(l => at.get(`${project}/${l}`)).filter(i => i !== undefined),
    missing: missing.map(redact),
  }));
}

export function serve({ port = 4175, extra = [] } = {}) {
  const loadShelf = () =>
    shelves({ extra }).map(({ name, description, shelf: from }) => ({
      name,
      description,
      shelf: from,
      cost: listingCost({ name, description, shelf: from }),
    }));
  // Someone is waiting, and transcripts reach gigabytes, so read only the recent end of each.
  const loadUsed = async () =>
    Object.fromEntries(await skillUse(transcripts(20), 32 * 1024 * 1024));

  // Lists that take seconds to read, so each is read once.
  const lists = { '/api/shelf': loadShelf, '/api/used': loadUsed, '/api/notes': loadNotes };
  const read = {};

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
    if (Object.hasOwn(lists, pathname)) {
      try {
        const body = JSON.stringify(await (read[pathname] ??= lists[pathname]()));
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
      } catch (error) {
        delete read[pathname];
        console.error(error.message);
        refuse(500);
      }
      return;
    }
    const path = pathname === '/' ? '/helm/index.html' : pathname;
    if (!SHARED.has(path) && !HELM.test(path)) return refuse(404);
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
