# KRYPTON FF — Supabase Integration & Database Schema

This directory contains the database migration schema (`schema.sql`) and configuration details for **KRYPTON FF**.

## Database Tables

1. **`profiles`**: User account profiles linked to Supabase Auth (`auth.users`), storing username, phone, favorite Free Fire UID, and role (`user` / `admin`).
2. **`diamond_packages`**: Free Fire diamond bundles catalog co-seeded with DZD pricing (e.g., 100 Diamonds = 270 DZD).
3. **`topup_orders`**: Diamond top-up orders tracking Flexy Ooredoo payments, transaction references, proof image URLs, and verification statuses (`awaiting_verification`, `completed`, `rejected`).
4. **`account_check_logs`**: History of Free Fire UID account checks.
5. **`complaints`**: User complaints and support tickets (`CMP-XXXXXX`), chat messages, KRYPTON AI automated receipts, and admin responses.
6. **`user_notifications`**: In-app notifications for order updates and complaint replies.
7. **`ai_conversations`**: Multi-turn KRYPTON AI chat transcripts and session logs.

## Storage Bucket

- **`payment-proofs`**: Private storage bucket storing Flexy Ooredoo transaction receipt images uploaded by users. Only accessible via secure admin backend endpoints (`/api/proofs/:fileName`).

## Row Level Security (RLS)

All tables have RLS enabled with strict policies ensuring users can only read and write their own records, while server-side operations utilize the `SUPABASE_SERVICE_ROLE_KEY` securely.
