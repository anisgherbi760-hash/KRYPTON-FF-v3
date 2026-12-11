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
