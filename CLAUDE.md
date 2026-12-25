# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repository is

MyBoutiQ is an offline-first PWA used by small shopkeepers in Cameroon and French-speaking Africa. It handles the till, stock, customer credit and daily reports. It runs at https://myboutiq.online and is also shipped as an Android TWA (`online.myboutiq.app`). Everything is static: there is no build step, no bundler and no root `package.json`.

- `index.html` (~2 MB, ~30k lines) **is** the app. It also holds the public showcase site ("vitrine"), onboarding and admin. `sw.js` is its service worker.
- `bar/` was MyBar, a separate app for bars. Since 24.86 (03/12/2026) bars choose « Boissons · Dépôt, bar, buvette » in MyBoutiQ, and `bar/index.html` is a farewell page: MyBar kept everything in the phone only (`localStorage['mybar_v1']`, never on the server), so the page lets a bar download a copy of that data, then opens MyBoutiQ. Its `sw.js` empties the old caches. Do not delete these two files while phones may still hold MyBar data.
- `boutique.html` is a shop's public page (`/b/<slug>`, since 25.01): items, prices, "en stock" / "sur commande", an order sent on WhatsApp, and schema.org JSON-LD. The owner turns it on in Réglages → « Ma vitrine en ligne » (`cfg.vitrine = {on, slug, t, wa?}`, newest `t` wins in `mergeDB`). Its data comes only from the SQL function `vitrine_lire`, which never returns the shop code, cost prices, floor prices or quantities (bench `t430`).
- `join.html` is the seller invitation page (`/join/CODE?n=Prénom`). `conseils/` holds the SEO guide pages, listed in `sitemap.xml`. Routing lives in `vercel.json` (rewrites `/join/*`, `/conseils/:slug`).
- `supabase/functions/notifier/` is the Web Push edge function (Deno). `base-de-donnees/` holds the SQL migrations, applied by hand to the production database. It also holds the human audit file (`AUDIT-2026-12-04.md`) and the scaling plan (`PLAN-MONTEE-EN-CHARGE.md`).
- `play/`, `twa-manifest.json` and `.well-known/assetlinks.json` cover Android and Play Store. `.vercelignore` keeps `tests/`, `base-de-donnees/`, `supabase/`, `.claude/`, `.github/` and `play/` off the public site. Never add `.well-known/` to it: the Android app link depends on it.

## Commands

The test bench is Playwright and needs Node ≥ 22. It runs the real app in Chromium against a local server that copies the `vercel.json` routing.

```bash
node tests/myboutiq/run.mjs                           # every bench (~2.5 min); one ✅/❌ line per check, exit 1 on any failure
node tests/myboutiq/run.mjs --part 1/3                # one file out of three: run 1/3, 2/3 and 3/3 side by side
node tests/myboutiq/run.mjs t208                      # only the files whose name contains "t208"
node tests/myboutiq/t208-remboursement.test.mjs       # one file directly, full output
node tests/myboutiq/run.mjs syntaxe                   # the "lint": all inline <script> blocks, sw.js, webpush.js, JSON files, the hook
```

- Playwright is resolved in this order: `tests/myboutiq/node_modules`, then `$PLAYWRIGHT_PATH`, then the global `/opt/node22/lib/node_modules/playwright`. Chromium falls back to `/opt/pw-browsers`. The SessionStart hook `.claude/hooks/session-start.sh` sets this up in cloud sessions.
- GitHub Actions (`.github/workflows/myboutiq-ci.yml`: syntax job + `banc` job). Since at least September 2026, jobs on this account never start: they fail in about 3 s with no runner and no logs. This is an account or billing problem, not the code. Run the bench locally before pushing.

## Writing bench tests (`tests/myboutiq/`)

- Tests call the **real** app functions in a real page. Never build sales by hand in `DB`, otherwise the bench checks itself instead of the till. The exception is simulating legacy data, and the test must say so. `caisse.mjs` provides:
  - `nouvelleBoutique(overrides)`: the "Ets Marie" fixture shop, PIN `123456`, items 1–7 including a carton item (id 6) and an item with no purchase price (id 7).
  - `ouvrirCaisse(browser, port, db, {vendeur})`: opens the app offline with that DB.
  - `vendre(p, {lignes, lots, mode, client, avance, split, remise, consigne, recu})`: goes through `addPanier → procederPmt → selPmntVente → encaisser`.
  - `stock`, `nombre`, `ligneRapport`.
