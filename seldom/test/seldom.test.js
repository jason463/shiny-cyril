import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { openStore, SeldomError, HARD_CAP, monthKey } from '../lib/core.js';
import { createApp } from '../server.js';

const DEC = new Date('2026-12-03T19:00:00Z');
const JAN = new Date('2027-01-01T00:00:01Z');

function setup(plan = 'free') {
  const store = openStore();
  const user = store.createUser({ name: 'Jason Reyes', email: 'Jason@Example.com', handle: 'jason' }, DEC);
  if (plan !== 'free') store.setPlan(user.id, plan);
  return { store, user };
}
const to = (name) => ({ recipientName: name, recipientOrg: 'Northwind Robotics', note: 'Your teardown of gripper latency changed how I test.' });

test('a free account gets exactly one seal a month', () => {
  const { store, user } = setup();
  const seal = store.issueSeal(user.id, to('Dana Whitfield'), DEC);
  assert.equal(seal.serial, 1);
  assert.equal(seal.allotment, 1);
  assert.throws(() => store.issueSeal(user.id, to('Someone Else'), DEC), (e) => e instanceof SeldomError && e.code === 'exhausted');
  assert.deepEqual(
    (({ used, remaining, allotment }) => ({ used, remaining, allotment }))(store.monthStatus(user.id, DEC)),
    { used: 1, remaining: 0, allotment: 1 },
  );
});

test('a member gets five, and the sixth is refused', () => {
  const { store, user } = setup('member');
  for (let i = 1; i <= HARD_CAP; i++) assert.equal(store.issueSeal(user.id, to(`Person ${i}`), DEC).serial, i);
  assert.throws(() => store.issueSeal(user.id, to('Person 6'), DEC), (e) => e.code === 'exhausted');
  assert.equal(store.listSeals(user.id).length, HARD_CAP);
});

test('the database itself refuses a sixth seal, even if application code is bypassed', () => {
  const { store, user } = setup('member');
  for (let i = 1; i <= HARD_CAP; i++) store.issueSeal(user.id, to(`Person ${i}`), DEC);
  const insert = (serial, allotment) => store.db.prepare(
    `INSERT INTO seals (code, user_id, month, serial, allotment, recipient_name, issued_at, prev_hash, hash, signature)
     VALUES (?, ?, ?, ?, ?, 'X', '2026-12-03T00:00:00.000Z', 'p', 'h', 's')`,
  ).run(`ZZZZ-ZZZZ-ZZZ${serial}`, user.id, monthKey(DEC), serial, allotment);
  assert.throws(() => insert(6, 6), /CHECK constraint failed/);
  assert.throws(() => insert(6, 5), /CHECK constraint failed/);
  assert.throws(() => insert(5, 5), /UNIQUE constraint failed/);
});

test('supply resets on the first of the month and unused seals do not roll over', () => {
  const { store, user } = setup('member');
  store.issueSeal(user.id, to('Only One'), DEC);
  const january = store.monthStatus(user.id, JAN);
  assert.deepEqual([january.month, january.used, january.remaining], ['2027-01', 0, 5]);
  assert.equal(store.issueSeal(user.id, to('New Year'), JAN).serial, 1);
});

test('upgrading mid-month raises the ceiling to five, never past it', () => {
  const { store, user } = setup();
  store.issueSeal(user.id, to('First'), DEC);
  store.setPlan(user.id, 'member');
  for (let i = 2; i <= 5; i++) store.issueSeal(user.id, to(`Person ${i}`), DEC);
  assert.throws(() => store.issueSeal(user.id, to('Sixth'), DEC), (e) => e.code === 'exhausted');
  assert.equal(store.monthAllotment(user.id, '2026-12'), 5);
});

test('seals verify, link into a chain, and tampering is detected', () => {
  const { store, user } = setup('member');
  const first = store.issueSeal(user.id, to('Dana Whitfield'), DEC);
  const second = store.issueSeal(user.id, to('Omar Haddad'), DEC);
  assert.equal(first.prev_hash, 'genesis');
  assert.equal(second.prev_hash, first.hash);
  assert.equal(store.verifySeal(first).ok, true);
  assert.deepEqual(store.verifyChain(user.id), { ok: true, brokenAt: null, count: 2 });

  // A third party can check the exported record with nothing but the public key.
  const exported = store.exportSeal(first);
  assert.equal(crypto.createHash('sha256').update(exported.payload).digest('hex'), exported.hash);
  assert.equal(crypto.verify(null, Buffer.from(exported.hash), exported.public_key, Buffer.from(exported.signature, 'base64url')), true);
  assert.equal(JSON.parse(exported.payload).recipient_name, 'Dana Whitfield');

  store.db.prepare("UPDATE seals SET recipient_name = 'Someone Else' WHERE code = ?").run(first.code);
  assert.equal(store.verifySeal(store.getSeal(first.code)).ok, false);
  assert.equal(store.verifyChain(user.id).brokenAt, first.code);
});

