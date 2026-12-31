/* SURVIVOR SPARK — static server + accounts API (Heroku Postgres with JSON fallback) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

/* ---------- database layer ---------- */
let pool = null;
if (process.env.DATABASE_URL) {
  try {
    const pg = require('pg');
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 4 });
    pool.on('error', () => {});
  } catch (e) { pool = null; }
}
const JSON_DB = process.env.JSON_DB_PATH || '/tmp/after-earth-db.json';
function readJSON() {
  try { return JSON.parse(fs.readFileSync(JSON_DB, 'utf8')); }
  catch (e) { return { users: [], saves: {}, scores: [] }; }
}
function writeJSON(d) { try { fs.writeFileSync(JSON_DB, JSON.stringify(d)); } catch (e) {} }

let schemaReady = false;
async function ensureSchema() {
  if (!pool || schemaReady) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS ae_users (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, created BIGINT DEFAULT 0)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ae_saves (user_id INT PRIMARY KEY, data TEXT, updated BIGINT DEFAULT 0)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ae_scores (user_id INT PRIMARY KEY, username TEXT, score INT DEFAULT 0, missions INT DEFAULT 0, updated BIGINT DEFAULT 0)`);
  schemaReady = true;
}

/* ---------- auth helpers ---------- */
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
function hashPass(p, salt) {
  salt = salt || crypto.randomBytes(12).toString('hex');
  const h = crypto.scryptSync(p, salt, 32).toString('hex');
  return salt + ':' + h;
}
function checkPass(p, stored) {
  try {
    const [salt, h] = stored.split(':');
    return crypto.scryptSync(p, salt, 32).toString('hex') === h;
  } catch (e) { return false; }
}
function sign(uid) {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  const body = uid + '.' + exp;
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('hex');
  return body + '.' + mac;
}
function verify(token) {
  if (!token) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const body = parts[0] + '.' + parts[1];
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('hex');
  if (mac.length !== parts[2].length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(parts[2]))) return null;
  if (Number(parts[1]) < Date.now()) return null;
  return Number(parts[0]);
}

/* ---------- rate limit ---------- */
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const r = hits.get(ip) || { n: 0, t: now };
  if (now - r.t > 300000) { r.n = 0; r.t = now; }
  r.n++;
  hits.set(ip, r);
  return r.n > 80;
}

/* ---------- data ops ---------- */
async function findUser(username) {
  if (pool) { await ensureSchema(); const r = await pool.query('SELECT id, pass FROM ae_users WHERE username=$1', [username]); return r.rows[0] || null; }
  const d = readJSON(); return d.users.find(u => u.username === username) || null;
}
async function createUser(username, pass) {
  if (pool) { await ensureSchema(); const r = await pool.query('INSERT INTO ae_users (username, pass, created) VALUES ($1,$2,$3) RETURNING id', [username, pass, Date.now()]); return r.rows[0].id; }
  const d = readJSON();
  const id = (d.users.reduce((m, u) => Math.max(m, u.id), 0) || 0) + 1;
  d.users.push({ id, username, pass });
  writeJSON(d);
  return id;
}
async function getSave(uid) {
  if (pool) { await ensureSchema(); const r = await pool.query('SELECT data, updated FROM ae_saves WHERE user_id=$1', [uid]); return r.rows[0] || null; }
  const d = readJSON(); const s = d.saves[uid]; return s ? { data: s.data, updated: s.updated } : null;
}
async function putSave(uid, dataStr, score, missions) {
  if (pool) {
    await ensureSchema();
    await pool.query(`INSERT INTO ae_saves (user_id, data, updated) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET data=$2, updated=$3`, [uid, dataStr, Date.now()]);
    await pool.query(`INSERT INTO ae_scores (user_id, username, score, missions, updated) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO UPDATE SET score=$3, missions=$4, updated=$5`,
      [uid, (JSON.parse(dataStr).name) || '', score, missions, Date.now()]);
    return;
  }
  const d = readJSON();
  const u = d.users.find(x => x.id === uid);
  d.saves[uid] = { data: dataStr, updated: Date.now() };
  const existing = d.scores.find(s => s.user_id === uid);
  if (existing) { existing.score = score; existing.missions = missions; existing.username = u ? u.username : existing.username; existing.updated = Date.now(); }
  else d.scores.push({ user_id: uid, username: u ? u.username : '', score, missions, updated: Date.now() });
  writeJSON(d);
}
async function getLeaderboard() {
  if (pool) { await ensureSchema(); const r = await pool.query('SELECT username, score, missions, updated FROM ae_scores ORDER BY score DESC LIMIT 10'); return r.rows; }
  const d = readJSON();
  return d.scores.slice().sort((a, b) => b.score - a.score).slice(0, 10);
}

/* ---------- http ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };

function sendJSON(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length, 'Cache-Control': 'no-store' });
  res.end(b);
}
function readBody(req, cb) {
  let len = 0; const chunks = [];
  req.on('data', c => { len += c.length; if (len > 65536) { req.destroy(); return; } chunks.push(c); });
  req.on('end', () => {
    try { cb(null, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
    catch (e) { cb(e); }
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0];

  if (url.pathname.startsWith('/api/')) {
    if (limited(ip)) return sendJSON(res, 429, { error: 'slow down' });
    const route = url.pathname.slice(5);

    if (route === 'dbinfo' && req.method === 'GET') {
      return sendJSON(res, 200, { ok: true, db: pool ? 'postgres' : 'json' });
    }

    if (route === 'register' && req.method === 'POST') {
      return readBody(req, async (err, b) => {
        if (err) return sendJSON(res, 400, { error: 'bad json' });
        const u = String(b.u || '').trim().toLowerCase(), p = String(b.p || '');
        if (!/^[a-z0-9_]{3,16}$/.test(u)) return sendJSON(res, 400, { error: 'username: 3-16 letters, numbers, _' });
        if (p.length < 6) return sendJSON(res, 400, { error: 'password must be 6+ characters' });
        try {
          if (await findUser(u)) return sendJSON(res, 409, { error: 'username taken' });
          const id = await createUser(u, hashPass(p));
          return sendJSON(res, 200, { ok: true, token: sign(id), user: u });
        } catch (e) { return sendJSON(res, 500, { error: 'db error' }); }
      });
    }

    if (route === 'login' && req.method === 'POST') {
      return readBody(req, async (err, b) => {
        if (err) return sendJSON(res, 400, { error: 'bad json' });
        const u = String(b.u || '').trim().toLowerCase(), p = String(b.p || '');
        try {
          const user = await findUser(u);
          if (!user || !checkPass(p, user.pass)) return sendJSON(res, 401, { error: 'wrong username or password' });
          return sendJSON(res, 200, { ok: true, token: sign(user.id), user: u });
        } catch (e) { return sendJSON(res, 500, { error: 'db error' }); }
      });
    }

    if (route === 'save' && req.method === 'POST') {
      const uid = verify(String(req.headers.authorization || '').replace('Bearer ', ''));
      if (!uid) return sendJSON(res, 401, { error: 'not signed in' });
      return readBody(req, async (err, b) => {
        if (err || !b.d || typeof b.d !== 'object') return sendJSON(res, 400, { error: 'bad save' });
        try { await putSave(uid, JSON.stringify(b.d), b.d.score | 0, b.d.mission | 0); return sendJSON(res, 200, { ok: true }); }
        catch (e) { return sendJSON(res, 500, { error: 'db error' }); }
      });
    }

    if (route === 'me' && req.method === 'GET') {
      const uid = verify(String(req.headers.authorization || '').replace('Bearer ', ''));
      if (!uid) return sendJSON(res, 401, { error: 'not signed in' });
      try {
        const s = await getSave(uid);
        return sendJSON(res, 200, { ok: true, save: s ? JSON.parse(s.data) : null });
      } catch (e) { return sendJSON(res, 500, { error: 'db error' }); }
    }

    if (route === 'leaderboard' && req.method === 'GET') {
      try { return sendJSON(res, 200, { ok: true, rows: await getLeaderboard() }); }
      catch (e) { return sendJSON(res, 200, { ok: true, rows: [] }); }
    }

    return sendJSON(res, 404, { error: 'no route' });
  }

  /* static */
  let p = decodeURIComponent(url.pathname);
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
    const ext = path.extname(file).toLowerCase();
    const cc = (ext === '.jpg' || ext === '.png' || ext === '.woff2') ? 'public, max-age=3600' : 'no-cache';
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cc });
    res.end(buf);
  });
});
server.listen(PORT, () => console.log('SURVIVOR SPARK server on :' + PORT));
