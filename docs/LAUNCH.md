# Launch runbook: `saas-overhaul`

Steps to take this branch live as a paid web app, then what to do next.

## 1. Try it locally first (nothing touches Supabase)

```bash
npm run sandbox:seed -- you@example.com   # read-only copy of one account -> src/sandbox/seed.local.json (git-ignored)
npm run dev:sandbox                       # http://localhost:5173, black SANDBOX bar at the top
npm test                                  # 52 tests, incl. "every workout's weights match production"
```

Sandbox mode keeps all writes in your browser's localStorage. **Reset** in the bar restores the seed.
To try onboarding, sign out and create an account with any new email. Any password works in sandbox mode.

## 2. Database migrations

| File | When | What |
|---|---|---|
| `supabase/migrations/001_saas_foundation.sql` | Any time. Safe while the current site is live. | Adds the `formats`, `lift_history` and `subscriptions` tables plus new columns. Adds triggers for starting weights, weight history, `lift_total`, and new-user trials. Backfills existing data: your Squat → "Top Set + Back-Off Sets", and the Monday/Friday bench variants → per-workout overrides. |
| `supabase/migrations/002_schedules_per_user.sql` | At cutover, right before deploying this branch. | Fixes the bug where `schedules.id` = the date string, which meant only one user in the database could schedule a given day. |

Both files parse cleanly with the real Postgres parser (libpg_query), including the PL/pgSQL trigger bodies. They have **not** been run against a database yet.

Run each file in the Supabase SQL editor. Both are wrapped in a transaction, so any error rolls back the whole file.

Cutover order:
1. Run **001**. The old site keeps working.
2. Run `npm run sandbox:seed -- <your email>` again. It now reads the migrated rows, so you can sanity-check them in sandbox mode.
3. Run **002**, then immediately merge and deploy this branch.

### How a format's weight flows through the app
Every format declares a **basis**: the weight its sets are calculated from (1RM, 6RM, 3RM, working weight, or none). The basis is stored in one of the existing exercise columns, so formats never need their own weight columns:

| basis | column | starting value | history `field` |
|---|---|---|---|
| oneRM | `"oneRM"` | `starting_onerm` | `oneRM` |
| sixRM | `"sixRM"` | `starting_sixrm` | `sixRM` |
| threeRM | `"threeRM"` | `starting_threerm` (new) | `threeRM` |
| weight | `same_weight_value` | `starting_weight` (new) | `weight` |

- The daily view's **Update** button edits the basis column. Every set's weight comes from that one number.
- The DB triggers record the starting value and append to `lift_history` on every change, whichever client made it (this web app, a future native app, or SQL).
- The Progress page charts each exercise's basis history. The dashboard uses 1RM for the Big 3, estimated from 3RM/6RM when no 1RM exists.
- `profiles.lift_total` is kept correct by a trigger. It uses the Big 3 picked in Settings, falling back to exercise names.
- Deleting a custom format moves its exercises to a replacement and drops its overrides. The app asks the user to pick the replacement, and a trigger cleans up anything left over.

## 3. Netlify environment variables

| Variable | Notes |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Already set |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only. Used by functions for the webhook and account deletion. **Never** prefix it with `VITE_`. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | From Stripe. Use test-mode keys first. |
| `VITE_BILLING_ENABLED=true` | Turns on trials and the paywall. Leave it unset until Stripe works end to end. |
| `VITE_PRICE_LABEL` | Default `$3.99/month` |
| `STRIPE_MODE=payment` | Optional: switches to a one-time purchase (lifetime access) |
| `APP_URL` | Optional: canonical URL for Stripe redirects |

Stripe setup:
1. Create a product with a recurring price of $3.99/month.
2. Add a webhook endpoint at `https://<site>/.netlify/functions/stripe-webhook` with these events: `checkout.session.completed` and `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
3. Enable the Customer Portal.

## 4. Before charging anyone
- [ ] Fill in and review `src/pages/LegalPage.jsx`: the business name and contact email are placeholders.
- [ ] Supabase Auth → URL configuration: add `https://<site>/reset-password` to the redirect URLs, and customize the confirmation and reset email templates.
- [ ] Supabase Auth → SMTP: use your own sender (Resend, Postmark). The built-in mailer is rate-limited and lands in spam.
- [ ] Check that every table has RLS enabled. 001 and 002 add owner-only policies for the tables they touch.
- [ ] Run one real checkout in Stripe test mode, then in live mode with a 100% promo code.
- [ ] Replace `public/icon.svg` with designed 192px and 512px PNG icons. App stores require PNGs.

## 5. Recommendations

**Pricing.** $3.99/month with a 14-day free trial, no card required to start. Offer $29.99/year (about 37% off) once monthly billing works. Workout apps churn heavily month to month, and annual plans are where retention comes from. Grandfather your early users: 001 gives everyone 30 days, and you can set `status = 'lifetime'` for friends.

**Wrapping as an app later.** Apple and Google require their own in-app purchase systems for digital subscriptions sold inside the app. Plan on RevenueCat, which writes to the same `subscriptions` table through a webhook like Stripe's, so `getAccess()` doesn't change. Stripe stays for web sign-ups. Account deletion inside the app is already built, and the App Store requires it.

**Next features, in order of impact:**
1. **Log actual reps and weight per set** (not just checkboxes), then base progression suggestions on what was actually lifted. This is the biggest gap compared with paid competitors.
2. Push or email reminders on training days, using Supabase cron and an edge function.
3. Analytics on onboarding completion, day-7 retention and trial-to-paid conversion (PostHog has a free tier).
4. Error monitoring (Sentry) and uptime checks.
5. Converting weights when units change, and a dark theme.
6. Sharing a PR or 1,000 lb milestone card. It's free marketing.
