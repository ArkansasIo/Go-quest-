// Join tickets: how the realm server hands a signed-in player to a world server.
//
// The realm (which owns accounts) signs a short-lived ticket naming the account, the realm and
// the world; the world server checks the signature with the same secret (GBQ_WORLD_SECRET) and
// accepts each ticket once. The world server never sees passwords or session tokens.
//
//   ticket = base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, that first part))
//   payload = { v: 1, uid, name, realmId, worldId, iat, exp, nonce }
'use strict';
const crypto = require('crypto');

const TICKET_VERSION = 1;
const TICKET_TTL_MS = 60 * 1000;
const MIN_SECRET_LENGTH = 32;

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const sign = (secret, body) => b64(crypto.createHmac('sha256', secret).update(body).digest());

/** A usable shared secret: at least 32 characters. */
const secretIsValid = (secret) => typeof secret === 'string' && secret.length >= MIN_SECRET_LENGTH;

/** Signs a ticket for one account to join one world. */
function issueTicket(secret, { uid, name, realmId, worldId }, now = Date.now(), ttlMs = TICKET_TTL_MS) {
  if (!secretIsValid(secret)) throw new Error(`The world secret must be at least ${MIN_SECRET_LENGTH} characters.`);
  const payload = { v: TICKET_VERSION, uid: String(uid), name: String(name).slice(0, 16), realmId: String(realmId), worldId: String(worldId),
    iat: now, exp: now + ttlMs, nonce: crypto.randomBytes(12).toString('hex') };
  const body = b64(JSON.stringify(payload));
  return { ticket: `${body}.${sign(secret, body)}`, expiresAt: payload.exp, payload };
}

/**
 * Checks a ticket's signature, version and expiry. Returns { ok: true, payload } or { ok: false, error }.
 * Single use is the caller's job (see createNonceCache), because only it knows which tickets it has seen.
 */
function verifyTicket(secret, ticket, now = Date.now()) {
  if (!secretIsValid(secret)) return { ok: false, error: 'This world server has no valid secret.' };
  if (typeof ticket !== 'string' || ticket.length > 2048 || !/^[\w-]+\.[\w-]+$/.test(ticket)) return { ok: false, error: 'Malformed ticket.' };
  const [body, sig] = ticket.split('.');
  const want = Buffer.from(sign(secret, body)), got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return { ok: false, error: 'The ticket signature is not valid.' };
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch (e) { return { ok: false, error: 'Malformed ticket.' }; }
  if (!payload || payload.v !== TICKET_VERSION) return { ok: false, error: 'Unsupported ticket version.' };
  for (const k of ['uid', 'name', 'realmId', 'worldId', 'nonce']) if (typeof payload[k] !== 'string' || !payload[k]) return { ok: false, error: 'Malformed ticket.' };
  if (!Number.isFinite(payload.exp) || payload.exp <= now) return { ok: false, error: 'The ticket has expired; ask the realm for a new one.' };
  if (!Number.isFinite(payload.iat) || payload.iat > now + 30e3) return { ok: false, error: 'The ticket is from the future; check the server clocks.' };
  return { ok: true, payload };
}

/** Remembers used ticket nonces until their tickets expire, so a ticket cannot be replayed. */
function createNonceCache() {
  const seen = new Map(); // nonce -> exp
  return {
    /** True the first time a nonce is used, false afterwards. */
    use(nonce, exp, now = Date.now()) {
      for (const [n, e] of seen) if (e <= now) seen.delete(n);
      if (seen.has(nonce)) return false;
      seen.set(nonce, exp);
      return true;
    },
    get size() { return seen.size; },
  };
}

module.exports = { TICKET_TTL_MS, MIN_SECRET_LENGTH, secretIsValid, issueTicket, verifyTicket, createNonceCache };
