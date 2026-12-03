# What is left to do

Updated 4 Dec 2026. Tick items off here when they are done.

## Needs the owner (Ahmed) or someone with his accounts

- [ ] **Discord login.** discord.com/developers → New Application → OAuth2 → add redirect
      `https://gdwaylcbncnakltxreyi.supabase.co/auth/v1/callback` → copy Client ID + Client Secret into
      Supabase → Authentication → Providers → Discord → Enable. The "Continue with Discord" button then appears by itself.
- [ ] **Map files and photos.** Final map versions + 2 more photos per map: Admin → Maps → Edit (photos 2 and 3, .shmap file).
      27 older map versions sit in "Not sorted yet" (not in rotation) — delete or keep as archive.
- [ ] **Rules page.** Admin → Rules page: check the text copied from the 2023/2025 rules.
- [ ] **Eco peace times.** 8 of the 11 eco maps have 10-min peace and a tournament pool allows only 2 of those, so every pool
      gets at least 2 of Glory Heights / Prairie / Seven Kingdoms until some eco maps are reworked to 5 min.
- [ ] Give a helper access: GitHub repo → Settings → Collaborators; Supabase → Organization → Members.

## Deploy check after a change to the server code

- [ ] `node scripts/build-functions.mjs`, then redeploy the changed function (see CLAUDE.md → Deploying).
- [ ] Steam login test: log out, "Continue with Steam", you should land back on the page you were on.

## Ideas (not started)

- Show who is online in a draft room (Supabase realtime presence).
- Player pages: past tournaments, results, Steam link.
- Tournament check-in before the start, match deadlines with reminders.
- Discord webhook: post finished match results to a channel.
- "Report a problem" button on disputed sets for admins.
- Arabic / other languages for the main pages.