- `faux-supa.mjs` puts a fake Supabase inside the page (`ctx.addInitScript(fauxSupaScript())`), driven through `window.__fs`: accounts, the `boutiques` table with the owner filter, `boutique_lire`/`boutique_ecrire2`, a log of every call with its size, and a simulated bandwidth (`__fs.debit`). Use it for the door and sync paths (see `t213`).
- Each check is `t(condition, label)` and `fin()` prints the total. `run.mjs` counts the ✅/❌ lines and treats a non-zero exit without ❌ as a crash.
- The browser is launched with `--host-resolver-rules` so that no domain resolves, and pages also abort every request that is not to 127.0.0.1. The bench can never reach the production Supabase project.
- Amounts in the DOM contain narrow no-break spaces. Parse them with `nombre()`, and use `/regex/i` on labels because CSS uppercases some text.
- To prove a test catches the bug: put the old code back, see ❌, restore it, and check `git diff`.

## Architecture of `index.html`

- Several inline `<script>` blocks. The main app is ~lines 5450–28050 and a second large block follows it. Everything is a global `function` or `var` (ES5 style, no modules), so it runs on old Android WebViews.
- **Late redefinitions:** about 17 functions are defined twice: `function x(){…}` early in the file and `x=function(){…}` much later, for example `save`, `encaisser`, `enregPmt`, `ouvrirDetCli`, `confirmerAnnulVente`, `renderClients`, `saveCli`, `viderPanier`, `navTo`, `loadDB`, `subscribeRealtime` and `calcTotal`. **The later assignment is the one that runs.** List them with `grep -nE "^[A-Za-z_$][A-Za-z0-9_$]*=function" index.html` before editing any of these functions.
- **State:** one global `DB` object (the shop), stored as JSON in `localStorage['myboutiq_v6']`.
  - `save()` runs `DB=migrateDBData(DB)` then `persistDB()`. `persistDB()` writes to localStorage (on `QuotaExceededError` it calls `_telephonePlein()`) and then schedules `syncToSupa()` after 800 ms. Sales use `sauverEtEnvoyerVite()` and go out at once.
  - `migrateDBData(d)` runs on load, after every merge and on every save. It must stay idempotent, and data repairs belong in it.
  - Stock is never stored as the truth: `recomputeStock()` computes `stk0` + appros − sales, using `qBase` for cartons and variants. To change stock, record an event (sale or appro); never set `p.stk`.
  - Ids come from `genVenteId()` (`deviceId_timestamp_rand`). `_epochEvt(o)` reads the time back out of the id for archive and reset cutoffs.
- **Sync** (Supabase project `bbncilovxzkcvlxvoqtg`, table `boutiques`, RPCs such as `boutique_lire`): `_applyRemoteDB(data)` runs `DB=migrateDBData(mergeDB(data, DB))`. What `mergeDB(base, other)` does:
  - It refuses to merge two different shops (`_memeBoutique`).
  - Sales, appros and `encaissements` are unioned by id. `annulee` and `cloturee` are sticky, and events older than `arch.upTo` are dropped.
  - Expenses are unioned by id.
  - Customers merge as a whole object (the locally modified copy wins). Afterwards `_reconcilierEncaissements` puts back any repayment missing from a customer's history.
  - **Any new collection needs a rule here.** Without one, another phone's sync will drop it or bring it back.
- **Realtime:** every write to `boutiques` upserts a row into `boutique_signal`, and phones refetch when their row changes.
  - Since 22.96 each shop has a secret `data.cfg.canal` (32 hex characters, generated server-side by the `trg_canal_signal` trigger and preserved when an old client writes without it). `subscribeRealtime` listens to `canal=eq.…` only.
  - Without a canal it falls back to the old listener, which receives every shop's row and filters by code.
  - Step 2 done on 20/11/2026 (database only, after 23.93): `boutique_signal` is keyed by the canal and never holds a shop code; rows with real codes were deleted (see `base-de-donnees/2026-11-20-canal-signal-etape2.sql`). Phones older than 22.96 lose realtime and keep the 45 s re-read.
