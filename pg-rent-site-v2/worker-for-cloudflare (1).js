/* PG Rent API
   Accounts (register, log in) and cloud storage for the PG Rent Register app.
   Runs on Cloudflare Workers.

   Needs:  a KV namespace bound to this worker with the variable name  PG_KV
   Secret: REG_CODE  (optional but recommended). People must type it to register.
*/

const SITE = 'https://lively-unit-f523.paarthag2008.workers.dev';
const ITER = 50000;                       // password hashing rounds
const MAX_BODY = 2 * 1024 * 1024;
const NAME_RE = /^[a-z0-9_.]{3,20}$/;

class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra || {};
  }
}

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => Uint8Array.from(h.match(/.{2}/g) || [], (x) => parseInt(x, 16));
const sha256hex = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function pbkdf2(password, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter || ITER }, key, 256));
}

// Compares two strings without stopping at the first difference.
function same(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

const cleanName = (s) => String(s || '').trim().toLowerCase();

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'too_big', 'That is too much data to save.');
  try {
    const j = JSON.parse(text || '{}');
    if (j && typeof j === 'object' && !Array.isArray(j)) return j;
  } catch (e) { /* falls through */ }
  throw new HttpError(400, 'bad_request', 'The request could not be read.');
}

// Simple try counters kept in KV, used to slow down password guessing.
async function count(env, key) { return Number(await env.PG_KV.get(key)) || 0; }
async function bump(env, key, ttl) { await env.PG_KV.put(key, String(1 + (await count(env, key))), { expirationTtl: ttl }); }

async function newSession(env, name) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.PG_KV.put('sess:' + (await sha256hex(token)), JSON.stringify({ u: name }));  // no expiry: stays logged in until the user logs out
  return token;
}

async function whoIs(request, env) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') || '');
  if (!m) throw new HttpError(401, 'signed_out', 'Please log in again.');
  const sessKey = 'sess:' + (await sha256hex(m[1]));
  const s = await env.PG_KV.get(sessKey, 'json');
  if (!s || !s.u) throw new HttpError(401, 'signed_out', 'Please log in again.');
  return { name: s.u, sessKey };
}

async function checkPassword(env, name, password) {
  const rec = NAME_RE.test(name) ? await env.PG_KV.get('user:' + name, 'json') : null;
  // Work is done even for unknown names, so timing does not reveal who has an account.
  const hash = await pbkdf2(String(password).slice(0, 200), rec ? unhex(rec.salt) : new Uint8Array(16), rec && rec.iter);
  return !!rec && String(password).length <= 200 && same(hash, rec.hash);
}

async function register(request, env, ip) {
  const b = await readJson(request);
  const name = cleanName(b.username);
  const password = String(b.password || '');
  if ((await count(env, 'rl:reg:' + ip)) >= 10) {
    throw new HttpError(429, 'too_many', 'Too many sign-up attempts. Try again in an hour.');
  }
  if (env.REG_CODE && !same(String(b.code || '').trim(), env.REG_CODE)) {
    await bump(env, 'rl:reg:' + ip, 3600);
    throw new HttpError(403, 'bad_code', 'The registration code is not correct.');
  }
  if (!NAME_RE.test(name)) {
    throw new HttpError(400, 'bad_username', 'Username must be 3 to 20 letters, numbers, dots or underscores.');
  }
  if (password.length < 8 || password.length > 200) {
    throw new HttpError(400, 'bad_password', 'Password must be at least 8 characters.');
  }
  if (await env.PG_KV.get('user:' + name)) {
    throw new HttpError(409, 'exists', 'That username is already taken. Pick another one.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await env.PG_KV.put('user:' + name, JSON.stringify({
    salt: hex(salt), hash: await pbkdf2(password, salt, ITER), iter: ITER, created: new Date().toISOString(),
  }));
  await bump(env, 'rl:reg:' + ip, 3600);
  return { user: name, token: await newSession(env, name) };
}

async function login(request, env, ip) {
  const b = await readJson(request);
  const name = cleanName(b.username);
  const userKey = 'fail:u:' + name;
  const ipKey = 'fail:ip:' + ip;
  if ((await count(env, userKey)) >= 8 || (await count(env, ipKey)) >= 40) {
    throw new HttpError(429, 'too_many', 'Too many wrong tries. Wait 15 minutes and try again.');
  }
  if (!(await checkPassword(env, name, b.password || ''))) {
    await bump(env, userKey, 900);
    await bump(env, ipKey, 900);
    throw new HttpError(401, 'bad_credentials', 'Wrong username or password.');
  }
  await env.PG_KV.delete(userKey);
  return { user: name, token: await newSession(env, name) };
}

