// Handful core: accounts, the monthly seal supply, and the signed ledger.
// Everything that makes a seal scarce lives here, behind one small API.

import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

/** Nobody gets more than this many seals in a calendar month. Also enforced by the database. */
export const HARD_CAP = 5;
export const ALLOTMENT = { free: 1, member: 5 };
export const RESPONSES = ['interested', 'not_now'];

const LOGIN_TOKEN_MINUTES = 20;
const SESSION_DAYS = 30;
const RESERVED_HANDLES = new Set([
  'app', 'api', 'auth', 'login', 'logout', 'signup', 'admin', 'handful', 'key', 'style',
  'static', 'about', 'help', 'support', 'terms', 'privacy', 'pricing', 'upgrade', 'u', 's',
]);

export class HandfulError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export function nextMonthStart(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

// Seal codes are read aloud and typed by hand sometimes, so no 0/O or 1/I/L.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newSealCode() {
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

function clean(value, max, field, { required = false } = {}) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (required && !text) throw new HandfulError('invalid', `${field} is required.`);
  if (text.length > max) throw new HandfulError('invalid', `${field} must be ${max} characters or fewer.`);
  return text;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'member')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seals (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  month TEXT NOT NULL,
  serial INTEGER NOT NULL CHECK (serial BETWEEN 1 AND ${HARD_CAP}),
  allotment INTEGER NOT NULL CHECK (allotment BETWEEN 1 AND ${HARD_CAP}),
  recipient_name TEXT NOT NULL,
  recipient_org TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  issued_at TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  signature TEXT NOT NULL,
  first_opened_at TEXT,
  open_count INTEGER NOT NULL DEFAULT 0,
  response TEXT CHECK (response IN ('interested', 'not_now')),
  responded_at TEXT,
  UNIQUE (user_id, month, serial),
  CHECK (serial <= allotment)
);
CREATE INDEX IF NOT EXISTS seals_by_user ON seals (user_id, id);
`;

/**
 * Open a Handful store.
 * @param {{ path?: string, privateKeyPem?: string }} options
 *   path: SQLite file (":memory:" for tests). privateKeyPem: Ed25519 signing key; a throwaway
 *   key is generated when omitted, which is only suitable for tests.
 */
export function openStore({ path = ':memory:', privateKeyPem } = {}) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);

  const privateKey = privateKeyPem
    ? crypto.createPrivateKey(privateKeyPem)
    : crypto.generateKeyPairSync('ed25519').privateKey;
  const publicKey = crypto.createPublicKey(privateKey);
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' });

  const q = (sql) => db.prepare(sql);

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // ---- accounts ----

  function createUser({ name, email, handle }, now = new Date()) {
    const cleanName = clean(name, 60, 'Name', { required: true });
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 200) {
      throw new HandfulError('invalid', 'Enter a valid email address.');
    }
    const cleanHandle = String(handle ?? '').trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(cleanHandle)) {
      throw new HandfulError('invalid', 'Handles are 3 to 30 letters, numbers or hyphens.');
    }
    if (RESERVED_HANDLES.has(cleanHandle)) {
      throw new HandfulError('taken', 'That handle is reserved. Pick another.');
    }
    if (q('SELECT 1 FROM users WHERE email = ?').get(cleanEmail)) {
      throw new HandfulError('taken', 'That email already has an account. Sign in instead.');
    }
    if (q('SELECT 1 FROM users WHERE handle = ?').get(cleanHandle)) {
      throw new HandfulError('taken', 'That handle is taken. Pick another.');
    }
    const info = q('INSERT INTO users (handle, name, email, created_at) VALUES (?, ?, ?, ?)')
      .run(cleanHandle, cleanName, cleanEmail, now.toISOString());
    return getUserById(Number(info.lastInsertRowid));
  }

  const getUserById = (id) => q('SELECT * FROM users WHERE id = ?').get(id) ?? null;
  const getUserByHandle = (handle) =>
    q('SELECT * FROM users WHERE handle = ?').get(String(handle ?? '').toLowerCase()) ?? null;
  const getUserByEmail = (email) =>
    q('SELECT * FROM users WHERE email = ?').get(String(email ?? '').trim().toLowerCase()) ?? null;

  function setPlan(userId, plan) {
    if (!(plan in ALLOTMENT)) throw new HandfulError('invalid', 'Unknown plan.');
    q('UPDATE users SET plan = ? WHERE id = ?').run(plan, userId);
    return getUserById(userId);
  }

  // ---- sign-in links and sessions (only hashes are stored) ----

  function createLoginToken(userId, now = new Date()) {
    const raw = randomToken();
    const expires = new Date(now.getTime() + LOGIN_TOKEN_MINUTES * 60_000);
    q('INSERT INTO login_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(sha256(raw), userId, expires.toISOString());
    return raw;
  }

  function consumeLoginToken(raw, now = new Date()) {
    return transaction(() => {
      const row = q('SELECT * FROM login_tokens WHERE token_hash = ?').get(sha256(String(raw)));
      if (!row || row.used || row.expires_at < now.toISOString()) return null;
      q('UPDATE login_tokens SET used = 1 WHERE token_hash = ?').run(row.token_hash);
      return row.user_id;
    });
  }

  function createSession(userId, now = new Date()) {
    const raw = randomToken();
    const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
    q('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(sha256(raw), userId, expires.toISOString());
    return raw;
  }

  function getSessionUser(raw, now = new Date()) {
    if (!raw) return null;
    const row = q('SELECT * FROM sessions WHERE token_hash = ?').get(sha256(String(raw)));
    if (!row || row.expires_at < now.toISOString()) return null;
    return getUserById(row.user_id);
  }

  function deleteSession(raw) {
    if (raw) q('DELETE FROM sessions WHERE token_hash = ?').run(sha256(String(raw)));
  }

  // ---- the supply ----

  /** How many seals this person has used and has left in the month containing `now`. */
  function monthStatus(userId, now = new Date()) {
    const user = getUserById(userId);
    const month = monthKey(now);
    const row = q('SELECT COUNT(*) AS used, MAX(allotment) AS shown FROM seals WHERE user_id = ? AND month = ?')
      .get(userId, month);
    const planAllotment = ALLOTMENT[user.plan];
    return {
      month,
      used: row.used,
      // What recipients were told this month; never shrinks if the plan is downgraded mid-month.
      allotment: Math.max(planAllotment, row.shown ?? 0),
      remaining: Math.max(0, planAllotment - row.used),
      resetsAt: nextMonthStart(now).toISOString(),
    };
  }

  function sealPayload(user, seal) {
    // Field order is fixed here on purpose: this exact JSON string is what gets hashed and signed.
    return JSON.stringify({
      v: 1,
      code: seal.code,
      sender: user.handle,
      month: seal.month,
      serial: seal.serial,
      allotment: seal.allotment,
      recipient_name: seal.recipient_name,
      recipient_org: seal.recipient_org,
      note: seal.note,
      issued_at: seal.issued_at,
      prev: seal.prev_hash,
    });
  }

  /** Spend one seal. Throws HandfulError('exhausted') when this month's supply is gone. */
  function issueSeal(userId, { recipientName, recipientOrg = '', note = '' }, now = new Date()) {
    const fields = {
      recipient_name: clean(recipientName, 80, 'Recipient name', { required: true }),
      recipient_org: clean(recipientOrg, 80, 'Organization'),
      note: clean(note, 280, 'Your note'),
    };
    return transaction(() => {
      const user = getUserById(userId);
      if (!user) throw new HandfulError('invalid', 'Unknown account.');
      const month = monthKey(now);
      const allotment = ALLOTMENT[user.plan];
      const { used } = q('SELECT COUNT(*) AS used FROM seals WHERE user_id = ? AND month = ?').get(userId, month);
      if (used >= allotment) {
        throw new HandfulError(
          'exhausted',
          allotment >= HARD_CAP
            ? `You have used all ${HARD_CAP} seals for this month. Nobody can buy a sixth.`
            : 'You have used this month\'s seal.',
        );
      }
      const last = q('SELECT hash FROM seals WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId);
      const seal = {
        ...fields,
        code: newSealCode(),
        month,
        serial: used + 1,
        allotment,
        issued_at: now.toISOString(),
        prev_hash: last ? last.hash : 'genesis',
      };
      seal.hash = sha256(sealPayload(user, seal));
      seal.signature = crypto.sign(null, Buffer.from(seal.hash), privateKey).toString('base64url');
      q(`INSERT INTO seals (code, user_id, month, serial, allotment, recipient_name, recipient_org, note,
           issued_at, prev_hash, hash, signature)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(seal.code, userId, seal.month, seal.serial, seal.allotment, seal.recipient_name,
          seal.recipient_org, seal.note, seal.issued_at, seal.prev_hash, seal.hash, seal.signature);
      return getSeal(seal.code);
    });
  }

  function normalizeCode(code) {
    const raw = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return raw.length === 12 ? `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}` : null;
  }

  function getSeal(code) {
    const normalized = normalizeCode(code);
    if (!normalized) return null;
    return q('SELECT * FROM seals WHERE code = ?').get(normalized) ?? null;
  }

  /** The allotment a seal's month ended up with (the largest any seal that month was issued under). */
  function monthAllotment(userId, month) {
    return q('SELECT MAX(allotment) AS a FROM seals WHERE user_id = ? AND month = ?').get(userId, month).a;
  }

  function recordOpen(code, now = new Date()) {
    const seal = getSeal(code);
    if (!seal) return null;
    q('UPDATE seals SET open_count = open_count + 1, first_opened_at = COALESCE(first_opened_at, ?) WHERE id = ?')
      .run(now.toISOString(), seal.id);
    return getSeal(code);
  }

  /** Record the recipient's answer. The first answer stands. */
  function respond(code, response, now = new Date()) {
    if (!RESPONSES.includes(response)) throw new HandfulError('invalid', 'Unknown response.');
    const seal = getSeal(code);
    if (!seal) throw new HandfulError('not_found', 'No such seal.');
    if (!seal.response) {
      q('UPDATE seals SET response = ?, responded_at = ? WHERE id = ? AND response IS NULL')
        .run(response, now.toISOString(), seal.id);
    }
    return getSeal(code);
  }

  const listSeals = (userId) => q('SELECT * FROM seals WHERE user_id = ? ORDER BY id DESC').all(userId);

  /** Public record of how many seals someone has spent, month by month. No recipient details. */
  function ledger(userId) {
    const months = q(`SELECT month, COUNT(*) AS used, MAX(allotment) AS allotment
                      FROM seals WHERE user_id = ? GROUP BY month ORDER BY month DESC`).all(userId);
    const total = months.reduce((sum, m) => sum + m.used, 0);
    return { months, total };
  }

  // ---- verification ----

  /** Recompute a seal's hash from its stored fields and check the signature. */
  function verifySeal(seal) {
    const user = getUserById(seal.user_id);
    const hashOk = sha256(sealPayload(user, seal)) === seal.hash;
    let signatureOk = false;
    try {
      signatureOk = crypto.verify(null, Buffer.from(seal.hash), publicKey, Buffer.from(seal.signature, 'base64url'));
    } catch {
      signatureOk = false;
    }
    return { ok: hashOk && signatureOk, hashOk, signatureOk };
  }

  /** Check every seal a person has ever sent, and that each one links to the one before it. */
  function verifyChain(userId) {
    const seals = q('SELECT * FROM seals WHERE user_id = ? ORDER BY id ASC').all(userId);
    let prev = 'genesis';
    for (const seal of seals) {
      if (seal.prev_hash !== prev || !verifySeal(seal).ok) return { ok: false, brokenAt: seal.code, count: seals.length };
      prev = seal.hash;
    }
    return { ok: true, brokenAt: null, count: seals.length };
  }

  /** Everything a third party needs to check a seal without trusting this server's pages. */
  function exportSeal(seal) {
    const user = getUserById(seal.user_id);
    return {
      payload: sealPayload(user, seal),
      hash: seal.hash,
      signature: seal.signature,
      algorithm: 'Ed25519 over the lowercase hex SHA-256 of payload',
      public_key: publicKeyPem,
    };
  }

  return {
    db, publicKeyPem,
    createUser, getUserById, getUserByHandle, getUserByEmail, setPlan,
    createLoginToken, consumeLoginToken, createSession, getSessionUser, deleteSession,
    monthStatus, issueSeal, getSeal, monthAllotment, recordOpen, respond, listSeals, ledger,
    verifySeal, verifyChain, exportSeal,
    close: () => db.close(),
  };
}
