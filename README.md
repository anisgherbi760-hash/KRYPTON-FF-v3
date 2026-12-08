# KRYPTON FF — UNLOCK YOUR GAMING IDENTITY

Independent full-stack Free Fire Account Information Checker, Algeria Diamond Top-Up Platform, Complaints & Notifications System, and KRYPTON AI Support Assistant (Web + Node.js Express API + Netlify Functions + Vercel Serverless + Supabase + Capacitor Android).

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite (`dist/`), Tailwind CSS v4, Three.js (3D DNA helix backdrop), Lucide React, Motion. All API calls route through `src/lib/api.ts` (`VITE_API_BASE_URL` optional for decoupled backends; defaults to same-origin `/api/*`).
- **Backend**: Node.js + Express (`server.ts` exports `createApp()`):
  - **Local / Standalone Node**: `npm run dev` (`tsx server.ts`) or `NODE_ENV=production npm start` (`node server.ts`).
  - **Netlify Functions**: `netlify/functions/api.ts` (`serverless-http`) + `netlify.toml` forced `/api/*` redirects.
  - **Vercel Serverless**: `/api/index.ts` & `/api/[...slug].ts` + `vercel.json`.
- **Database & Auth**: Stateless Supabase PostgreSQL (`public.users`, `public.diamond_packages`, `public.topup_orders`, `public.complaints`, `public.user_notifications`, `public.used_challenges`, `public.rate_limits`) + Private Supabase Storage (`supabase/schema.sql`), plus Resend (`RESEND_API_KEY`) for email verification and password reset tokens. Local development falls back to local JSON storage only when running outside production without Supabase.
- **Android**: Capacitor (`capacitor.config.json`, `android/`) configured to package `dist/` into an installable APK via Android Studio and Gradle.

## Independent Dedicated Views

1. **Welcome Gate**: First-open welcome screen featuring the official KRYPTON FF logo, Free Fire key artwork, and **"دخول إلى المنصة"** entry CTA.
2. **Account Checker (`checker`)**: Calls `POST /api/freefire/check-account` (rate-limited, human-verified, Zod-validated) connected strictly to an authorized external Free Fire JSON API (`FREE_FIRE_API_URL`) with SSRF protection. If no provider URL is configured, the platform cleanly reports `503` without fabricating mock results.
3. **Diamond Top-Up (`topup`)**: Dedicated Free Fire DZD catalog starting at **100 Diamonds = 270 DZD**, always accessible on Home and Top-Up views.
4. **Flexy Ooredoo Payment (`payment`)**: Exclusive **Flexy Ooredoo** manual verification desk with transfer instructions, reference input, proof upload to private Supabase Storage (`/api/proofs/:fileName`, Admin-only), and `KFF-XXXXXX` status tracking.
5. **Official Gallery (`gallery`)**: Official Garena Free Fire banners and character renders.
6. **Complaints & Notifications (`complaints`)**: Registered-user complaints (`CMP-XXXXXX`), immediate KRYPTON AI receipt reply, follow-up thread, and real notifications on Admin replies.
7. **KRYPTON AI Chat**: Floating multi-language assistant (Arabic, Algerian Darja, French, English) grounded in official knowledge base and strictly scoped user DB records.

---

## Environment Separation (AI Studio Dev vs Netlify vs Vercel)

| Environment | `APP_URL` | API Execution | OAuth Callbacks |
| --- | --- | --- | --- |
| **Google AI Studio Dev** | Injected `https://ais-dev-...run.app` | Local `tsx server.ts` | `{AI_STUDIO_APP_URL}/api/auth/oauth/.../callback` |
| **Netlify Production / Preview** | `https://<SITE>.netlify.app` (or auto `URL` / `DEPLOY_PRIME_URL`) | `netlify/functions/api.ts` (or external `VITE_API_BASE_URL`) | `{APP_URL}/api/auth/oauth/.../callback` |
| **Vercel Preview / Production** | Production domain (unset in Preview) | `api/index.ts` + `api/[...slug].ts` | `{APP_URL}/api/auth/oauth/.../callback` |

---

## Netlify Deployment Guide

`netlify.toml` is pre-configured with:
- **Build command**: `npm run build` (`vite build`)
- **Publish directory**: `dist`
- **Functions directory**: `netlify/functions` (`esbuild`, `external_node_modules = ["vite"]`)
- **Forced API Routing**: `/api/* -> /.netlify/functions/api/:splat` (`status = 200`, `force = true`)
- **SPA Fallback**: `/* -> /index.html` (`status = 200`)

