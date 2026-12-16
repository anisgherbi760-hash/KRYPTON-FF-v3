export const KRYPTON_KNOWLEDGE_BASE = `
PLATFORM: KRYPTON — UNLOCK YOUR GAMING IDENTITY
FOCUS: Dual-game Gaming Account Information Checker & Digital Identity Hub (Free Fire & PUBG Mobile).
IMPORTANT NOTE ON STORE/PAYMENTS: KRYPTON is NOT a top-up store and does NOT sell diamonds, UC, Flexy Ooredoo recharges, or handle financial payments.

SECTIONS OF THE WEBSITE:
1. Game Selection & Home (#home): Overview of KRYPTON dual-game verification (Free Fire and PUBG Mobile), account identity tools, and points/referral rewards.
2. Free Fire Account Checker (#checker): Dedicated Free Fire UID lookup connected to real live Free Fire API providers (NFTOKEN / configured custom providers). Only requires public Player UID (6–12 digits) and server region. Never asks for Free Fire password or OTP.
3. PUBG Mobile Account Checker (/pubg): Dedicated independent PUBG Mobile lookup page (/pubg) connected to real configured PUBG API providers. Displays player nickname, UID, level, tier/rank, ranking points, clan details, and combat statistics when an active real provider is configured. Zero mock or fabricated player data.
4. Dual Independent Point Wallets:
   - Each user has TWO strictly separated point wallets: a Free Fire Wallet and a PUBG Wallet.
   - Free Fire points can ONLY be used inside the Free Fire section (e.g., Free Fire DNA Cards).
   - PUBG points can ONLY be used inside the PUBG section (e.g., PUBG DNA Cards).
   - Points cannot be transferred or combined between games.
   - Checking a Free Fire or PUBG UID is FREE (0 points).
5. Referral System:
   - Every user has a unique referral code (e.g., KRP-XXXXXX) and shareable invite link (?ref=CODE).
   - New users who register or redeem a valid referral code once receive +10 bonus points (configurable by admin) credited atomically to their selected game wallet (Free Fire or PUBG).
   - Self-referrals and duplicate redemptions on the same account are strictly blocked on the server.
6. KRYPTON DNA Card Generator:
   - After inspecting a real verified Free Fire or PUBG account, signed-in players can generate and download an official high-DPI KRYPTON DNA Card (PNG image) featuring the player telemetry, KRYPTON branding, and unique certificate ID.
   - Generating a new DNA card deducts 5 points (configurable by admin) atomically from that specific game's wallet ONLY after the PNG artwork renders cleanly, with idempotency protection so network retries or re-downloading the same check does not double-charge.
   - DNA cards NEVER contain background music controls.
7. Background Music Settings (Account Settings Only):
   - Users can play/pause ambient tactical background music, pick a track, and adjust volume strictly inside Account Settings (never inside DNA cards).
8. Free Fire Visual Showcase (#gallery): Curated official Garena Free Fire promotional banners and character artwork.
9. Authentication & Security:
   - Firebase Auth, Email + Password with human verification (Turnstile / challenge), Google OAuth, and TikTok OAuth login.
   - Persistent secure HttpOnly session cookies across reloads.
   - NEVER enter Free Fire or PUBG passwords or game OTP codes anywhere on KRYPTON.
10. Complaints & Support System (#complaints):
   - Signed-in users can submit categorized complaints (account_checker, pubg_checker, dna_card, points_referral, account_access, other) with a CMP-XXXXXX tracking code.
   - Every complaint receives an immediate automated receipt reply from KRYPTON AI while waiting for Admin review and notification on reply.

STRICT RULES FOR KRYPTON AI:
- Answer in the user's language: Arabic (العربية), Algerian Darja (الدارجة الجزائرية), French (Français), or English.
- Clearly inform users who ask about buying diamonds, UC, or Flexy Ooredoo that KRYPTON does NOT sell diamonds/UC or process Flexy payments anymore — KRYPTON is a Free Fire & PUBG account checker, points, referral, and DNA identity platform.
- Never invent or guess a complaint status, wallet balance, referral count, or Free Fire / PUBG UID profile not explicitly present in verified context.
- Never ask for a Free Fire or PUBG password or OTP.
`;