- **The day's cash:**
  - `getCaisseSales()` returns today's sales that are not `cloturee`.
  - `caisseAttendue()` = opening cash + cash sales (including credit advances) + cash credit repayments − expenses paid from the till.
  - The Rapports "Espèces en caisse (à compter)" line and the evening closing (`ouvrirClot`, `calcEcart`, `validerClot`) must always show the same figure.
  - `validerClot()` marks today's sales, expenses and encaissements `cloturee`; it never deletes them.
- **Payments:** a sale's `paiement.mode` is one of `especes | orange | mtn | moov | credit | mixte`. Debts live in `client.credit` and `client.hist`. Since 22.93 every repayment is also a record in `DB.encaissements` with its mode, which is what the till and the merge rely on.
- **Roles:** `role` is `'patron'` or `'vendeur'` (with `nomVendeur`). Permissions go through `hasPerm(k)`; sellers get `{vente:true}` by default. The demo shop (`entrerDemo`/`quitterDemo`, `estDemo()`) must never sync.
- **Site or till, same file:**
  - The site: `/` reached from a search engine or a site page; `?site` always forces it.
  - The till: `/index.html` (the installed icon), a typed address, or "Ouvrir ma caisse".
  - `sessionStorage.mb_site` keeps the choice across reloads.
- **Invoice (since 25.25):** opened from the receipt (`ouvrirFacture(venteId)`). It only reads the sale: `_facModele(v)` feeds the screen, the PDF and the WhatsApp text. The sale gains `v.fac` = `{nm, tel, niu, adr, t, e, tva}` (newest `t` wins in `mergeDB`; once issued, `e` is set and the VAT rate is frozen). The invoice number is the receipt number. The shop header is `cfg.entete` = `{adr, rccm, t}` plus `cfg.numFiscal`. It is not a tax-authority "facture normalisée": never call it that.
- **Paying the subscription (since 25.27, in test):** edge function `payer` + CamerPay (camerpay.biz, NOT CamPay). Table `abo_paiements` and SQL `abo_devis` / `abo_ouvrir` / `abo_confirmer` are service-role only. The phone never decides the price, the proof or the activation: the signed webhook only triggers a status call to CamerPay, and `abo_confirmer` credits a payment once. Sandbox payments and the 500 F admin test never touch a shop. Admins only until the secret `CAMERPAY_OUVERT` is `oui`. Prices and dates are written both in the SQL and in `index.html`: bench `t455` compares them.
- **Orders (`DB.livraisons`):** an order is a real credit sale plus a record holding its step, address, courier and, since 25.23, `num`, `mode` (`livre` or `retrait`), the promised day `pour` (`YYYY-MM-DD`), `note` and `ph` (photo, emptied once the order is finished). Orders older than 25.23 have none of these and count as deliveries. The money lives in the sale and in `DB.encaissements` (`liv` = order id): use `livReste(c)`, never store a balance.
- **i18n:** `lang` is `'fr'` or `'en'`. Use `t(key)` with the `TR` table, or inline `lang==='fr'?…:…`. French UI text uses "tu". Format money with `fmt(n)`.
- **Service worker:** the app shell is served from cache first and refreshed in the background. A new version waits for the user to tap the "Recharger" banner (no automatic `skipWaiting`). The worker also shows push notifications and reports clicks (`notif_ouvert`).
- **Push:** the `notifier` edge function runs with `verify_jwt` off, so each action checks its caller itself:
  - `init`/`tournee`: the `x-tournee` header secret.
  - `essai`: the user's JWT.
  - `diffuser`: an admin listed in `app_admins`.

  A pg_cron job runs `tournee` daily at 08:00 UTC (9:00 in Douala). The `notif_*` tables are locked by RLS and reached only through RPCs. The bench tests `webpush.js` directly and runs `index.ts` against a fake Supabase (`tests/myboutiq/notifier/`).

## Releasing a version

The project skill `publier-version` (`.claude/skills/publier-version/`) walks through these steps, and its `scripts/bump.sh` bumps the version and the cache together.