test('opens are counted and the first response stands', () => {
  const { store, user } = setup();
  const seal = store.issueSeal(user.id, to('Dana Whitfield'), DEC);
  store.recordOpen(seal.code, DEC);
  const opened = store.recordOpen(seal.code.toLowerCase().replaceAll('-', ''), JAN);
  assert.equal(opened.open_count, 2);
  assert.equal(opened.first_opened_at, DEC.toISOString());
  assert.equal(store.respond(seal.code, 'interested', DEC).response, 'interested');
  assert.equal(store.respond(seal.code, 'not_now', JAN).response, 'interested');
  assert.throws(() => store.respond(seal.code, 'spam'), (e) => e.code === 'invalid');
});

test('input rules: required name, length limits, handle and email validation', () => {
  const { store, user } = setup();
  assert.throws(() => store.issueSeal(user.id, { recipientName: '  ' }, DEC), (e) => e.code === 'invalid');
  assert.throws(() => store.issueSeal(user.id, { recipientName: 'A', note: 'x'.repeat(281) }, DEC), (e) => e.code === 'invalid');
  assert.equal(store.monthStatus(user.id, DEC).used, 0, 'a rejected seal must not consume supply');
  assert.throws(() => store.createUser({ name: 'A', email: 'jason@example.com', handle: 'other' }), (e) => e.code === 'taken');
  assert.throws(() => store.createUser({ name: 'A', email: 'a@example.com', handle: 'JASON' }), (e) => e.code === 'taken');
  assert.throws(() => store.createUser({ name: 'A', email: 'a@example.com', handle: 'admin' }), (e) => e.code === 'taken');
  assert.throws(() => store.createUser({ name: 'A', email: 'nope', handle: 'fine-handle' }), (e) => e.code === 'invalid');
  assert.throws(() => store.createUser({ name: 'A', email: 'a@example.com', handle: 'x' }), (e) => e.code === 'invalid');
});

test('sign-in links work once and expire', () => {
  const { store, user } = setup();
  const token = store.createLoginToken(user.id, DEC);
  assert.equal(store.consumeLoginToken(token, DEC), user.id);
  assert.equal(store.consumeLoginToken(token, DEC), null);
  const stale = store.createLoginToken(user.id, DEC);
  assert.equal(store.consumeLoginToken(stale, new Date(DEC.getTime() + 21 * 60_000)), null);
  assert.equal(store.consumeLoginToken('made-up', DEC), null);
});

// ---- over HTTP ----

