# iOS app: status and runbook

The iOS app is the same React app, wrapped with **Capacitor 8**. The iOS project lives in
`native/ios` (not the usual `ios/`, see *Notes* below). Branch: `ios-app`.

## What's done (code)

| Area | What | Where |
|---|---|---|
| Native project | Capacitor iOS project, iPhone only, portrait + landscape, display name "Project 1K", no export-compliance question | `native/ios`, `capacitor.config.json` |
| App build | `npm run build:app` builds the web app for the app; `npm run ios:sync` builds and copies it into Xcode | `package.json`, `.env.app.example` |
| Works inside the app | Functions called by full URL (`VITE_SITE_URL`) with CORS for `capacitor://localhost`; sign-up / reset emails link to the website; signed-out app opens straight to sign in | `src/lib/platform.js`, `netlify/functions/_shared.mjs`, `src/App.jsx` |
| Rest notification | When the phone is locked / app in background mid-rest, iOS shows "Rest's up · Up next: …" at the right time; cancelled when you come back. Permission asked on the first rest. | `src/lib/restAlarm.js`, `RestScreen.jsx` |
| Keep screen on | During live workouts (also on the website, where browsers support it) | `src/lib/native.js`, `LiveWorkout.jsx` |
| Haptics | Tap when checking a set, ticks in the last 3 seconds, success buzz when rest ends | `src/lib/native.js`, `sound.js` |
| Status bar, notch, splash | Status bar follows light/dark; headers clear the notch / Dynamic Island; splash fades into the app | `native.js`, `index.css` (`.safe-*`) |
| Icon + launch screen | 1024 px icon (no transparency) and 2732 px launch image from the 1K mark | `native/ios/App/App/Assets.xcassets`, `marketing/kit/kit.html` |
| In-app purchase | Apple IAP through RevenueCat: Subscribe, **Restore purchases**, auto-renew terms; never shows Stripe in the app. Off until `VITE_REVENUECAT_IOS_KEY` is set. | `src/lib/iap.js`, `SubscribeActions.jsx` |
| Purchase webhook | RevenueCat -> `subscriptions` row (same row Stripe writes) | `netlify/functions/revenuecat-webhook.mjs` |
| Cloud build | Codemagic workflow: build on a cloud Mac, upload to TestFlight | `codemagic.yaml` |
| Store screenshots | 7 captioned iPhone 6.9" (1320 × 2868) screenshots from the demo account | `marketing/app-store/out` |

Tests: `npm test` (adds CORS + RevenueCat webhook tests).

## Your steps, in order

### 1. Decisions
- **Bundle ID**: currently `app.project1000.ios`. If you want a different one, tell me and I'll change it in `capacitor.config.json`, `native/ios/App/App.xcodeproj/project.pbxproj` and `codemagic.yaml`.
- **Payments in the app**: RevenueCat is built in but switched off. Ship with it off (everything stays unlocked while `VITE_BILLING_ENABLED` is unset) or set it up (step 4).

### 2. Accounts
1. Apple Developer Program ($99/yr): developer.apple.com/programs
2. App Store Connect -> Apps -> **+ New App**: platform iOS, name **Project 1,000: Strength** (or another if taken), bundle ID from above, SKU `project1000-ios`.
3. Note the app's **Apple ID** (numeric) from App Information.

### 3. Website settings
- Netlify: nothing new is needed for the app to work. (Only for payments: `REVENUECAT_WEBHOOK_AUTH`, see step 4.)
- Supabase -> Authentication -> URL Configuration: make sure your site URL and `https://<site>/reset-password` are allowed (the app sends people there from emails).
- `src/pages/LegalPage.jsx`: replace `[Your business name]` and `[support@yourdomain.com]`. Apple needs a real privacy policy URL: `https://<site>/privacy`.

