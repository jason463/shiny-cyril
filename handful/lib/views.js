// Server-rendered pages. Every dynamic value goes through esc().

import { HARD_CAP, ALLOTMENT } from './core.js';

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthLabel = (key) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const monthName = (key) => MONTHS[Number(key.slice(5, 7)) - 1];
const dateLabel = (iso) => {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const timeLabel = (iso) => `${dateLabel(iso)}, ${iso.slice(11, 16)} UTC`;
const firstName = (name) => name.split(' ')[0];
const numberWord = (n) => ['zero', 'one', 'two', 'three', 'four', 'five'][n] ?? String(n);

export const CSS = `
:root {
  /* Layout: one narrow column, like a postal form; the postmark sits on the card's corner. */
  --paper: #eef1f5; --card: #ffffff; --ink: #121a2e; --muted: #55607a; --line: #cfd6e1;
  --stamp: #c81e3a; --ok: #17734f; --tint: #f6f8fb;
  --display: "Bricolage Grotesque", "Avenir Next", "Segoe UI", sans-serif;
  --body: "IBM Plex Sans", "Segoe UI", system-ui, sans-serif;
  --mono: "IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, monospace;
}
@media (prefers-color-scheme: dark) {
  :root { --paper: #0f1524; --card: #182036; --ink: #e9edf6; --muted: #9aa6c0; --line: #2b3653;
    --stamp: #ff5a70; --ok: #4cc79a; --tint: #131a2c; color-scheme: dark; }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 var(--body); }
a { color: inherit; text-underline-offset: 3px; }
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible, summary:focus-visible {
  outline: 3px solid var(--stamp); outline-offset: 2px; }
.wrap { max-width: 680px; margin: 0 auto; padding: 0 20px 64px; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 0; }
.brand { font: 700 20px/1 var(--display); text-decoration: none; letter-spacing: -0.01em; }
.brand i { font-style: normal; color: var(--stamp); }
.top nav { display: flex; gap: 16px; align-items: center; font-size: 14px; }
.top form { margin: 0; }
h1 { font: 700 clamp(30px, 6.5vw, 44px)/1.08 var(--display); letter-spacing: -0.02em; margin: 0; text-wrap: balance; }
h2 { font: 700 22px/1.2 var(--display); letter-spacing: -0.01em; margin: 0; text-wrap: balance; }
p { margin: 0; }
.lede { font-size: 18px; color: var(--muted); max-width: 58ch; }
.stack { display: flex; flex-direction: column; gap: 16px; }
.stack-lg { display: flex; flex-direction: column; gap: 32px; }
.eyebrow { font: 500 12px/1.3 var(--mono); letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 6px; padding: 24px; position: relative; }
.muted { color: var(--muted); }
.small { font-size: 14px; }
.mono { font-family: var(--mono); }
.btn { display: inline-block; font: 600 16px/1 var(--body); padding: 14px 20px; border-radius: 4px; border: 1px solid var(--ink);
  background: var(--ink); color: var(--paper); text-decoration: none; cursor: pointer; }
.btn.ghost { background: transparent; color: var(--ink); }
.btn.stamp { background: var(--stamp); border-color: var(--stamp); color: #fff; }
.btn[disabled] { opacity: 0.45; cursor: not-allowed; }
.btn-link { background: none; border: 0; padding: 0; font: inherit; color: inherit; text-decoration: underline; cursor: pointer; }
.row { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
label { display: block; font-weight: 600; font-size: 14px; margin-bottom: 6px; }
input[type=text], input[type=email], textarea { width: 100%; font: 16px/1.4 var(--body); color: var(--ink);
  background: var(--tint); border: 1px solid var(--line); border-radius: 4px; padding: 12px; }
textarea { min-height: 96px; resize: vertical; }
.hint { font-size: 13px; color: var(--muted); margin-top: 6px; }
.notice { border-left: 4px solid var(--stamp); background: var(--tint); padding: 12px 16px; border-radius: 0 4px 4px 0; }
.notice.ok { border-color: var(--ok); }
.supply { display: flex; gap: 10px; align-items: center; }
.dot { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--stamp); }
.dot.used { background: var(--stamp); }
.dot.locked { border-style: dashed; border-color: var(--line); }
.postmark { width: 132px; height: 132px; color: var(--stamp); transform: rotate(-9deg); flex: none; }
.postmark text { font-family: var(--mono); fill: currentColor; }
.seal-head { display: flex; gap: 20px; align-items: flex-start; justify-content: space-between; }
.facts { display: grid; grid-template-columns: max-content 1fr; gap: 8px 20px; margin: 0; font-size: 15px; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; font-variant-numeric: tabular-nums; }
blockquote { margin: 0; padding: 4px 0 4px 16px; border-left: 3px solid var(--ink); font-size: 18px; line-height: 1.45; }
.rules { display: grid; gap: 12px; padding: 0; margin: 0; list-style: none; }
.rules li { padding-left: 16px; border-left: 2px solid var(--line); }
.rules b { display: block; }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.list li { display: grid; grid-template-columns: 1fr auto; gap: 4px 16px; padding: 14px 0; border-top: 1px solid var(--line); }
.list li:first-child { border-top: 0; }
.pill { font: 500 12px/1 var(--mono); padding: 5px 8px; border-radius: 999px; border: 1px solid var(--line); white-space: nowrap; align-self: start; }
.pill.ok { border-color: var(--ok); color: var(--ok); }
.pill.stamp { border-color: var(--stamp); color: var(--stamp); }
.copybox { display: flex; gap: 8px; }
.copybox input { font-family: var(--mono); font-size: 14px; }
details { font-size: 14px; }
details pre { white-space: pre-wrap; word-break: break-all; font: 12px/1.5 var(--mono); background: var(--tint); padding: 12px; border-radius: 4px; }
.ledger-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 16px; padding: 12px 0; border-top: 1px solid var(--line); }
.ledger-row:first-child { border-top: 0; }
.ledger-row .dot { width: 18px; height: 18px; }
footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid var(--line); font-size: 14px; color: var(--muted); }
@media (max-width: 480px) {
  .seal-head { flex-direction: column-reverse; }
  .postmark { width: 108px; height: 108px; }
  .facts { grid-template-columns: 1fr; gap: 2px; }
  .facts dd { margin-bottom: 10px; }
}
`;

function layout({ title, user, body, description = '' }) {
  const nav = user
    ? `<a href="/app">Your seals</a><form method="post" action="/logout"><button class="btn-link" type="submit">Sign out</button></form>`
    : `<a href="/login">Sign in</a>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<div class="wrap">
<header class="top"><a class="brand" href="/">Handful<i>.</i></a><nav>${nav}</nav></header>
<main>${body}</main>
<footer>Handful seals are limited to ${HARD_CAP} per person per month. Nobody can buy more.</footer>
</div>
</body>
</html>`;
}

let markId = 0;
export function postmark(serial, allotment, month) {
  const id = `ring-${++markId}`;
  const ring = `HANDFUL · ${monthLabel(month).toUpperCase()} · VERIFIED SEAL · `;
  return `<svg class="postmark" viewBox="0 0 200 200" role="img" aria-label="Seal ${serial} of ${allotment}, ${esc(monthLabel(month))}">
<defs><path id="${id}" d="M100,100 m-76,0 a76,76 0 1,1 152,0 a76,76 0 1,1 -152,0"/></defs>
<circle cx="100" cy="100" r="95" fill="none" stroke="currentColor" stroke-width="3"/>
<circle cx="100" cy="100" r="60" fill="none" stroke="currentColor" stroke-width="1.5"/>
<text font-size="13"><textPath href="#${id}" textLength="470" lengthAdjust="spacing">${esc(ring)}</textPath></text>
<text x="100" y="112" text-anchor="middle" font-size="46" font-weight="500">${serial}/${allotment}</text>
<text x="100" y="134" text-anchor="middle" font-size="11" letter-spacing="2">THIS MONTH</text>
</svg>`;
}

function supplyDots(used, planAllotment) {
  let out = '';
  for (let i = 1; i <= HARD_CAP; i++) {
    const cls = i <= used ? 'dot used' : i <= planAllotment ? 'dot' : 'dot locked';
    out += `<span class="${cls}"></span>`;
  }
  return out;
}

// ---- public pages ----

export function landingPage({ user }) {
  const body = `<div class="stack-lg">
<section class="stack">
  <p class="eyebrow">A message you can only send ${numberWord(HARD_CAP)} times a month</p>
  <h1>Anyone can send a thousand messages. You get a handful.</h1>
  <p class="lede">A Handful seal is a link you attach to a cold email, a job application or a pitch. It proves to the reader that you could only send ${numberWord(HARD_CAP)} this month, and that you spent one on them.</p>
  <div class="row">
    <a class="btn stamp" href="${user ? '/app' : '/signup'}">${user ? 'Go to your seals' : 'Claim your handful'}</a>
    <a class="btn ghost" href="/login">Sign in</a>
  </div>
</section>
<section class="card stack">
  <h2>How a seal works</h2>
  <ul class="rules">
    <li><b>The supply is fixed.</b> Members get ${ALLOTMENT.member} seals each calendar month, free accounts get ${ALLOTMENT.free}. Unused seals expire.</li>
    <li><b>Nobody can buy more.</b> There is no sixth seal at any price. That limit is the whole product.</li>
    <li><b>Each seal names its reader.</b> It carries their name and your reason for choosing them, so it cannot be reused for anyone else.</li>
    <li><b>Anyone can check it.</b> The link opens a page that shows which seal it is, who sent it and when, with a signature that can be verified independently.</li>
  </ul>
</section>
<section class="stack">
  <h2>Why it gets read</h2>
  <p>Writing a personal-sounding message used to take effort, so effort meant interest. Software now writes thousands of them for free, and readers have stopped believing any of it. A hard limit is the one signal software cannot produce more of.</p>
  <p class="muted">Closed systems already use this. Medical residency applicants get a fixed number of program signals, and some hiring platforms let candidates flag one top-choice job a month. Handful makes the same signal work anywhere a link can go.</p>
</section>
</div>`;
  return layout({ title: 'Handful', user, body, description: 'A verifiable seal you can only send five times a month.' });
}

export function signupPage({ error, values = {} }) {
  const body = `<div class="stack-lg"><section class="stack">
  <h1>Claim your handful</h1>
  <p class="lede">Free accounts get ${numberWord(ALLOTMENT.free)} seal a month. Members get ${numberWord(ALLOTMENT.member)}.</p>
  ${error ? `<p class="notice">${esc(error)}</p>` : ''}
  <form class="card stack" method="post" action="/signup">
    <div><label for="name">Your name</label><input id="name" name="name" type="text" maxlength="60" required value="${esc(values.name)}" autocomplete="name">
      <p class="hint">Shown to the people you send seals to.</p></div>
    <div><label for="email">Email</label><input id="email" name="email" type="email" maxlength="200" required value="${esc(values.email)}" autocomplete="email"></div>
    <div><label for="handle">Handle</label><input id="handle" name="handle" type="text" maxlength="30" required pattern="[a-zA-Z0-9][a-zA-Z0-9\\-]{1,28}[a-zA-Z0-9]" value="${esc(values.handle)}" autocapitalize="none">
      <p class="hint">Your public record lives at /u/your-handle.</p></div>
    <div><button class="btn stamp" type="submit">Email me a sign-in link</button></div>
  </form>
  <p class="small muted">Already have an account? <a href="/login">Sign in</a>.</p>
</section></div>`;
  return layout({ title: 'Claim your handful', body });
}

export function loginPage({ error, values = {} }) {
  const body = `<div class="stack-lg"><section class="stack">
  <h1>Sign in</h1>
  ${error ? `<p class="notice">${esc(error)}</p>` : ''}
  <form class="card stack" method="post" action="/login">
    <div><label for="email">Email</label><input id="email" name="email" type="email" maxlength="200" required value="${esc(values.email)}" autocomplete="email"></div>
    <div><button class="btn" type="submit">Email me a sign-in link</button></div>
  </form>
  <p class="small muted">New here? <a href="/signup">Claim your handful</a>.</p>
</section></div>`;
  return layout({ title: 'Sign in to Handful', body });
}

export function checkEmailPage({ email, devLink }) {
  const body = `<div class="stack-lg"><section class="stack">
  <h1>Check your email</h1>
  <p class="lede">If ${esc(email)} has an account, a sign-in link is on its way. It works once and expires in 20 minutes.</p>
  ${devLink ? `<div class="notice stack"><p><b>Development mode.</b> Email sending is not configured, so here is the link:</p><p><a href="${esc(devLink)}">Sign in now</a></p></div>` : ''}
</section></div>`;
  return layout({ title: 'Check your email', body });
}

export function messagePage({ title, message, user, status }) {
  const body = `<div class="stack-lg"><section class="stack"><h1>${esc(title)}</h1><p class="lede">${esc(message)}</p>
  <div><a class="btn ghost" href="/">Back to Handful</a></div></section></div>`;
  return { html: layout({ title, user, body }), status };
}

// ---- signed-in pages ----

function sealStatusPill(seal) {
  if (seal.response === 'interested') return '<span class="pill ok">Will reply</span>';
  if (seal.response === 'not_now') return '<span class="pill">Not right now</span>';
  if (seal.first_opened_at) return '<span class="pill stamp">Opened</span>';
  return '<span class="pill">Not opened yet</span>';
}

export function dashboardPage({ user, status, seals, error, devMode }) {
  const planAllotment = ALLOTMENT[user.plan];
  const resets = dateLabel(status.resetsAt);
  const supplyLine = status.remaining > 0
    ? `${status.remaining} of ${planAllotment} left for ${monthName(status.month)}`
    : `None left for ${monthName(status.month)}`;
  const form = status.remaining > 0
    ? `<form class="card stack" method="post" action="/app/seals">
    <h2>Spend a seal</h2>
    <div><label for="recipientName">Who is it for?</label><input id="recipientName" name="recipientName" type="text" maxlength="80" required placeholder="Dana Whitfield">
      <p class="hint">Their name appears on the seal, so it only works for them.</p></div>
    <div><label for="recipientOrg">Where do they work? (optional)</label><input id="recipientOrg" name="recipientOrg" type="text" maxlength="80" placeholder="Northwind Robotics"></div>
    <div><label for="note">Why them?</label><textarea id="note" name="note" maxlength="280" placeholder="One or two honest sentences. They read this first."></textarea>
      <p class="hint">Up to 280 characters.</p></div>
    <div class="row"><button class="btn stamp" type="submit">Spend 1 seal</button><span class="small muted">This cannot be undone.</span></div>
  </form>`
    : `<div class="card stack"><h2>That is all of them</h2>
    <p>${planAllotment >= HARD_CAP
      ? `You have spent all ${numberWord(HARD_CAP)} seals for ${monthName(status.month)}. Nobody can buy a sixth, including you.`
      : `Free accounts get ${numberWord(planAllotment)} seal a month, and you have spent it.`} New seals arrive on ${resets}.</p>
    ${planAllotment < HARD_CAP ? `<div><a class="btn" href="/app/upgrade">See membership</a></div>` : ''}</div>`;
  const history = seals.length
    ? `<ul class="list">${seals.map((s) => `<li>
        <div><a href="/s/${esc(s.code)}"><b>${esc(s.recipient_name)}</b></a>${s.recipient_org ? `, ${esc(s.recipient_org)}` : ''}
          <div class="small muted">No. ${s.serial} for ${esc(monthLabel(s.month))} · sent ${esc(dateLabel(s.issued_at))}</div></div>
        ${sealStatusPill(s)}</li>`).join('')}</ul>`
    : `<p class="muted">Nothing sent yet. Your first seal will show up here with its link.</p>`;
  const body = `<div class="stack-lg">
<section class="stack">
  <p class="eyebrow">${esc(monthLabel(status.month))} · ${user.plan === 'member' ? 'Member' : 'Free account'}</p>
  <h1>${esc(supplyLine)}</h1>
  <div class="supply" aria-hidden="true">${supplyDots(status.used, planAllotment)}</div>
  <p class="small muted">Unused seals expire. New ones arrive ${resets}. Your public record: <a href="/u/${esc(user.handle)}">/u/${esc(user.handle)}</a></p>
  ${error ? `<p class="notice">${esc(error)}</p>` : ''}
</section>
${form}
<section class="card stack"><h2>Sent</h2>${history}</section>
${user.plan === 'free' ? `<p class="small muted">Want the full handful? <a href="/app/upgrade">See membership</a>.</p>` : ''}
${devMode && user.plan === 'member' ? `<form method="post" action="/app/dev-plan"><input type="hidden" name="plan" value="free"><button class="btn-link small" type="submit">Development: switch back to free</button></form>` : ''}
</div>`;
  return layout({ title: 'Your seals', user, body });
}

export function upgradePage({ user, devMode }) {
  const body = `<div class="stack-lg"><section class="stack">
  <h1>The full handful</h1>
  <p class="lede">Membership raises your monthly supply from ${numberWord(ALLOTMENT.free)} seal to ${numberWord(ALLOTMENT.member)}. That is the ceiling for everyone.</p>
  <div class="card stack">
    <ul class="rules">
      <li><b>${ALLOTMENT.member} seals every calendar month</b>No rollover and no top-ups.</li>
      <li><b>See when each seal is opened</b>And whether the reader plans to reply.</li>
      <li><b>A public record</b>Your month-by-month history shows you never exceeded the limit.</li>
    </ul>
    ${user.plan === 'member'
      ? `<p class="notice ok">You are a member.</p>`
      : devMode
        ? `<form method="post" action="/app/dev-plan"><input type="hidden" name="plan" value="member"><button class="btn stamp" type="submit">Development: turn on membership</button></form>
           <p class="hint">Payments are not connected yet. This button exists only in development mode.</p>`
        : `<p class="notice">Membership checkout is not open yet.</p>`}
  </div>
  <div><a class="btn ghost" href="/app">Back to your seals</a></div>
</section></div>`;
  return layout({ title: 'Handful membership', user, body });
}

// ---- the page a recipient sees ----

export function sealPage({ seal, sender, allotment, senderLedger, verification, exported, viewerIsSender, shareUrl }) {
  const who = firstName(seal.recipient_name);
  const headline = allotment === 1
    ? `${esc(sender.name)} can send one of these a month. It went to you, ${esc(who)}.`
    : `${esc(sender.name)} can send ${numberWord(allotment)} of these a month. ${esc(who)}, this one is yours.`;
  const share = viewerIsSender ? `<section class="notice stack">
    <p><b>This is what ${esc(who)} will see.</b> Paste the link into your message. Opening it yourself does not count as a read.</p>
    <div class="copybox"><input id="shareUrl" type="text" readonly value="${esc(shareUrl)}" aria-label="Seal link"><button class="btn" type="button" id="copyBtn">Copy</button></div>
    <p class="small muted">Suggested line: I can only send ${numberWord(allotment)} of these a month. This one is for you: ${esc(shareUrl)}</p>
    <script src="/app.js" defer></script>
  </section>` : '';
  const response = viewerIsSender ? '' : seal.response
    ? `<section class="notice ok"><p>${seal.response === 'interested'
        ? `You told ${esc(firstName(sender.name))} you plan to reply. They can see that now.`
        : `You told ${esc(firstName(sender.name))} it is not the right time. Thank you for closing the loop.`}</p></section>`
    : `<section class="card stack"><h2>Let ${esc(firstName(sender.name))} know</h2>
      <p class="muted">One tap tells them where they stand. No account needed.</p>
      <form class="row" method="post" action="/s/${esc(seal.code)}/respond">
        <button class="btn" name="response" value="interested" type="submit">I will reply</button>
        <button class="btn ghost" name="response" value="not_now" type="submit">Not right now</button>
      </form></section>`;
  const body = `<div class="stack-lg">
${share}
${verification.ok ? '' : `<p class="notice"><b>This seal failed verification.</b> Its record does not match its signature. Do not trust it.</p>`}
<section class="card stack">
  <div class="seal-head">
    <div class="stack">
      <p class="eyebrow">${verification.ok ? 'Verified seal' : 'Unverified'} · ${esc(seal.code)}</p>
      <h1>${headline}</h1>
    </div>
    ${postmark(seal.serial, allotment, seal.month)}
  </div>
  ${seal.note ? `<div class="stack"><p class="eyebrow">Why you</p><blockquote>${esc(seal.note)}</blockquote></div>` : ''}
  <dl class="facts">
    <dt>Sent to</dt><dd>${esc(seal.recipient_name)}${seal.recipient_org ? `, ${esc(seal.recipient_org)}` : ''}</dd>
    <dt>From</dt><dd>${esc(sender.name)} · <a href="/u/${esc(sender.handle)}">public record</a></dd>
    <dt>Seal</dt><dd>No. ${seal.serial} of ${allotment} for ${esc(monthLabel(seal.month))}</dd>
    <dt>Issued</dt><dd>${esc(timeLabel(seal.issued_at))}</dd>
    <dt>Sender history</dt><dd>${senderLedger.total} ${senderLedger.total === 1 ? 'seal' : 'seals'} since ${esc(monthLabel(sender.created_at.slice(0, 7)))}</dd>
  </dl>
</section>
${response}
<section class="stack">
  <h2>What this proves</h2>
  <ul class="rules">
    <li><b>It was scarce.</b>${esc(firstName(sender.name))} had ${numberWord(allotment)} ${allotment === 1 ? 'seal' : 'seals'} for ${esc(monthName(seal.month))}. Nobody can buy more than ${numberWord(HARD_CAP)} at any price.</li>
    <li><b>It was meant for you.</b>Your name is written into the seal, so it cannot be copied into a message to someone else.</li>
    <li><b>It does not prove the message is good.</b>It only tells you this was not a mass send.</li>
  </ul>
  <details><summary>Check the signature yourself</summary>
    <p class="hint">The payload below was hashed with SHA-256 and signed with Handful's Ed25519 key. The same data is available as <a href="/s/${esc(seal.code)}.json">JSON</a>, and the public key at <a href="/key">/key</a>.</p>
    <pre>${esc(exported.payload)}</pre>
    <pre>hash ${esc(exported.hash)}\nsignature ${esc(exported.signature)}</pre>
  </details>
</section>
${viewerIsSender ? '' : `<section class="card stack"><h2>Want a handful of your own?</h2>
  <p class="muted">Use them for the few messages each month that matter most.</p>
  <div><a class="btn stamp" href="/signup">Claim your handful</a></div></section>`}
</div>`;
  return layout({ title: `A seal for ${seal.recipient_name}`, body, user: viewerIsSender ? sender : null });
}

export function ledgerPage({ owner, ledger, chain, user }) {
  const rows = ledger.months.length
    ? ledger.months.map((m) => {
        let dots = '';
        for (let i = 1; i <= HARD_CAP; i++) dots += `<span class="dot ${i <= m.used ? 'used' : i <= m.allotment ? '' : 'locked'}"></span>`;
        return `<div class="ledger-row"><div><b>${esc(monthLabel(m.month))}</b><div class="small muted">${m.used} of ${m.allotment} sent</div></div><div class="supply" aria-hidden="true">${dots}</div></div>`;
      }).join('')
    : `<p class="muted">No seals sent yet.</p>`;
  const body = `<div class="stack-lg"><section class="stack">
  <p class="eyebrow">Public record · /u/${esc(owner.handle)}</p>
  <h1>${esc(owner.name)} has sent ${ledger.total} ${ledger.total === 1 ? 'seal' : 'seals'}.</h1>
  <p class="lede">On Handful since ${esc(monthLabel(owner.created_at.slice(0, 7)))}. Recipients are never listed here.</p>
  <p class="notice ${chain.ok ? 'ok' : ''}">${chain.ok
    ? `Record intact. All ${chain.count} signatures check out and each seal links to the one before it.`
    : `This record failed its integrity check at seal ${esc(chain.brokenAt)}.`}</p>
</section>
<section class="card">${rows}</section></div>`;
  return layout({ title: `${owner.name} on Handful`, user, body });
}