async function changePassword(request, env) {
  const { name } = await whoIs(request, env);
  const b = await readJson(request);
  const userKey = 'fail:u:' + name;
  if ((await count(env, userKey)) >= 8) {
    throw new HttpError(429, 'too_many', 'Too many wrong tries. Wait 15 minutes and try again.');
  }
  if (!(await checkPassword(env, name, b.old || ''))) {
    await bump(env, userKey, 900);
    throw new HttpError(401, 'bad_credentials', 'Your current password is not correct.');
  }
  const next = String(b.next || '');
  if (next.length < 8 || next.length > 200) {
    throw new HttpError(400, 'bad_password', 'The new password must be at least 8 characters.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rec = (await env.PG_KV.get('user:' + name, 'json')) || {};
  await env.PG_KV.put('user:' + name, JSON.stringify({
    ...rec, salt: hex(salt), hash: await pbkdf2(next, salt, ITER), iter: ITER,
  }));
  await env.PG_KV.delete(userKey);
  return { ok: true };
}

async function getData(request, env) {
  const { name } = await whoIs(request, env);
  const rec = await env.PG_KV.get('data:' + name, 'json');
  return rec ? { state: rec.state, rev: rec.rev || 0 } : { state: null, rev: 0 };
}

async function putData(request, env) {
  const { name } = await whoIs(request, env);
  const b = await readJson(request);
  const st = b.state;
  if (!st || typeof st !== 'object' || typeof st.pg !== 'string' || !Array.isArray(st.rooms) ||
      !Array.isArray(st.tenants) || !st.paid || typeof st.paid !== 'object' || Array.isArray(st.paid)) {
    throw new HttpError(400, 'bad_data', 'That data does not look like a PG register.');
  }
  const rev = Number(st.rev) || 0;
  const cur = await env.PG_KV.get('data:' + name, 'json');
  if (cur && (cur.rev || 0) > rev) {
    throw new HttpError(409, 'conflict', 'A newer copy is already saved.', { state: cur.state, rev: cur.rev });
  }
  await env.PG_KV.put('data:' + name, JSON.stringify({ state: st, rev, saved: new Date().toISOString() }));
  return { ok: true, rev };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowed = [SITE].concat(String(env.EXTRA_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean));
    let cors = {};
    if (origin) {
      if (!allowed.includes(origin)) return new Response('Origin not allowed', { status: 403 });
      cors = {
        'Access-Control-Allow-Origin': origin,
        'Vary': 'Origin',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Max-Age': '86400',
      };
    }
    const reply = (body, status) => new Response(JSON.stringify(body), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors },
    });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      const path = url.pathname.replace(/\/+$/, '') || '/';
      const m = request.method;

      // Open this address in a browser to check the setup.
      if (path === '/' && m === 'GET') {
        return reply({ ok: true, app: 'PG Rent API', storageConnected: !!env.PG_KV, registrationCodeSet: !!env.REG_CODE });
      }
      if (!env.PG_KV) {
        throw new HttpError(500, 'no_storage', 'Cloud storage is not connected yet.');
      }
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

      if (path === '/api/info' && m === 'GET') return reply({ needsCode: !!env.REG_CODE });
      if (path === '/api/register' && m === 'POST') return reply(await register(request, env, ip));
      if (path === '/api/login' && m === 'POST') return reply(await login(request, env, ip));
      if (path === '/api/logout' && m === 'POST') {
        const { sessKey } = await whoIs(request, env);
        await env.PG_KV.delete(sessKey);
        return reply({ ok: true });
      }
      if (path === '/api/password' && m === 'POST') return reply(await changePassword(request, env));
      if (path === '/api/data' && m === 'GET') return reply(await getData(request, env));
      if (path === '/api/data' && m === 'PUT') return reply(await putData(request, env));
      throw new HttpError(404, 'not_found', 'Not found.');
    } catch (e) {
      if (e instanceof HttpError) return reply({ error: e.code, message: e.message, ...e.extra }, e.status);
      return reply({ error: 'server', message: 'Something went wrong on the server. Try again.' }, 500);
    }
  },
};
