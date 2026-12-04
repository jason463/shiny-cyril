// Seldom web server. No dependencies: Node's http module and built-in SQLite.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openStore, SeldomError } from './lib/core.js';
import * as views from './lib/views.js';

const SESSION_COOKIE = 'sd_session';
const BOT_AGENTS = /bot|crawler|spider|preview|facebookexternalhit|whatsapp|slack|discord|telegram|skype|embedly|quora|pinterest|vkshare|headless/i;

const CLIENT_JS = `document.addEventListener('click', function (event) {
  var button = event.target.closest('#copyBtn');
  if (!button) return;
  var input = document.getElementById('shareUrl');
  input.select();
  var done = function () { button.textContent = 'Copied'; };
  if (navigator.clipboard) navigator.clipboard.writeText(input.value).then(done, function () { document.execCommand('copy'); done(); });
  else { document.execCommand('copy'); done(); }
});`;

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function readForm(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new SeldomError('invalid', 'That request is too large.'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString('utf8')))));
    req.on('error', reject);
  });
}

/**
 * Build the request handler.
 * @param {{ store: ReturnType<typeof openStore>, devMode?: boolean, baseUrl?: string,
 *           sendEmail?: (message: {to: string, subject: string, text: string}) => Promise<void> | void,
 *           trustProxy?: boolean, now?: () => Date }} options
 *   trustProxy: set when a reverse proxy sits in front, so rate limits use the visitor's address
 *   (the last X-Forwarded-For entry, which the proxy itself appends) instead of the proxy's.
 */