### 4. In-app purchase (optional for v1)
1. App Store Connect -> your app -> **Subscriptions**: group "Project 1,000 Pro", product id `p1k_pro_monthly`, 1 month, $3.99. Optional intro offer: 2-week free trial.
2. App Store Connect -> Agreements, Tax & Banking: sign the Paid Apps agreement (purchases don't work until this is done).
3. revenuecat.com: new project -> add the iOS app (bundle ID + an App Store Connect **In-App Purchase key**) -> import the product -> entitlement **`pro`** containing it -> default offering with a monthly package.
4. RevenueCat -> Integrations -> Webhooks: URL `https://<site>/.netlify/functions/revenuecat-webhook`, Authorization header = a long random string.
5. Netlify env: `REVENUECAT_WEBHOOK_AUTH` = that same string. Redeploy.
6. App build env (step 5): `VITE_REVENUECAT_IOS_KEY` = RevenueCat public iOS key (`appl_…`), and `VITE_BILLING_ENABLED=true` if the website has billing on.

### 5. Build and upload (pick one)

**A. Without a Mac: Codemagic** (free tier is enough to start)
1. codemagic.io -> sign in with GitHub -> add the `Workout-Tracker` repo.
2. Teams -> Integrations -> Developer Portal -> add an App Store Connect API key (App Store Connect -> Users and Access -> Integrations -> Keys, role **App Manager**). Name it **Project1000 ASC**.
3. App settings -> Environment variables -> group **project1000_app**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL` (your live site), `APP_STORE_APPLE_ID` (from step 2.3), plus the RevenueCat ones if using them.
4. Code signing -> iOS -> automatic, bundle ID from step 1.
5. Start the **iOS -> TestFlight** workflow on the `ios-app` branch. It runs the tests, builds and uploads.

**B. With a Mac**
```bash
npm ci
cp .env.app.example .env.app.local   # fill in VITE_SITE_URL (+ RevenueCat key)
npm run ios:sync                      # build the web app and copy it into Xcode
npm run ios:open                      # opens native/ios in Xcode
```
In Xcode: App target -> Signing & Capabilities -> your team. Product -> Archive -> Distribute App -> App Store Connect.

### 6. Test with TestFlight (on your iPhone)
- Sign up, sign in, sign out, password reset email.
- A full workout: check sets (haptic tap), rest pill, **lock the phone during a rest** -> notification at the end, live view keeps the screen on.
- Plates, color themes, light/dark (status bar text flips).
- Settings -> Delete account works (Apple requires it).
- If payments are on: buy with a Sandbox tester, **Restore purchases**, access unlocks within a few seconds.

### 7. Store listing (App Store Connect)

| Field | Value |
|---|---|
| Name (30) | Project 1,000: Strength |
| Subtitle (30) | Every set calculated for you |
| Category | Health & Fitness (secondary: Sports) |
| Age rating | 4+ (answer "None" to everything) |
| Keywords (100) | `powerlifting,1000lb club,bench press,squat,deadlift,workout log,gym,1rm,plate calculator,rest timer` |
| Promotional text (170) | Enter your maxes once and every warm-up, top set and back-off is calculated for you. Rest timers, plate loading and your road to the 1,000 lb club. |
| Support URL | `https://<site>/` (or a contact page) |
| Marketing URL | `https://<site>/` |
| Privacy policy URL | `https://<site>/privacy` |
| Screenshots | `marketing/app-store/out/01…07.png` (6.9" display; Apple scales them for smaller iPhones) |

**Description**

> The no-BS strength app. Enter your maxes once and Project 1,000 calculates every set: warm-ups, top sets and back-offs, rounded to the plates you actually have.
>
> EVERY SET CALCULATED
> Reverse pyramid, top set + back-off, 5x5, straight sets and your own custom formats. Change a max and the whole plan updates.
>
> LIFT, DON'T SCROLL
> Live mode shows one set at a time, big and clear, and keeps your screen on. Check off a set and the rest timer starts: 45 seconds after warm-ups, up to 5 minutes after heavy sets. Lock your phone and you'll get a heads-up when it's time to lift.
>
> KNOW WHAT TO LOAD
> Tap any barbell weight to see exactly which plates go on each side.
>
> YOUR ROAD TO 1,000
> Bench + squat + deadlift: see your total climb toward the 1,000 lb club, every PR charted, plus sets by muscle group by week, month or year.
>
> BUILT AROUND YOUR WEEK
> Plan your training days, deload with one tap, and reorder exercises on the fly.
>
> 80+ built-in exercises, or add your own. Dark or light, five color themes. Your data syncs to the web app at <site>.

**App Privacy** (App Store Connect -> App Privacy). Data is *linked to the user*, used for *App Functionality* only, **not** used for tracking:
- Contact Info -> Email Address
- Health & Fitness -> Fitness (workouts, weights, maxes)
- Identifiers -> User ID
- Purchases -> Purchase History (only if in-app purchase is on)

**App Review notes** (App Review Information)
- Create a review account first, for example `appreview@<your domain>` with a password, sign in on the web, add a couple of workouts, and give those credentials here.
- Note: "Sign up is email + password. Subscriptions are sold with Apple in-app purchase; Restore Purchases is in Settings -> Account & billing. Account deletion: Settings -> Account & billing -> Delete account."

### 8. Submit for review
Add the TestFlight build to the version, fill everything above, **Submit for Review** (usually 1–3 days).

## Notes and blockers

- **Old `ios/` folder**: an untracked leftover `ios/` (and `android/`) folder from an earlier attempt is in the project. Windows wouldn't let me rename it (locked, likely OneDrive), so the new project is in `native/ios`. Neither is committed. You can delete the old `ios/` and `android/` folders when nothing has them open.
- **Capacitor 8, not 9**: Capacitor 9 needs Node 24; this machine has Node 22. Codemagic is set to Node 22 too. Upgrading later is a `npx cap migrate`.
- **Password reset** opens the website (not the app). That's fine for v1; opening the app from email links needs a custom domain and Associated Domains later.
- **Not testable here**: nothing native could be run on this Windows machine. The web build, tests and app build guard are verified; the native features need the TestFlight pass (step 6).
- Re-render assets after design changes: `node marketing/render.mjs .` (icon, splash, social kit) and `node marketing/render-store.mjs .` (store screenshots; raw screens come from the demo account).
