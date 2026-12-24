# CLAUDE.md: Project Reference & Development Rules (sodops.uz)

Personal website and publishing platform for Sodiq (DevOps-oriented developer and AI student based in Tashkent, Uzbekistan).

---

## 1. Tech Stack

- **Framework**: Astro (latest stable 7.x) in hybrid/on-demand SSR mode (`output: 'server'`) with `@astrojs/cloudflare` adapter.
- **Language**: TypeScript (strict mode enabled).
- **Styling**: Tailwind CSS v4 via `@tailwindcss/vite` and `@import "tailwindcss";` in `src/styles/global.css`.
- **UI Islands**: Preact (`@astrojs/preact`) used strictly for interactive islands (the Cmd+K palette).
- **Edge & Cloud**:
  - Cloudflare Pages / Workers
  - Cloudflare D1 (SQLite at the edge for blog posts, tags, uptime history)
  - Cloudflare R2 (image uploads)
  - Cloudflare Cron Triggers (`scheduled()` handler in custom worker entrypoint)
  - Cloudflare Access (`Cf-Access-Jwt-Assertion` cryptographic verification defense-in-depth)
- **Typography**: Archivo (variable) and Commit Mono (code), self-hosted from `src/assets/fonts/`.
- **Package Manager**: `pnpm`.

---

## 2. Essential Commands

```bash
# Development
pnpm dev             # Start local Astro dev server
pnpm preview         # Build and preview locally with Astro
pnpm build           # Build for production / Cloudflare

# Local Cloudflare emulation
pnpm wrangler dev    # Run with local workerd runtime & D1/R2 emulation

# Code Quality & Tests
pnpm typecheck       # astro check / tsc --noEmit
pnpm lint            # eslint . --ext .js,.ts,.astro
pnpm format          # prettier --write .
pnpm test            # Run unit tests (auth, db, markdown, search, status, minecraft, upload)
pnpm test:e2e        # Run Playwright real-browser tests (Chromium, CSP, console, network)
pnpm todos           # List all TODO(sodiq) placeholders across the codebase
```

---

## 3. Design: The Workstation

- **Idea**: the home page behaves like a tiling desktop (niri). Six workspaces stack vertically; each holds windows in columns on a horizontal strip. Overview zooms out to all of them (button or `O`); on phones it shows cards. Without JavaScript it is an ordinary scrolling page.
- **A wallpaper is the theme**: 22 of them, `split` (the logo) is the default, five are light. The visitor picks one from the palette in the bar, where a chip is a small tiled screen in the colours of its theme. The choice is `data-wall` on `<html>`, stored in `localStorage` as `wall`. `public/theme-init.js` runs in `<head>` before the first paint and adds the class `dark` for all but the light ones. A theme lives in four places: the names in `src/lib/walls.ts`, the palette in `wall.css`, the drawing in `public/ws/walls.js` (`raster` and `tiles`: `wall.js`) and the `--win` colour in `theme-init.js`. `src/lib/walls.test.ts` checks that they agree and that text is readable.
- **Styles** in `src/styles/`: `wall.css` (the palettes), `site.css` (bar, windows, home page), `overview.css`, `pages.css` (project pages), `global.css` (Tailwind and inner pages). Take colours from the palette variables, never as fixed values.
- **Browser scripts** in `public/ws/`, plain files without a framework: `strip.js` (workspaces, Overview), `walls.js`, `wall.js`, `monitor.js`, `model.js`, `tools.js`.
- **Texts**: page texts and code windows are HTML files in `src/work/`; texts that the admin can edit are in `src/lib/site-content.ts`, rendered with `getSiteCopy()` inside an element of their own with `data-edit-key`; profile addresses are in `strings.site`.
- **Code windows** are copies. A link with line numbers names the commit the code was copied from, never a branch (`src/lib/code-links.test.ts`). Compare the window with that commit when you add one.
- **Copy**: plain words and checkable facts. No arrows added to links, no `·` joiners, no decorative labels above headings. Simulated data is labelled as simulated.
- **Motion**: only as an answer to the visitor, apart from the slow wallpaper. Respect `prefers-reduced-motion: reduce` everywhere.
- **No view transitions**: navigation is a full page load.
- **Rejected by Sodiq as the look of the site, do not propose again**: night, moon and mountain scenes, ikat, pale green, and the former green (`moire`) and red (`strands`) themes.

---

## 4. Architecture & Key Rules

1. **Rendering & Caching**:
   - All pages (`/`, `/blog`, `/projects`, `/projects/[slug]`, `/uses`, `/now`, `/404`) are rendered on-demand (`export const prerender = false`) through Cloudflare Workers.
   - Caching uses Astro's route cache via `cacheCloudflare()` provider configured in `astro.config.mjs` and `Astro.cache.set({ maxAge, swr, tags })`.
   - Tags like `['home', 'blog', 'projects', 'pages']` are used so that admin can call `Astro.cache.invalidate({ tags: ['blog'] })` for instant CDN purging.
   - Vite `build.assetsInlineLimit: 0` ensures fonts and assets are emitted as external files, allowing strict `font-src 'self'` without `data:`.
2. **Session KV Namespace**:
   - The `SESSION` KV namespace in `wrangler.jsonc` is automatically used by `@astrojs/cloudflare` v14 to store Astro sessions. It must be kept configured.