async function withServer(options, fn) {
  const store = openStore();
  const server = http.createServer(createApp({ store, now: () => DEC, ...options }));
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;
  const request = (path, { method = 'GET', form, cookie, headers = {} } = {}) => fetch(base + path, {
    method,
    redirect: 'manual',
    headers: { ...(cookie ? { cookie } : {}), ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  try {
    await fn({ store, base, request });
  } finally {
    server.close();
  }
}

async function signIn(request, form = { name: 'Jason Reyes', email: 'jason@example.com', handle: 'jason' }) {
  const page = await (await request('/signup', { method: 'POST', form })).text();
  const link = page.match(/href="(http[^"]+\/auth\/[^"]+)"/)[1];
  const response = await request(new URL(link).pathname);
  assert.equal(response.status, 303);
  return response.headers.get('set-cookie').split(';')[0];
}

test('full flow: sign up, spend a seal, recipient opens and responds, sender sees it', async () => {
  await withServer({ devMode: true }, async ({ request, store }) => {
    const cookie = await signIn(request);
    const issued = await request('/app/seals', { method: 'POST', cookie, form: { recipientName: 'Dana <b>Whitfield</b>', recipientOrg: 'Northwind', note: 'Because of your talk.' } });
    assert.equal(issued.status, 303);
    const sealPath = issued.headers.get('location');

    const ownView = await (await request(sealPath, { cookie })).text();
    assert.match(ownView, /This is what Dana will see/);
    assert.equal(store.getSeal(sealPath.slice(3)).open_count, 0, 'the sender viewing their own seal is not an open');

    await request(sealPath, { headers: { 'user-agent': 'Slackbot-LinkExpanding 1.0' } });
    assert.equal(store.getSeal(sealPath.slice(3)).open_count, 0, 'link-preview bots are not opens');

    const recipientView = await (await request(sealPath)).text();
    assert.match(recipientView, /Jason Reyes can send one of these a month/);
    assert.match(recipientView, /Verified seal/);
    assert.match(recipientView, /Dana &lt;b&gt;Whitfield&lt;\/b&gt;/, 'recipient name is escaped');
    assert.doesNotMatch(recipientView, /<b>Whitfield<\/b>/);
    assert.equal(store.getSeal(sealPath.slice(3)).open_count, 1);

    assert.equal((await request(`${sealPath}/respond`, { method: 'POST', form: { response: 'interested' } })).status, 303);
    assert.match(await (await request('/app', { cookie })).text(), /Will reply/);

    const second = await request('/app/seals', { method: 'POST', cookie, form: { recipientName: 'Second Person' } });
    assert.equal(second.status, 409);
    assert.match(await second.text(), /used this month/);

    const json = await (await request(`${sealPath}.json`)).json();
    assert.equal(json.verified, true);

    const ledger = await (await request('/u/jason')).text();
    assert.match(ledger, /has sent 1 seal\./);
    assert.match(ledger, /Record intact/);
    assert.doesNotMatch(ledger, /Whitfield/, 'the public record never names recipients');
  });
});

test('signed-out visitors are sent to sign in, unknown seals 404, cross-site posts are refused', async () => {
  await withServer({ devMode: true }, async ({ request }) => {
    assert.equal((await request('/app')).headers.get('location'), '/login');
    assert.equal((await request('/app/seals', { method: 'POST', form: { recipientName: 'X' } })).headers.get('location'), '/login');
    assert.equal((await request('/s/ABCD-EFGH-JKMN')).status, 404);
    assert.equal((await request('/u/nobody')).status, 404);
    assert.equal((await request('/login', { method: 'POST', form: { email: 'a@b.co' }, headers: { origin: 'https://evil.example' } })).status, 403);
  });
});

test('production mode never shows a sign-in link on screen, and login does not reveal who has an account', async () => {
  const sent = [];
  await withServer({ devMode: false, sendEmail: (m) => { sent.push(m); } }, async ({ request }) => {
    const signup = await (await request('/signup', { method: 'POST', form: { name: 'Jason', email: 'jason@example.com', handle: 'jason' } })).text();
    assert.doesNotMatch(signup, /\/auth\//);
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /\/auth\//);
    const known = await (await request('/login', { method: 'POST', form: { email: 'jason@example.com' } })).text();
    const unknown = await (await request('/login', { method: 'POST', form: { email: 'ghost@example.com' } })).text();
    assert.equal(known.replaceAll('jason@', 'x@'), unknown.replaceAll('ghost@', 'x@'));
    assert.equal(sent.length, 2);
    assert.equal((await request('/app/dev-plan', { method: 'POST', form: { plan: 'member' } })).headers.get('location'), '/login');
  });
});

test('the development upgrade switch does not exist in production', async () => {
  const sent = [];
  await withServer({ devMode: false, sendEmail: (m) => { sent.push(m); } }, async ({ request, store }) => {
    await request('/signup', { method: 'POST', form: { name: 'Jason', email: 'jason@example.com', handle: 'jason' } });
    const authPath = new URL(sent[0].text.match(/http\S+\/auth\/\S+/)[0]).pathname;
    const cookie = (await request(authPath)).headers.get('set-cookie').split(';')[0];
    const response = await request('/app/dev-plan', { method: 'POST', cookie, form: { plan: 'member' } });
    assert.equal(response.status, 404);
    assert.equal(store.getUserByHandle('jason').plan, 'free');
  });
});

test('behind a proxy, sign-in rate limits apply per visitor, not to everyone at once', async () => {
  await withServer({ devMode: true, trustProxy: true }, async ({ request }) => {
    const attempt = (ip) => request('/login', { method: 'POST', form: { email: 'a@b.co' }, headers: { 'x-forwarded-for': `9.9.9.9, ${ip}` } });
    for (let i = 0; i < 10; i++) assert.equal((await attempt('203.0.113.1')).status, 200);
    assert.equal((await attempt('203.0.113.1')).status, 429, 'the eleventh attempt from one visitor is refused');
    assert.equal((await attempt('203.0.113.2')).status, 200, 'a different visitor is unaffected');
  });
});

test('a form post is accepted on whatever address the app is served from, and refused from elsewhere', async () => {
  await withServer({ devMode: true, baseUrl: 'https://seldomsent.com' }, async ({ request, base }) => {
    assert.equal((await request('/login', { method: 'POST', form: { email: 'a@b.co' }, headers: { origin: base } })).status, 200);
    assert.equal((await request('/login', { method: 'POST', form: { email: 'a@b.co' }, headers: { origin: 'https://seldomsent.com' } })).status, 403);
    assert.equal((await request('/login', { method: 'POST', form: { email: 'a@b.co' }, headers: { origin: 'not a url' } })).status, 403);
  });
});

test('a failed email send gives a clear message on sign-up and reveals nothing on sign-in', async () => {
  const failing = () => { throw new Error('Email send failed with status 403'); };
  await withServer({ devMode: false, sendEmail: failing }, async ({ request, store }) => {
    const signup = await request('/signup', { method: 'POST', form: { name: 'Jason', email: 'jason@example.com', handle: 'jason' } });
    assert.equal(signup.status, 502);
    assert.match(await signup.text(), /could not send your sign-in email/);
    assert.ok(store.getUserByHandle('jason'), 'the account still exists so they can ask for a new link');
    const known = await request('/login', { method: 'POST', form: { email: 'jason@example.com' } });
    const unknown = await request('/login', { method: 'POST', form: { email: 'ghost@example.com' } });
    assert.deepEqual([known.status, unknown.status], [200, 200]);
  });
});
