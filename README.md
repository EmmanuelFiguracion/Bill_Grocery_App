# Bills & Groceries (family home app)

Family home app for two people sharing one household. It opens on a **Home** page with three sections:

- **Medical Records:** records for Emmanuel, Mary Grace and Sean Grei: sickness, check-up and check-out dates,
  hospital, attending physician, diagnosis and the reseta (each medicine with dose, times a day, dose times,
  start date and number of days). Today's medicines are listed at the top.
- **Bills & Groceries:** monthly bills (mark paid with undo confirmation, edit, add, month slider, grocery budget bar),
  groceries (month lists, grid/list, photos, expiry colours, copy to shopping list, fill in price/qty/expiry while
  shopping, monthly summary) and history (bill trends, grocery spending per month).
- **Family & Birthdays:** people with relation, birthday, cellphone, email and place; people can sit inside another
  person (e.g. Brother of Emmanuel) and are grouped by relation; upcoming birthdays; per-person reminders shown on Home.

Data is saved in **Firebase** (Authentication + Firestore) and shared live between both phones. Each person signs in with their own
email and password and stays signed in on that phone.

## Files

| File | What it is |
|---|---|
| `index.html` | The page; holds the prototype's screens inside `<template id="screens">` |
| `logic.js` | The prototype's logic (real dates instead of the fixed demo date, no sample data) |
| `app.js` | Draws the screens, sign-in, household sharing, saving and live sync (Firebase) |
| `dclogic.js` | Small base class the logic uses |
| `config.js` | **Your Firebase web app settings (`firebaseConfig`) go here** |
| `firestore.rules` | Security rules; paste into Firestore → Rules and publish |
| `vendor/` | Preact and the Firebase SDK (bundled so the app has no build step) |
| `manifest.webmanifest`, `sw.js`, `icons/` | Lets you add the app to your phone's home screen |

## One-time setup

1. **Firebase project:** at console.firebase.google.com create a project (e.g. `bills-groceries`; Analytics can be off).
2. **Web app:** on the project home click the `</>` icon, register the app (no Firebase Hosting), and copy the
   `firebaseConfig` values into `config.js`. Commit and push. (These values are public by design.)
3. **Sign-in:** Build → Authentication → Get started → Sign-in method → **Email/Password** → Enable.
   Then Authentication → Settings → **Authorized domains** → add your Netlify address (e.g. `your-site.netlify.app`).
4. **Database:** Build → Firestore Database → Create database → location `asia-southeast1` → production mode.
   Open the **Rules** tab, replace everything with the contents of `firestore.rules`, and click **Publish**.
5. **Netlify:** Add new site → Import an existing project → GitHub → `Bill_Grocery_App`.
   No build command; publish directory `.` (already set in `netlify.toml`). Every push to `main` redeploys.
6. **First use:**
   - You: open the site, **Create a new account**, then **Create a new household**.
     The 6-letter household code is at the bottom of the **History** tab.
   - Your wife: create her own account and type that code under **Join with a household code**.
   Each phone stays signed in until you tap **Sign out** (bottom of History).
7. **Phone icon:** Safari (iPhone): Share → Add to Home Screen. Chrome (Android): ⋮ → Add to Home screen.

## Notes

- Both phones update live. If you both edit at the very same moment, the last save wins.
- Grocery items you add by hand are counted as bought in the month you are viewing (same as the prototype).
- Photos are stored as small thumbnails, each in its own Firestore document (no Firebase Storage or billing needed).
- Free Spark plan limits (50,000 reads and 20,000 writes a day) are far above what two people use.
