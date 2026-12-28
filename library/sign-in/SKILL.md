---
name: sign-in
description: "Use when building or fixing login, sign up, accounts, sessions, 'forgot password', magic links, Google or GitHub sign-in, passkeys, two-step codes, invites, roles, teams, or who can see whose data. Covers session or JWT, cookie settings that log people out, account takeover through email linking, reset links, refresh races, and testing access with two accounts."
from: ecc/security-review, ecc/web-perimeter-owasp-2025-audit, ecc/rails-security, ecc/laravel-security, ecc/django-security, agent-studio/auth-security-expert, agent-studio/authentication-flow-rules, agent-studio/security-architect
---

# Sign-in

Login itself is rarely what breaks. The holes are in the side doors (reset, email change, account linking, invites) and in the step after login: a signed-in user who can open someone else's record.

## Choose before you write

- Is there already an auth library, framework generator or hosted provider in the project? Use it. Write your own only for a reason the person can name.
- **Session or JWT.** One web app with one backend: an opaque session id in a cookie, with the session stored on the server. Logout and "sign out everywhere" then just work. Use JWTs when separate services must check a login without a shared store, and accept that a stolen one works until it expires. Keep those to about 15 minutes.
- Ask the person: Do people sign up alone or by invite? Do they belong to a team or company? Who may see other people's data? What happens when someone loses their phone or their email address?

## Cookies

- Session cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain`, with the `__Host-` name prefix where possible. Setting `Domain=.example.com` hands the session to every subdomain, including the forgotten one.
- `Lax`, not `Strict`. With `Strict`, people who arrive from an email link or return from another sign-in service look logged out.
- `Lax` does not replace CSRF protection. Subdomains count as the same site. Keep the framework's token, or accept state changes only with a matching `Origin` or `Sec-Fetch-Site: same-origin`.
- A provider that returns by cross-site POST (`response_mode=form_post`, used by Apple) does not send `Lax` cookies. The symptom is "state mismatch" with that provider only. Give the short-lived state cookie `SameSite=None; Secure`.
- JavaScript cannot delete an `HttpOnly` cookie. Logout is a server call that destroys the session and clears the cookie with the same name, path and domain.
- Issue a new session id at login and whenever rights change.

## Passwords

- Argon2id with at least 19 MiB, 2 passes, 1 lane, or bcrypt with cost 12. Measure it on the real server. Bcrypt ignores everything after 72 bytes.
- Length and a check against known leaked passwords. No rules about symbols, no forced change every few months: both lead to weaker passwords. Allow paste.
- Limit attempts per account and per address, separately. Slow down rather than lock: a hard lock lets anyone shut a user out.
- Same answer and same time for "no such user" and "wrong password". Hash a dummy password when the user does not exist. Sign up and reset leak the same fact, so treat them too.

## The side doors

- **Reset link:** random 32 bytes, stored hashed, one use, 15 to 60 minutes. Build the link from a configured address, never from the request's `Host` header. Opening the link must not use it up, because mail scanners open links. Use it on the button press.
- After a reset: end all other sessions and remembered devices, tell the user by email, and still ask for the second factor.
- **Email change:** ask for the password or passkey again, confirm at the new address, notify the old one. Switch only after confirmation.
- **Magic links and codes:** one use, short life, limited guesses per code. A 6-digit code without a guess limit is no protection.
- **Invites:** bound to one address, one use, expiring. The role is stored on the server, not in the link.
- **Return address after login (`next=`):** allow only a path in your own app. `//evil.example` and `/\evil.example` look like paths and are not.

## Signing in with another service

- Authorization code flow with PKCE (`S256`), plus `state`, for every kind of client. Never the implicit flow. Register exact redirect addresses. A preview deployment with a random address needs its own plan.
- Do the code exchange on the server and keep the verifier there.
- Identify the user by issuer plus `sub`, never by email. Emails change and get reassigned.
- **Linking by email is an account takeover risk.** Link only if the provider states that the address is verified and is trusted to say so. Microsoft work accounts have allowed unverified addresses. Also the reverse: an attacker registers with the victim's address and a password, the victim later uses Google, and both now share the account. So drop unverified passwords when you link, or ask the user to log in first and link from settings.
- When verifying a JWT, fix the algorithm in code and check issuer, audience and expiry. Decoding is not verifying. A token without the id your revocation list uses must be refused, not waved through.

## Refresh tokens

Rotate at every use and store only a hash. "Mark as used" must be one conditional update that reports whether it changed a row. Read-then-write lets two requests both win. Two open tabs will refresh at the same moment and set off your theft alarm, so share one refresh between tabs or allow a few seconds of overlap. On real reuse, end that login's chain of tokens.

## Passkeys

- The `rpID` is a lasting choice. Passkeys made for `app.example.com` do not work on `example.com`, and a move to a new domain leaves them behind (Related Origin Requests can bridge it only while the old domain stays, and not in every browser). Settle the domain first.
- Challenge: made on the server, stored there, one use. The server checks challenge, origin, `rpID` and user verification. Asking for verification in the browser options does not enforce it.
- Do not restrict to `platform` authenticators. That blocks security keys and signing in with a nearby phone.
- Synced passkeys often report a counter of 0. Do not reject that as a clone.
- Allow several per account, and treat recovery as part of the design. If "lost my passkey" is only an email link, the account is as strong as that email.

## Who can see what

- Put the owner or team into the query: find the invoice among this user's invoices. Take the team id from the session or check membership. Never trust it from the body or URL.
- Check next to the data. Middleware or a layout that redirects is comfort for users, not a lock. Server actions and API routes can be called directly.
- Cover lists, search, counts, exports, file links, live updates, background jobs and support staff "view as".
- For a record of somebody else, answer 404, so its existence does not leak.
- Roles live in a place users cannot write. A row rule that lets users update their own row also lets them set `role`, unless columns are restricted.
- **Postgres row rules:** the table owner and service keys skip them, and so do views unless they are created with `security_invoker`. Tables added later start without them.
- Decide what happens to open sessions when someone is removed from a team. Rights copied into a token stay until it expires.

## Prove it

- Create A and B in different teams, plus one signed-out client. For each endpoint, let B and signed-out try A's ids: read, change, delete, list, export. Automate it as a table, so that a new route without a row fails.
- Copy the session cookie, log out, and replay the request. It must fail. Repeat after a password reset and after removal from a team.
- Use a reset link twice, use it after expiry, and send a changed `Host` header.
- Fire two refreshes at once. One chain survives and the user stays signed in.
- False passes: testing as admin, testing that a button is hidden, testing row rules in the database console (it runs as owner), and an empty result because B has no data at all. First show that A can see it.
