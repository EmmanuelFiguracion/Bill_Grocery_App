# Bills & Groceries

Household bills and grocery tracker for two people sharing one household. It is the approved
prototype ("B · Working prototype"), with the same screens and logic, running as a real web app:

- **Bills:** monthly bills, mark as paid, edit name/category/amount/due day, add bills, month slider, grocery budget bar.
- **Groceries:** month lists, grid/list view, photos, expiry colours, copy to shopping list, fill in price/qty/expiry while shopping, monthly summary.
- **History:** this month, bill trends per month, grocery spending per month.

Data is saved in **Supabase** and shared live between both phones. Each person signs in with their own
email and password and stays signed in on that phone.

## Files

| File | What it is |
|---|---|
| `index.html` | The page; holds the prototype's screens inside `<template id="screens">` |
| `logic.js` | The prototype's logic (real dates instead of the fixed demo date, no sample data) |
| `app.js` | Draws the screens, sign-in, household sharing, saving and live sync |
| `dclogic.js` | Small base class the logic uses |
| `config.js` | **Your Supabase URL and anon key go here** |
| `supabase/setup.sql` | Tables, security rules and functions; run once in Supabase |
| `vendor/` | Preact and supabase-js (bundled so the app has no build step) |
| `manifest.webmanifest`, `sw.js`, `icons/` | Lets you add the app to your phone's home screen |

## One-time setup

1. **Supabase project:** at supabase.com create a new project (free tier), e.g. `bills-groceries`.
2. **Database:** open **SQL Editor → New query**, paste all of `supabase/setup.sql`, press **Run**.
3. **Sign-in settings:** in **Authentication → Sign In / Providers → Email**, either keep
   "Confirm email" on (you each click a link in your inbox once) or turn it off for instant sign-up.
   Under **Authentication → URL Configuration**, set **Site URL** to your Netlify address.
4. **Keys:** in **Project Settings → API** copy the **Project URL** and the **anon public** key into
   `config.js`, then commit and push. (The anon key is safe to publish; the security rules in
   `setup.sql` decide who can read what.)
5. **Netlify:** **Add new site → Import an existing project → GitHub →** `Bill_Grocery_App`.
   No build command; publish directory `.` (already set in `netlify.toml`). Every push to `main` redeploys.
6. **First use:**
   - You: open the site, **Create a new account**, sign in, tap **Create a new household**.
     The 6-letter household code is at the bottom of the **History** tab.
   - Your wife: create her own account, sign in, type that code under **Join with a household code**.
7. **Phone icon:** open the site in Safari (iPhone: Share → Add to Home Screen) or Chrome
   (Android: ⋮ → Add to Home screen).

## Notes

- Both phones update live. If you both edit at the very same moment, the last save wins.
- Grocery items you add by hand are counted as bought in the month you are viewing (same as the prototype).
- Photos are stored as small thumbnails inside the household data.
