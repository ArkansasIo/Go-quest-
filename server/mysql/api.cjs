'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { URL } = require('node:url');
const { WebSocketServer } = require('ws');
const { RoomHub, roomIdIsValid } = require('./rooms.cjs');

const GAME_NAME = 'LANTERNS OF AELMOOR';
const MAX_BODY_BYTES = 1024 * 1024;
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const json = (res, status, value) => {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
  });
  res.end(JSON.stringify(value));
};

const readJson = req => new Promise((resolve, reject) => {
  const chunks = [];
  let length = 0;
  let tooLarge = false;
  req.on('data', chunk => {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      tooLarge = true;
      chunks.length = 0;
      return;
    }
    if (!tooLarge) chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooLarge) return reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
    try {
      const value = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return reject(Object.assign(new Error('Request body must be a JSON object.'), { status: 400 }));
      }
      resolve(value);
    } catch {
      reject(Object.assign(new Error('Request body must contain valid JSON.'), { status: 400 }));
    }
  });
  req.on('error', reject);
});

const tokenFrom = req => {
  const authorization = req.headers.authorization || '';
  return authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
};

const resolveClientFile = (clientDir, pathname) => {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  if (relative.includes('\0')) return undefined;
  if (relative.endsWith('/')) relative += 'index.html';
  const file = path.resolve(clientDir, `.${relative}`);
  return file === clientDir || file.startsWith(`${clientDir}${path.sep}`) ? file : undefined;
};

function createApiServer({ repository, clientDir = path.resolve(__dirname, '../../dist'), realmName = 'LOCAL REALM',
  allowedOrigins = [], roomHub = new RoomHub() }) {
  const origins = new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:8787',
    'http://127.0.0.1:8787',
    ...allowedOrigins,
  ].filter(Boolean));
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY_BYTES });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const origin = req.headers.origin;
    if (origin && !origins.has(origin)) return json(res, 403, { error: 'This origin is not allowed.' });
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Max-Age': '600' });
      return res.end();
    }

    if (!url.pathname.startsWith('/api/')) return serveClient(res, clientDir, url.pathname);
    try {
      if (url.pathname === '/api/health' && req.method === 'GET') {
        return json(res, 200, {
          ok: true, game: GAME_NAME, realm: realmName,
          players: roomHub.playerCount, accounts: await repository.countAccounts(),
        });
      }
      if (url.pathname === '/api/realms' && req.method === 'GET') {
        return json(res, 200, { realms: [{ id: 'local', name: realmName, type: 'PvE', status: 'online' }] });
      }
      if (url.pathname === '/api/register' && req.method === 'POST') {
        const { username, password } = await readJson(req);
        const result = await repository.register(username, password);
        return json(res, 201, result);
      }
      if (url.pathname === '/api/login' && req.method === 'POST') {
        const { username, password } = await readJson(req);
        return json(res, 200, await repository.login(username, password));
      }

      const token = tokenFrom(req);
      const session = await repository.resolveSession(token);
      if (!session) return json(res, 401, { error: 'Log in first.' });
      if (url.pathname === '/api/logout' && req.method === 'POST') {
        await repository.logout(session.token);
        return json(res, 200, { ok: true });
      }
      if (url.pathname === '/api/me' && req.method === 'GET') {
        const slots = await repository.listSaves(session.account.id);
        return json(res, 200, { account: session.account, slots: slots.filter(Boolean).map(save => save.slot), role: 'player' });
      }
      if (url.pathname === '/api/saves' && req.method === 'GET') {
        return json(res, 200, { slots: await repository.listSaves(session.account.id) });
      }
      const match = url.pathname.match(/^\/api\/saves\/(\d+)$/);
      if (match) {
        const slot = Number(match[1]);
        if (!Number.isInteger(slot) || slot < 0 || slot > 2) return json(res, 400, { error: 'Save slot must be 0, 1 or 2.' });
        if (req.method === 'GET') {
          const state = await repository.getSave(session.account.id, slot);
          return state === undefined ? json(res, 404, { error: 'That save slot is empty.' }) : json(res, 200, { state });
        }
        if (req.method === 'PUT') {
          const { state } = await readJson(req);
          if (!state || typeof state !== 'object' || Array.isArray(state)) return json(res, 400, { error: 'Save state must be an object.' });
          return json(res, 200, { saved: await repository.putSave(session.account.id, slot, state) });
        }
        if (req.method === 'DELETE') {
          await repository.deleteSave(session.account.id, slot);
          return json(res, 200, { ok: true });
        }
      }
      return json(res, 404, { error: 'Not found.' });
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error('MySQL API request failed:', error);
      return json(res, status, { error: status === 500 ? 'The backend could not complete the request.' : error.message });
    }
  });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const origin = req.headers.origin;
    if (url.pathname !== '/ws' || (origin && !origins.has(origin))) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, client => wss.emit('connection', client, req));
  });

  wss.on('connection', socket => {
    let authenticated = false;
    let authenticating = false;
    const timeout = setTimeout(() => socket.close(1008, 'Authentication timed out'), 5000);
    socket.on('message', async raw => {
      if (authenticated) return;
      if (authenticating) {
        socket.close(1008, 'Wait for authentication to finish');
        return;
      }
      authenticating = true;
      try {
        if (raw.length > 4096) throw Object.assign(new Error('Invalid authentication.'), { status: 401 });
        const data = JSON.parse(raw.toString('utf8'));
        if (data?.type !== 'authenticate' || typeof data.token !== 'string' || !roomIdIsValid(data.room)) {
          throw Object.assign(new Error('Authentication and a valid room are required.'), { status: 401 });
        }
        const session = await repository.resolveSession(data.token);
        if (!session) throw Object.assign(new Error('Log in first.'), { status: 401 });
        if (socket.readyState !== 1) return;
        const result = roomHub.join(socket, data.room, session.account);
        if (!result.ok) throw Object.assign(new Error(result.error), { status: 400 });
        authenticated = true;
        clearTimeout(timeout);
        socket.send(JSON.stringify({ type: 'ready', room: data.room }));
      } catch (error) {
        if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'error', error: error.message }));
        socket.close(1008, 'Authentication failed');
      }
    });
    socket.once('close', () => clearTimeout(timeout));
    socket.once('error', () => clearTimeout(timeout));
  });

  return {
    server,
    roomHub,
    listen(port = 8787, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          resolve(server.address());
        });
      });
    },
    async close() {
      roomHub.closeAll();
      await new Promise(resolve => server.close(() => resolve()));
      await new Promise(resolve => wss.close(() => resolve()));
      if (typeof repository.close === 'function') await repository.close();
    },
  };
}

function serveClient(res, clientDir, pathname) {
  const resolvedDir = path.resolve(clientDir);
  const file = resolveClientFile(resolvedDir, pathname);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    return res.end('Not found.');
  }
  fs.readFile(file, (error, contents) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      return res.end(pathname === '/' ? 'Build the browser client with `npm run build` first.' : 'Not found.');
    }
    const type = MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600',
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(contents);
  });
}

module.exports = { createApiServer, MAX_BODY_BYTES, readJson, resolveClientFile };