export function createApp({ store, devMode = false, baseUrl = '', sendEmail = null, trustProxy = false, now = () => new Date() }) {
  const attempts = new Map();
  function rateLimited(key, max = 10, windowMs = 10 * 60_000) {
    const cutoff = Date.now() - windowMs;
    const recent = (attempts.get(key) ?? []).filter((t) => t > cutoff);
    recent.push(Date.now());
    attempts.set(key, recent);
    return recent.length > max;
  }

  function send(res, status, body, headers = {}) {
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Cache-Control': 'no-store',
      ...headers,
    });
    res.end(body);
  }
  const redirect = (res, location, headers = {}) => send(res, 303, '', { Location: location, ...headers });
  const message = (res, status, title, text, user = null) =>
    send(res, status, views.messagePage({ title, message: text, user, status }).html);

  function originOf(req) {
    if (baseUrl) return baseUrl.replace(/\/$/, '');
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    return `${proto}://${req.headers.host}`;
  }

  function sessionCookie(req, value, maxAgeSeconds) {
    const secure = originOf(req).startsWith('https://') ? '; Secure' : '';
    return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
  }

  async function deliverLoginLink(req, user) {
    const link = `${originOf(req)}/auth/${store.createLoginToken(user.id, now())}`;
    if (sendEmail) {
      await sendEmail({
        to: user.email,
        subject: 'Your Seldom sign-in link',
        text: `Hi ${user.name},\n\nSign in to Seldom:\n${link}\n\nThis link works once and expires in 20 minutes. If you did not ask for it, ignore this email.`,
      });
      return null;
    }
    return devMode ? link : null;
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    const cookies = parseCookies(req.headers.cookie);
    const user = store.getSessionUser(cookies[SESSION_COOKIE], now());
    const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim() : '';
    const ip = forwarded || req.socket.remoteAddress || 'unknown';

    if (method === 'POST') {
      // Browsers send Origin on cross-site form posts; refuse any that are not ours.
      const origin = req.headers.origin;
      // Compared with the Host header, not BASE_URL, so the app also works on its hosting address.
      let originHost = null;
      try { originHost = new URL(origin).host; } catch { originHost = null; }
      if (origin && origin !== 'null' && originHost !== req.headers.host) {
        return message(res, 403, 'Request refused', 'That form was submitted from another site.');
      }
    }

    if (method === 'GET' && route === '/') return send(res, 200, views.landingPage({ user }));
    if (method === 'GET' && route === '/style.css') {
      return send(res, 200, views.CSS, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
    }
    if (method === 'GET' && route === '/app.js') {
      return send(res, 200, CLIENT_JS, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
    }
    if (method === 'GET' && route === '/healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' });
    if (method === 'GET' && route === '/key') return send(res, 200, store.publicKeyPem, { 'Content-Type': 'text/plain; charset=utf-8' });

    // ---- accounts ----
    if (route === '/signup') {
      if (user) return redirect(res, '/app');
      if (method === 'GET') return send(res, 200, views.signupPage({}));
      if (method === 'POST') {
        const form = await readForm(req);
        if (rateLimited(`auth:${ip}`)) return send(res, 429, views.signupPage({ error: 'Too many attempts. Wait ten minutes and try again.', values: form }));
        try {
          const created = store.createUser(form, now());
          if (!sendEmail && !devMode) {
            return message(res, 503, 'Email is not set up', 'Your account exists, but this server cannot send sign-in links yet.');
          }
          let devLink = null;
          try {
            devLink = await deliverLoginLink(req, created);
          } catch (err) {
            console.error('Sign-in email failed:', err.message);
            return message(res, 502, 'We could not send your sign-in email', 'Your account was created. Go to Sign in and ask for a new link in a few minutes.');
          }
          return send(res, 200, views.checkEmailPage({ email: created.email, devLink }));
        } catch (err) {
          if (err instanceof SeldomError) return send(res, 400, views.signupPage({ error: err.message, values: form }));
          throw err;
        }
      }
    }
    if (route === '/login') {
      if (user) return redirect(res, '/app');
      if (method === 'GET') return send(res, 200, views.loginPage({}));
      if (method === 'POST') {
        const form = await readForm(req);
        if (rateLimited(`auth:${ip}`)) return send(res, 429, views.loginPage({ error: 'Too many attempts. Wait ten minutes and try again.', values: form }));
        const account = store.getUserByEmail(form.email);
        let devLink = null;
        try {
          devLink = account ? await deliverLoginLink(req, account) : null;
        } catch (err) {
          // Logged, not shown: a visible error here would reveal which emails have accounts.
          console.error('Sign-in email failed:', err.message);
        }
        // Same page whether or not the account exists, so this form cannot be used to look people up.
        return send(res, 200, views.checkEmailPage({ email: String(form.email ?? '').trim(), devLink }));
      }
    }
    if (method === 'GET' && route.startsWith('/auth/')) {
      const userId = store.consumeLoginToken(route.slice('/auth/'.length), now());
      if (!userId) return message(res, 400, 'That link has expired', 'Sign-in links work once and last 20 minutes. Ask for a new one.');
      const token = store.createSession(userId, now());
      return redirect(res, '/app', { 'Set-Cookie': sessionCookie(req, token, 30 * 86_400) });
    }
    if (method === 'POST' && route === '/logout') {
      store.deleteSession(cookies[SESSION_COOKIE]);
      return redirect(res, '/', { 'Set-Cookie': sessionCookie(req, '', 0) });
    }

    // ---- signed-in area ----
    if (route === '/app' || route.startsWith('/app/')) {
      if (!user) return redirect(res, '/login');
      const dashboard = (status, error) => send(res, status, views.dashboardPage({
        user: store.getUserById(user.id), status: store.monthStatus(user.id, now()), seals: store.listSeals(user.id), error, devMode,
      }));
      if (method === 'GET' && route === '/app') return dashboard(200);
      if (method === 'POST' && route === '/app/seals') {
        const form = await readForm(req);
        try {
          const seal = store.issueSeal(user.id, form, now());
          return redirect(res, `/s/${seal.code}`);
        } catch (err) {
          if (err instanceof SeldomError) return dashboard(err.code === 'exhausted' ? 409 : 400, err.message);
          throw err;
        }
      }
      if (method === 'GET' && route === '/app/upgrade') return send(res, 200, views.upgradePage({ user, devMode }));
      if (method === 'POST' && route === '/app/dev-plan' && devMode) {
        const form = await readForm(req);
        store.setPlan(user.id, form.plan === 'member' ? 'member' : 'free');
        return redirect(res, '/app');
      }
    }

    // ---- public seal and record pages ----
    const sealMatch = route.match(/^\/s\/([A-Za-z0-9-]{12,16})(\.json|\/respond)?$/);
    if (sealMatch) {
      const [, code, suffix] = sealMatch;
      let seal = store.getSeal(code);
      if (!seal) return message(res, 404, 'No such seal', 'This code is not in the Seldom record. Treat the message it came with as unverified.', user);
      const sender = store.getUserById(seal.user_id);
      if (suffix === '.json' && method === 'GET') {
        return send(res, 200, JSON.stringify({ ...store.exportSeal(seal), verified: store.verifySeal(seal).ok }, null, 2), {
          'Content-Type': 'application/json; charset=utf-8',
        });
      }
      const viewerIsSender = Boolean(user && user.id === seal.user_id);
      if (suffix === '/respond' && method === 'POST') {
        const form = await readForm(req);
        if (viewerIsSender) return redirect(res, `/s/${seal.code}`);
        try {
          store.respond(seal.code, form.response, now());
        } catch (err) {
          if (!(err instanceof SeldomError)) throw err;
        }
        return redirect(res, `/s/${seal.code}`);
      }
      if (!suffix && method === 'GET') {
        const isBot = BOT_AGENTS.test(req.headers['user-agent'] ?? '');
        if (!viewerIsSender && !isBot && req.method !== 'HEAD') seal = store.recordOpen(seal.code, now());
        return send(res, 200, views.sealPage({
          seal, sender, viewerIsSender,
          allotment: store.monthAllotment(seal.user_id, seal.month),
          senderLedger: store.ledger(seal.user_id),
          verification: store.verifySeal(seal),
          exported: store.exportSeal(seal),
          shareUrl: `${originOf(req)}/s/${seal.code}`,
        }));
      }
    }
    const ledgerMatch = method === 'GET' && route.match(/^\/u\/([A-Za-z0-9-]{3,30})$/);
    if (ledgerMatch) {
      const owner = store.getUserByHandle(ledgerMatch[1]);
      if (!owner) return message(res, 404, 'Nobody here', 'There is no Seldom record under that name.', user);
      return send(res, 200, views.ledgerPage({ owner, ledger: store.ledger(owner.id), chain: store.verifyChain(owner.id), user }));
    }

    return message(res, 404, 'Page not found', 'That address does not exist on Seldom.', user);
  }

  return (req, res) => {
    handle(req, res).catch((err) => {
      if (err instanceof SeldomError) return message(res, 400, 'That did not work', err.message);
      console.error(err);
      if (!res.headersSent) message(res, 500, 'Something went wrong', 'The error has been logged. Try again in a moment.');
      else res.end();
    });
  };
}

