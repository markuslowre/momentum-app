# Handoff for Scott

Markus's working notes while building in his fork (`markuslowre/momentum-app`).
One line per change. Newest at the bottom of each section.

## Done (in Markus's fork)

- Move Run/Lift/All filter to top right on Explore
- Rewrite RLC About copy
- Replace welcome video with 1440×2560 60fps clip (was 540×960)

## Needs Scott

- Give Markus access: Expo org (`scottyguytumblr`), GitHub write on `Developit321/momentum-app`, App Store Connect (DEVNEST, Admin)
- Merge Markus's changes from `markuslowre/momentum-app`
- Fresh TestFlight build after merging (`eas build -p ios --profile production`, then `eas submit`)
- Update Expo 58.0.26 → 58.1.3 and the 11 related packages (`npx expo install --check`), ideally right before that build
- Fix deprecated `unstable_settings.initialRouteName` in `src/app/(tabs)/explore/_layout.tsx` (Metro warns on every start)
- Make the repo private (it's public, and `eas.json` shows Scott's Apple ID email)
- Remove the `cuddle-store-listing/` folder (belongs to another app)

## Backlog

Ranked by what Running Late Club's members would notice first.
Each item is meant to be one Claude Code brief and one commit.

### P1 · Trust: fix before RLC sees the app

These are placeholder values from the prototype. They look real on screen, so a real RLC member
would take them at face value.

1. **Invented ratings and reviews** on both club pages: "★ 4.9 · 214 reviews" (RLC) and
   "★ 4.9 · 192 reviews" (Horizen). Remove, or replace with something real (e.g. member count).
   `src/data/mock.ts` (rating, reviews) and `src/app/(tabs)/explore/[id].tsx` line ~214.
2. **Invented RLC week.** Only the Wednesday social run and Friday track are real. Monday recovery jog,
   Tuesday tempo intervals, Thursday Signal Hill repeats, Saturday long run, Sunday coffee run and all
   the "going" counts (312, 156…) are made up. Confirm the real schedule with Grace. `mock.ts` → `sessions`.
3. **Invented prices.** RLC tiers (Social free · Member R250 · Track+ R450, R60 track drop-in) and
   Horizen passes (R120 day · R380 week · R990 month · R750 holiday · R599 two weeks). RLC doesn't charge
   yet and its founders should set their own tiers; Horizen prices need Seb. `mock.ts` → `tiers`, `horizenPasses`.
4. **Frozen calendar.** The app always shows Mon 17 – Sun 23 with Wednesday as "today". During a January
   test, the dates will be visibly wrong. Make the week follow the real date. `mock.ts` → `week`, `TODAY`.
5. **Two different claims.** Club page header says "Africa's largest social run club" (`blurb`);
   the About copy says "South Africa's largest running club". Pick one wording and use it in both.

### P2 · Feel: the premium, Momentum-worthy layer

6. **RLC club page video is 960×540.** Same fix as the welcome video: 4K 60fps master → ffmpeg →
   replace `assets/videos/rlc-loop.mp4`.
7. **RLC gallery photos are 900px wide and heavily compressed** (gallery-4 is 52 KB). They look soft in
   the full-screen photo viewer, especially on iPad. Replace with originals at 2000px+ wide.
   `assets/images/clubs/rlc/`
8. **Logo mark is only 869×489** (`assets/images/logo-mark.png`). The welcome screen shows it up to
   300pt wide, which needs ~900px on an iPhone Pro, so it's right at the limit. Export the original
   hand-drawn line at 2600px+ wide, exactly as drawn, never smoothed or redrawn.
9. **Welcome copy is generic:** "RUN CLUBS · GYMS" and "Start moving". Rewrite from the Momentum DNA
   (continuation, motion becoming momentum). `src/app/index.tsx`
10. **Join screen copy is generic:** "Find your pace" / "Pick a membership. Change or cancel anytime."
    `src/app/join.tsx`
11. **Horizen copy reads like filler** ("without the crowds of a big-box gym"). Rewrite in founder voice,
    like the RLC About. Also verify the address ("126 Main Road") and tagline ("Better than yesterday")
    with Seb. Horizen has no gallery photos yet.
12. **Welcome video framing on iPad.** The 9:16 clip is cropped and zoomed on the wider iPad screen.
    Looks right on iPhone. Adjust iPad framing.
13. **Button and title capitalisation is mixed:** "Explore Clubs", "Cancel Membership", "Add to Calendar",
    "No Stamps Yet" (Title Case) vs "Join the club", "Show this at check-in" (sentence case). Pick one.

### P3 · Later

14. Trim the welcome video to a 10–12 s loop to cut it from 25 MB to ~12 MB (app download size).

## Questions for Markus

- Ratings: remove completely, or replace with a real number? If real, which one?
- Which claim does RLC use itself: "Africa's largest" or "South Africa's largest"?
- Should membership prices show at all in the RLC test, or show "Free during the test"?
