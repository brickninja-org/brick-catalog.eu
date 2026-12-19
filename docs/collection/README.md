# Collection foundation — development branch

This first slice is intentionally not production-ready. The draft domain model in
[design.md](design.md) is not a migration or a completed financial ledger.

## What's included

- Prisma model for private collections, copy-level inventory, orders, payments,
  discounts, sales, refunds, evidence, account identity and revocable sessions.
- BrickNinja / bn2.me authorization-code integration with PKCE S256, state bound
  to a host-only cookie, one-time authorization request, issuer check, and
  server-side user lookup. Only issuer and subject are stored as identity.
- Owner-scoped collection creation and listing at /collection, plus sign out.
- Client-side BrickEconomy CSV review. It does NOT upload, commit or reconcile
  records, look up catalog prices, or use the BrickEconomy API.
- Exact minor-unit adjustment allocation with deterministic rounding.
- Synthetic unit tests. No real account data or purchases in the repository.

## Configure and validate

Register a confidential Brick Catalog client in bn2.me with identify scope.
Register each exact HTTPS redirect URI supported by the deployment (for example
https://nl.brick-catalog.eu/auth/callback, https://en.brick-catalog.eu/auth/callback,
and https://de.brick-catalog.eu/auth/callback).
Configure the existing BC_URL and DATABASE_URL variables plus BN2ME_URL,
BN2ME_CLIENT_ID and BN2ME_CLIENT_SECRET. Use the actual provider origin and
a secret manager; never put the secret in source code or NEXT_PUBLIC variables.
Sessions are host-only: switching language/host may require another sign-in.
No client registration or live credential validation has been performed.

In a local development checkout with Node 24 and repository dependencies:

    pnpm install --frozen-lockfile
    cd packages/database
    pnpm exec prisma format
    pnpm exec prisma validate
    pnpm exec prisma migrate dev --name collection_foundation --create-only

Inspect the generated migration, append collection-checks.sql, then apply it
to a disposable test database and generate the client. Never run migrate dev
against production.

    pnpm exec prisma migrate dev
    pnpm run prisma:generate
    cd ../..
    node --test tests/collection/foundation.test.mjs

Run the repository build/lint/type checks and two-user integration tests.
Test callback success, missing/wrong/replayed state, issuer mismatch, session
expiration, revocation, attempts to access other users' IDs, and login failure.
Verify provider callback and ingress/proxy behavior on a pre-production host.
Disable sensitive URL logging at ingress and observability layers. Add
authorization-request/session expiry cleanup and login rate limits before launch.
The app-side request logger no longer logs query strings.

## Next increment

1. Validate the Prisma schema and produce a reviewed migration; implement
   two-user database integration tests and configure registered OAuth client.
2. Connect canonical set IDs and add transactional import with review, explicit
   currency/condition mapping, file-hash idempotency, and reconciliation of
   changed exports. A repeated set number does not prove a duplicate.
3. Build inventory edit, purchase and sale workflows. Confirm allocations,
   paid vs unknown amounts, tender vs discount, and earned vs redeemed rewards.
4. Add private receipt storage, AI extraction into an editable draft with
   explicit user confirmation, and retention/deletion controls.
5. Verify provider licensing and permissions, then integrate market valuation
   and collection reporting. Never claim a CSV's Value is a live market price.