1. For any change to the app, bump `var APP_BUILD='22.NN'` in `index.html` **and** `CACHE_NAME='myboutiq-v2NN'` in `sw.js`. Without the cache bump, installed phones keep the old version. Changes to tests, docs or CI need no bump.
2. Run the full bench twice. Both runs must be clean.
3. Write the commit message in French. Title: `22.NN — <what changes for the shopkeeper>`. Then the story (the owner's words, the bug as measured), bullet points, a "Trouvé en route, corrigé" section, and `Banc : tNNN (n)`.
4. Run `git fetch origin main && git merge origin/main`, then push the same commit to `main` and to the working branch. Vercel project `myboutiq-paqs` deploys `main` to myboutiq.online in about a minute. The other Vercel project, `myboutiq`, fails on every deploy; it is a harmless duplicate.

## Two sessions on the same repository (owner, 26/11/2026)

Several Claude sessions may work on this repository and publish to `main` at the same time (26/11: two sessions each published a "24.18" and added a "t335"). Rules:

- Never force-push and never overwrite the other session's work. Before publishing, run `git fetch origin main && git merge origin/main`, resolve conflicts (usually only the `APP_BUILD`/`CACHE_NAME` lines), then rerun the benches touched by both sides.
- Take the version number from `main`, not from your own branch: `bump.sh` now starts from the larger of the two. Pick a new bench number `tNNN` from what is on `main` when you create the file.
- After every merge, check that no global `function x` or `var x` is declared twice: in this module-less file a second declaration silently replaces the first (24.09 reused `_offreCarton` and `_dernierTouche`, breaking two existing features). The `syntaxe` bench now fails on this, on an `APP_BUILD`/`CACHE_NAME` mismatch, and on two bench files sharing a number.
- Run `bash .claude/skills/publier-version/scripts/avant-envoi.sh` right before `git push origin HEAD:main`. It refuses if `main` moved since your merge, if the version does not exceed `main`'s (or moved without an app change), if changes are uncommitted, or if `syntaxe` fails. If `main` moved while your full bench was running: merge, rerun, check again.
- Publish only on the owner's signal, then verify that myboutiq.online serves the new `CACHE_NAME`.

## Product principle (owner, 13/11/2026)

MyBoutiQ serves shopkeepers who often cannot read, are not at ease with software, and have an unstable network. Ease of adoption comes first.

- The user must spend as little effort as possible, including to **discover** a feature: put it where the gesture already happens (on the tile, in the sheet he just opened), not in Réglages or behind a long press.
- Prefer pictures, numbers, colours and voice to words. A price is read before a name.
- One screen, one question. Hide what is rarely used; never remove what testers still need.
- Usage figures in the production database mix testers, curious visitors and real shopkeepers: "nobody uses it" is not proof.

## Conventions

- **Never put text from elsewhere into `innerHTML` raw.** That means other shops, the server, or a seller's data arriving through sync.
  - Escape text with `escH(s)`.
  - Pass image URLs through `srcSure(u)`. It allows only our Supabase storage, `data:image/…` and same-origin paths.
  - Wrap any value placed inside a JS string in an inline handler (`onerror="…"`) with `jsStr(s)`.
  - `migrateDBData` also runs `_neutraliserTextes`: in the DB's name fields it turns `<>"` into `‹›″` and strips ids down to `[A-Za-z0-9_.-]`.
  - Admin panels (`renderAbonnes`, `_ligPhotoAdmin`) show data written by anyone, and the `photos_partagees` proposal queue accepts inserts from anonymous users. Bench: `t209-securite`.
- Comments are in French and explain **why**, usually with the incident behind the code ("⚠️ … mesuré au banc : …"). Keep this style, and do not delete these stories when refactoring.
- The app has no dependencies. supabase-js is loaded from jsDelivr and cached by the service worker, and the app must keep working when it is missing (offline).

## Owner's hard rules

- The Android signing keystore lives only on the owner's Windows PC. Never create, request, handle or invent a keystore or a certificate fingerprint. `.gitignore` blocks key files.
- Production is `bbncilovxzkcvlxvoqtg`, on the Supabase free plan: it has no managed backups. Since 04/12/2026 there is a test database, `MyBoutiQ-essai` (`kjjfmkobvuqwnfmhsbrq`). It copies the production structure with no shop data, and the app is not connected to it. Play every SQL change there first, with a small SQL bench (`set role authenticated` plus `request.jwt.claims`), then apply it to production. See `base-de-donnees/ESSAI.md`; it drifts, so copy any table you touch first. After creating SQL functions, run `revoke execute … from anon, authenticated` explicitly, because Supabase grants it by default.
- The `photos_avis` table is admin-read-only because it contains every shop's code.
- The owner's email is for git attribution only. Never send it to a service: the VAPID `sub` is `https://myboutiq.online`.