### Required Netlify Environment Variables (`Site configuration -> Environment variables`)

- `NODE_ENV=production`
- `APP_URL=https://comfy-cendol-f765e2.netlify.app` *(or your custom domain)*
- `ALLOWED_ORIGINS=https://comfy-cendol-f765e2.netlify.app`
- `SESSION_SECRET` *(32+ random characters — mandatory in production)*
- `ADMIN_PASSCODE` *(12+ strong characters; locks single admin across cold starts)*
- `ADMIN_EMAIL=admin@krypton-ff.dz`
- `RESEND_API_KEY`, `MAIL_FROM` *(for email verification and password reset links)*
- `FLEXY_OOREDOO_NUMBER`
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` *(optional; automatically falls back to signed math challenge if unset/blocked)*
- `GEMINI_API_KEY` *(server-side only)*
- `FREE_FIRE_API_URL`, `FREE_FIRE_API_KEY` *(optional server-side JSON endpoint)*
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
- `VITE_API_BASE_URL` *(leave **empty** when using Netlify Functions; set only if using a separate external Node host)*

### Supabase Production Setup

1. Run `supabase/schema.sql` in **Supabase SQL Editor** (creates `users`, `diamond_packages`, `topup_orders`, `complaints`, `user_notifications`, `used_challenges`, `rate_limits`, `check_rate_limit` RPC, RLS policies, and private `payment-proofs` bucket).
2. In **Authentication -> URL Configuration**, set **Site URL** to your live domain and add redirect URLs (`https://your-production-domain.vercel.app/**`, custom domain, etc.).

---

## Vercel Deployment Guide

`vercel.json`, `api/index.ts`, and `api/[...slug].ts` configure Vercel Serverless Functions:
- **Framework**: Vite
- **Build Command**: `npm run build` (`vite build`)
- **Output Directory**: `dist`
- **API Routing**: `/api/(.*)` routes to `api/index.ts?path=$1` co-running Express
- **SPA Fallback**: `/*` routes to `/index.html`

### Required Vercel Environment Variables (`Project Settings -> Environment Variables`)

- `APP_URL=https://your-production-domain.vercel.app` *(or custom production domain)*
- `ALLOWED_ORIGINS=https://your-production-domain.vercel.app`
- `SESSION_SECRET` *(32+ random characters — mandatory in production)*
- `ADMIN_PASSCODE` *(12+ strong characters)*
- `ADMIN_EMAIL=admin@krypton-ff.dz`
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`, `MAIL_FROM`
- `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` *(optional)*
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`
- `FREE_FIRE_API_URL`, `FREE_FIRE_API_KEY` *(optional)*
- `VITE_API_BASE_URL` *(leave empty for same-origin `/api/*` Vercel Serverless Functions)*

### Required OAuth Redirect URIs in Developer Dashboards

- Google Cloud Console: `{APP_URL}/api/auth/oauth/google/callback`
- TikTok Developers: `{APP_URL}/api/auth/oauth/tiktok/callback`


---

## Local Setup & Deploy Commands

```bash
npm install
cp .env.example .env
npm run dev          # Google AI Studio / local dev server on port 3000
npm run lint         # TypeScript typecheck
npm run build        # Build production frontend bundle into dist/
NODE_ENV=production npm start

# Deploy to Netlify
npx netlify-cli deploy --build         # Preview deploy
npx netlify-cli deploy --build --prod  # Production deploy

# Deploy to Vercel
npx vercel --prod
```

### Android APK Build (Capacitor + Android Studio / Gradle)

When packaging the Android APK, build `dist/` with `VITE_API_BASE_URL` pointing to your live Vercel production URL so the APK communicates with your independent backend instead of `https://localhost`:

```bash
VITE_API_BASE_URL=https://your-production-domain.vercel.app npm run cap:build
npm run cap:open

# Or compile APK via Gradle (requires JDK 17+ & Android SDK):
cd android && ./gradlew assembleDebug    # Debug APK -> android/app/build/outputs/apk/debug/app-debug.apk
cd android && ./gradlew assembleRelease  # Release APK -> android/app/build/outputs/apk/release/
```


---

## Security Notes

- Never place `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_SECRET`, `TIKTOK_CLIENT_SECRET`, `ADMIN_PASSCODE`, or `SESSION_SECRET` inside `VITE_*` variables or client files.
- Only one administrator account (`admin-single`) is permitted; user registration never assigns admin roles.
- KRYPTON FF never asks for Free Fire account passwords or game OTP codes.
