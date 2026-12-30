# Authentication compatibility repair — December 30, 2026

The public official web application declares atomus-api-base-url=https://api.ixo.chat.
Its deployed client submits password login with username (trim only) and password as
form data, and discovers options with GET /auth/login-options. Both canonical and
legacy origins returned HTTP 200 on that public endpoint. The current options
enable password alternatives, including email code and Google; no captcha site
key was returned. This does not establish that the account's password is wrong
or that the two domains lead to different account databases.

My iXo now uses the canonical origin and matching password request shape. It
offers an opt-in email-code flow only when provider options permit it, refuses
to circumvent a provider security check, and verifies /auth/me before issuing
HttpOnly cookies. Upstream authentication bodies, tokens, passwords and codes
are never logged or returned to the browser. No real account codes were sent
during development. Google sign-in remains on the official site: no OAuth client
or cross-origin session handoff has been authorized for this demo.
The new email-code route requires real-account and provider rate-limit
qualification before production release; same-origin checks protect against
browser cross-origin requests but are not a bot rate limiter.
All changes are for review, not a production deployment.

The deployed base already has 13 API modules (including the existing write-test endpoint). The legacy 12-function portability gate remains the default. Vercel's connected ATOM team reports Pro; for this exact project, run validation with MYIXO_API_FUNCTION_BUDGET=13. This raises no provider plan, budget or production setting. The new auth tests run in the normal validator.

## Owner-authorized production release
Preview POST login and subsequent authenticated map and briefing returned HTTP 200 on 2026-12-30 at 13:38 UTC. The public email-code proxy is default-disabled via MYIXO_EMAIL_CODE_APPROVED pending qualification of live anti-abuse limits. Password sign-in remains available. The official iXo site offers alternative methods. The Vercel firewall is enabled with no custom rules and bot protection off. No new spend or infrastructure. Preserve the prior production deployment for rollback; remove only superseded preview after production verification.

## Production compatibility hotfix
Original working preview 2bfb8e65b82e4d2d2a5beb81b9e0a347d25079a7 had successful native password authentication, map and briefing at 13:38 UTC. Production parent b31d844 retained the same password handler, closed unqualified email-code routes, and subsequently returned 401 for the owner's existing account. Owner confirmed official sign-in works. Fresh Chromium synthetic form interception established official password POST goes to https://app.ixo.chat/api/v1/auth/login (username/password URL-encoded); MY iXo had forwarded to api.ixo.chat. Both public origins returned matching anonymous login-options, me and method-not-allowed responses. This targeted candidate aligns the password route with the observed official request, without changing token validation against canonical API, credentials, data endpoints, email-code approval gate, cookies, redirect protection, origin check or provider limits. No automatic alternate-host retries or header spoofing. Actual delegated password success remains to be verified by the owner; synthetic tests establish contract handling only. No account data read or changed.