// ---- startup ----

function loadSigningKey(dataDir) {
  if (process.env.SELDOM_PRIVATE_KEY) return process.env.SELDOM_PRIVATE_KEY.replace(/\\n/g, '\n');
  const file = path.join(dataDir, 'signing-key.pem');
  if (!fs.existsSync(file)) {
    const { privateKey } = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    console.log(`Created a new signing key at ${file}. Back it up: seals cannot be verified without it.`);
  }
  return fs.readFileSync(file, 'utf8');
}

function resendMailer(apiKey, from) {
  return async ({ to, subject, text }) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text }),
    });
    if (!response.ok) throw new Error(`Email send failed with status ${response.status}`);
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const dataDir = path.resolve(process.env.SELDOM_DATA_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), 'data'));
  fs.mkdirSync(dataDir, { recursive: true });
  const devMode = process.env.NODE_ENV !== 'production';
  const store = openStore({ path: path.join(dataDir, 'seldom.db'), privateKeyPem: loadSigningKey(dataDir) });
  const sendEmail = process.env.RESEND_API_KEY && process.env.SELDOM_FROM
    ? resendMailer(process.env.RESEND_API_KEY, process.env.SELDOM_FROM)
    : null;
  const port = Number(process.env.PORT ?? 3000);
  const trustProxy = process.env.SELDOM_TRUST_PROXY === '1';
  http.createServer(createApp({ store, devMode, baseUrl: process.env.BASE_URL ?? '', sendEmail, trustProxy })).listen(port, () => {
    console.log(`Seldom is running on http://localhost:${port}${devMode ? ' (development mode: sign-in links are shown on screen)' : ''}`);
    if (!devMode && !sendEmail) console.warn('RESEND_API_KEY and SELDOM_FROM are not set, so nobody can sign in.');
  });
}
