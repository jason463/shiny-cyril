# Seldom

A Seldom seal is a link you attach to a cold email, a job application or a pitch. It proves to the
reader that you could only send five this month, and that you spent one on them.

Writing a personal-sounding message used to take effort, so effort signalled interest. Software now
writes thousands for free. A hard limit is the one signal software cannot produce more of.

## The rules

- Members get 5 seals per calendar month. Free accounts get 1. Unused seals expire.
- Nobody can buy a sixth. The limit is enforced in application code and again by the database schema.
- Each seal names its recipient and carries the sender's reason, so it cannot be reused.
- Each seal is signed (Ed25519) and linked to the sender's previous seal, so the record cannot be
  quietly rewritten. Anyone can check a seal at `/s/<code>.json` with the public key at `/key`.
- A sender's public record (`/u/<handle>`) shows how many seals they sent each month. It never lists
  recipients.

## Run it

Needs Node 22.5 or newer. There is nothing to install.

```bash
cd seldom
npm start        # http://localhost:3000
npm test
```

In development mode the sign-in link is shown on screen instead of being emailed, and the
membership page has a switch to turn membership on without paying.

## Configuration

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on. Default 3000. |
| `NODE_ENV=production` | Turns off development mode (on-screen sign-in links and the membership switch). |
| `BASE_URL` | Public address, for example `https://seldomsent.com`. Used in links. |
| `SELDOM_DATA_DIR` | Where the database and signing key live. Default `seldom/data`. Must be on a persistent disk. |
| `SELDOM_PRIVATE_KEY` | Ed25519 private key in PEM form. If unset, one is created in the data directory. |
| `SELDOM_TRUST_PROXY=1` | Set when a reverse proxy is in front (most hosts). Rate limits then use the visitor's address, not the proxy's. |
| `RESEND_API_KEY`, `SELDOM_FROM` | Send sign-in emails through Resend. Required in production. |

Back up the signing key. Seals issued under a lost key can no longer be verified.

## What is not built yet

- **Payments.** Membership is a column in the database. Connecting a checkout is the next step.
- **Stronger identity.** Accounts are verified by email only. Someone could open several accounts to
  get more seals. A new account shows a short history on every seal, which limits the value of doing
  that, but paid membership and a linked work domain or profile would make it costly.
- **Notifying the sender** by email when a seal is opened or answered. Today they see it on their dashboard.

## Layout

- `lib/core.js` holds the rules: accounts, the monthly supply, signing and verification.
- `lib/views.js` renders the pages.
- `server.js` is the web server.
- `test/` covers the supply limit, the signature chain and the full sign-up-to-response flow.
- `demo/index.html` is a self-contained walkthrough of the idea with a clickable simulation.