3. **Cron Triggers (Status Checks) & Limits**:
   - Wired via `wrangler.jsonc` (`triggers.crons: ["*/5 * * * *"]`).
   - Implemented via custom worker entrypoint (`src/worker.ts`) exporting `scheduled()` that calls `src/lib/status.ts` directly.
   - Cloudflare Workers Free allows 10 ms CPU per request and 5 Cron Triggers per account.
   - Cloudflare Workers Paid provides default 30 s CPU per request (max 5 minutes) and 250 Cron Triggers per account.
   - Paused projects (`status: 'paused'`) are strictly skipped by the cron, show "coming soon" in UI, and are excluded from overall banner and uptime math.
   - Status checks for `sodops.uz` probe `/api/health` (no-store, lightweight D1 SELECT 1) to prevent self-inflicted cache misses.
   - D1 Free allows 5M rows read per day. Never scan `uptime_checks` on a hot path: read the latest check per project with `LATEST_CHECK_PER_PROJECT_SQL` (one indexed row per project), and prune old checks only on the daily cleanup tick (`isDailyCleanupTick`, 03:00 UTC).
4. **Public Content Safety & Indexing**:
   - Controlled by `SITE_INDEXING` environment variable (code default: `"off"`). **Production currently sets `"on"` in `wrangler.jsonc` `vars`**; Worker previews force `"off"`.
   - While `SITE_INDEXING` is `"off"`: `X-Robots-Tag: noindex, nofollow` is sent on all hosts, `robots.txt` serves `Disallow: /`, `<meta name="robots" content="noindex, nofollow">` is rendered, and `sitemap.xml` returns 404 + noindex.
   - Never write invented facts about Sodiq. Any unstated facts must use `TODO(sodiq)` placeholders, listed via `pnpm todos`.
5. **Admin Security & Authentication**:
   - `/admin/*` is protected by Cloudflare Access under team domain `sodops.cloudflareaccess.com` (team name `sodops`). The Access application covers `admin*`, so every admin endpoint lives under `/admin/api/*` (`src/pages/admin/api/`). `/api/admin/*` no longer has routes; the middleware still answers it with 401.
   - Endpoints are written with `adminRoute()` (`src/lib/admin-api.ts`): session, same `Origin` on writes, JSON only, size limit, errors as `{ error }`, cache purge with its real result in `purged`. Throw `AdminError(status, message)` for anything the owner should read, in Uzbek.
   - 412 means the item was changed elsewhere since the editor loaded it (posts: `expected_updated_at`, texts: `expected`). 409 means the address is taken.
   - Every change first stores the earlier state in `revisions` (`src/lib/revisions.ts`) in the same D1 batch. Restoring is itself recorded.
   - Must be accessed via custom domain (`preview.sodops.uz`, later adding apex `sodops.uz`); does not work on ephemeral `*.workers.dev`.
   - API endpoints verify `Cf-Access-Jwt-Assertion` cryptographic RS256 signature against Access JWKS certs, `aud` claim, `iss` claim (`https://sodops.cloudflareaccess.com`), future `exp`, and email matching.
   - Allowed emails are loaded from `ADMIN_EMAILS` (comma-separated, allowing primary email + GitHub OAuth).
   - `DEV_BYPASS_AUTH` is honored **only** when `import.meta.env.DEV === true` AND `host === 'localhost' | '127.0.0.1'`. Otherwise, fail closed.
   - The panel is `src/admin/`: `store.ts` (items, drafts in `localStorage`, saving; tested in `src/lib/admin-store.test.ts`), `editor.ts`, `main.ts` (windows, preview), `ui.ts`, styles in `src/styles/admin.css`. Its text is Uzbek. Text and project previews are the real public page in a sandboxed frame without scripts, filled through `data-edit-key` and `data-project-field`.
   - Reactions and comments (`src/lib/talk.ts`, `/api/talk/[slug]`, `src/components/Talk.astro`) are the only public writes. A comment is public only after the owner approves it under Izohlar. Visitor addresses are used only as a rate limiter key and are never stored; keep it that way. The part under a post is loaded by script because the page is cached. Text is set with `textContent`, never as HTML.
6. **R2 Uploads & Images**:
   - No R2 bucket is bound yet: upload answers 503 and the panel hides its image button until `UPLOADS_BUCKET` exists.
   - Allowed MIME types: `image/png`, `image/jpeg`, `image/webp`, `image/avif`, `image/gif`.
   - **`image/svg+xml` is strictly forbidden** to prevent stored XSS.
   - Max file size: 5MB. Magic bytes validated.
   - Served with correct `Content-Type` and `X-Content-Type-Options: nosniff`.
7. **Content Security Policy (CSP) & Defense in Depth**:
   - Strict XSS protection via `rehype-sanitize` AST schema for rendered Markdown (never regex-based sanitization).
   - Public pages enforce strict CSP (`script-src 'self' <hashes>`) with **zero** `unsafe-inline` scripts. Build-time hash verification via `scripts/verify-csp-hashes.mjs` enforces hash synchronization.
   - `Strict-Transport-Security: max-age=15552000` is enforced on all responses.
   - `frame-src` allows `self` and Sodiq's project domains (`https://sodops.uz`, `https://*.sodops.uz`) for safe iframe previews.
8. **Deferred Features & Out of Scope**:
   - Dynamic per-post OG image generation is deferred ("later").
   - Full archive zip export is deferred ("later").
   - 3D interactive graphics (Three.js / WebGL) are explicitly out of scope for this minimal text-first platform.
9. **Code Conventions & Placeholders**:
   - Keep interface strings (navigation, labels, metadata) in `src/lib/strings.ts` for future Uzbek (`uz`) localization. Page texts live where section 3 says.
   - Mark incomplete copy or data with `TODO(sodiq)`. Run `pnpm todos` to inspect.
   - Agent runtime instructions are in `AGENTS.md`. Both files cross-reference each other.
