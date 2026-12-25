# KRYPTON FF — Supabase Integration & Database Schema

This directory contains the database migration schema (`schema.sql`), standalone table migrations (`migrations/`), and configuration details for **KRYPTON FF**.

## Database Tables

1. **`users`**: Primary user accounts table (`public.users`) storing username, email, phone, favorite Free Fire UID, verification/reset token hashes, auth provider (`local`, `supabase`, `google`, `tiktok`, `firebase`), and security fields. Standalone idempotent migration: `migrations/20261211_create_public_users.sql`.
2. **`profiles`**: Legacy user profile table linked to `auth.users` (retained only for backward compatibility).
3. **`diamond_packages`**: Free Fire diamond bundles catalog co-seeded with DZD pricing (e.g., 100 Diamonds = 270 DZD).
4. **`topup_orders`**: Diamond top-up orders tracking Flexy Ooredoo payments, transaction references, proof image URLs, and verification statuses (`awaiting_verification`, `completed`, `rejected`).
5. **`account_check_logs`**: History of Free Fire UID account checks.
6. **`complaints`**: User complaints and support tickets (`CMP-XXXXXX`), chat messages, KRYPTON AI automated receipts, and admin responses.
7. **`user_notifications`**: In-app notifications for order updates and complaint replies.
8. **`ai_conversations`**: Multi-turn KRYPTON AI chat transcripts and session logs.

## Storage Bucket

- **`payment-proofs`**: Private storage bucket storing Flexy Ooredoo transaction receipt images uploaded by users. Only accessible via secure admin backend endpoints (`/api/proofs/:fileName`).

## Row Level Security (RLS)

All tables have RLS enabled with strict policies ensuring users can only read and write their own records, while server-side operations utilize the `SUPABASE_SERVICE_ROLE_KEY` securely.

## Telemetry, Privacy & Retention Policy (`migrations/20261225_user_telemetry_and_activity.sql`)

- **Table `public.user_activity_logs`** (and nullable `last_*` columns on `public.users` / extended columns on `public.login_attempts`) records UTC server-side events: `login_success`, `login_failed`, `logout`, `logout_all`, `freefire_check`, `pubg_check`, `freefire_likes`, `api_error`, and `security_event`.
- **Admin-Only Access**: Row Level Security revokes all `public`, `anon`, and `authenticated` privileges on `public.user_activity_logs`. Only the server-side `service_role` client reads/writes raw IPs, browser-reported device info, and approximate IP geolocation.
- **Data Minimization & Transparency**:
  - Device info (`browser`, `os`, `device_category`, `screen_dimensions`) is explicitly labeled `browser_reported` and never treated as verified hardware identity.
  - Geolocation (`country`, `region`, `city`, `timezone`) comes solely from trusted edge headers (`CLOUDFLARE_PROXY_TRUSTED=true` / Vercel edge) or an optional configured `GEOIP_API_KEY` (`ipinfo.io`), returning `null` when unavailable. No GPS is collected.
  - Connecting IP reflects the network endpoint visible to the trusted edge/proxy. The system never claims to bypass VPNs, proxies, or NAT to recover hidden original IPs.
- **Retention & Deletion**: Recommended policy is to prune raw IPs and `user_activity_logs` older than 90 days (e.g., via scheduled Supabase SQL cron `delete from public.user_activity_logs where created_at < now() - interval '90 days';`). Account deletion sets `user_id` to `null` cleanly without breaking aggregate audit integrity.

