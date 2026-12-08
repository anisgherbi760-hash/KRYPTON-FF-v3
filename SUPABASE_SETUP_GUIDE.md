# KRYPTON FF — Complete Supabase Setup Guide

This guide details how to set up, configure, and connect **Supabase** for the **KRYPTON FF** platform in production (Vercel).

---

## Step 1: Create a Supabase Project

1. Go to [Supabase Dashboard](https://app.supabase.com) and sign in.
2. Click **New Project**, select your organization, enter a project name (e.g., `krypton-ff-dz`), set a secure database password, and choose a region close to your target market (Algeria / Europe).
3. Once the project provisions (~2 minutes), navigate to **Project Settings -> API**.

---

## Step 2: Retrieve API Keys & Project URL

From **Project Settings -> API**, copy:
- **Project URL** (`SUPABASE_URL` / `VITE_SUPABASE_URL`)
- **Project API Anon / Public Key** (`SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY`)
- **Project API Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`) — *Keep this secret! Never expose in frontend code.*

---

## Step 3: Execute Database Schema SQL

1. In the Supabase Dashboard sidebar, click **SQL Editor**.
2. Click **New Query**.
3. Open the file `supabase/schema.sql` from your KRYPTON FF repository, copy its entire contents, and paste them into the SQL Editor.
4. Click **Run** to execute the migration. This will create all required tables, seed the DZD diamond packages catalog, configure indexes, enable RLS policies, and provision the private `payment-proofs` storage bucket.

---

## Step 4: Configure Authentication URL Settings

1. Navigate to **Authentication -> URL Configuration** in Supabase Dashboard.
2. Set **Site URL** to your production domain (e.g., `https://your-app.vercel.app`).
3. Under **Redirect URLs**, add your production domain wildcard (`https://your-app.vercel.app/**`).

---

## Step 5: Configure Environment Variables in Vercel

When deploying to Vercel, add the following environment variables under **Project Settings -> Environment Variables**:

| Variable Name | Description | Scope |
| --- | --- | --- |
| `SUPABASE_URL` | Supabase Project REST URL | Server |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Admin Secret Key | Server (Secret) |
| `SUPABASE_ANON_KEY` | Supabase Public Anon Key | Server / Public |
| `VITE_SUPABASE_URL` | Supabase Project REST URL | Client |
| `VITE_SUPABASE_ANON_KEY` | Supabase Public Anon Key | Client |
| `APP_URL` | Production App Base URL | Server |
| `SESSION_SECRET` | 32+ random secure characters | Server (Secret) |
| `ADMIN_PASSCODE` | Single Admin Secure Passcode | Server (Secret) |

---

## Step 6: Test Database Connection

Verify your deployment by visiting your app's `/api/health` endpoint:
```json
{
  "ok": true,
  "service": "krypton-ff",
  "runtime": "vercel",
  "supabase": {
    "configured": true,
    "connected": true
  }
}
```
If `connected` is `true`, your Supabase PostgreSQL database and RLS policies are fully operational!
