# ThiraiLog

A private diary for the films you watch in theatres. Log each viewing with the date, theatre, who you watched with and what you spent, plan a bucket list for each year, and see your year in numbers. Everything is stored on your device. There are no accounts, no social feeds and no tracking.

Built with Expo SDK 58, React Native 0.88 and Expo Router. The app targets Android, and the web build is used only as a local preview.

## The app

Five tabs sit in a floating bar at the bottom, in this order: **Bucket list, Diary, Home, Library, Settings**. The app always opens on Home.

- **Home:** the current year at a glance.
  - Films, Visits and Spent in three tiles (Spent is shown only once you have entered amounts, rounded to whole rupees).
  - Solo and Group counts with a bar that fills from the left for Solo and from the right for Group.
  - Bucket list progress for this year, with a tap through to the Bucket list.
  - A monthly chart. Once amounts are entered it follows what you spent, before that it follows the films you watched. Tap a month to pick it.
  - The bars and rings fill in after the splash screen ends.
- **Diary:** the viewings of one year at a time, grouped by month. A strip at the top shows the visit count and a year stepper that can move through any year, with or without entries. Tap a row to open it. The Log film button floats at the bottom right. The year you were on is kept when you come back from editing an entry.
- **Bucket list:** a checklist for each year. The strip at the top stays in place and shows how many films you have watched out of the total, with a year stepper. Films are grouped under Up next, Done and Skipped. Tick the box to mark a film watched. Tap a film to open it, change its status (the choice slides across), move it to next year or remove it. Add film adds to the year you are looking at, and opening the list from the Home card always lands on the current year.
- **Library:** Films, Theatres and Statistics.
  - **Films:** every film in your database, grouped by release year, with search. Add a film with a title and a release year, and an optional poster from your photo library. A film can be edited or deleted.
  - **Theatres:** the theatres you have visited, grouped by district, with search, add, edit and delete. Older viewings that only have a typed theatre name can be imported once.
  - **Statistics:** one ticket with the films watched, then Solo, Group and Spent, and a stub for each year showing movies, visits and amount spent.
- **Settings:** Appearance (one tap switches between dark and light), Export backup, Import backup and Erase all data.

Other screens:

- **Log:** add or edit a viewing. Search your saved films, pick the date from a calendar, choose a saved theatre, enter an optional amount (empty counts as 0) and say whether you watched solo or in a group (required). Saving an edit returns to that viewing's page.
- **Viewing detail:** the poster as a floating card, the film name, theatre, date, who you watched with and the amount spent, with Edit and Delete.
- **Film detail:** the poster and every viewing of that film, with a person or people icon for solo or group.

## Look and feel

Two themes, dark and light, both neutral greys with cinema red as the only accent. Dark is the default and the choice is remembered.

- Red is split in two: a deeper red for buttons, tickets and fills, and a lighter or darker red for small text and icons, so it stays readable.
- Numbers use Righteous. Home figures use Fraunces. Titles use a serif.
- On wide windows (the web preview) the content stays in a centred column about 720 px wide, so screens do not stretch.

The colours live in `src/theme/index.tsx`.

## Data and backup

All data is saved as JSON files in the app's document folder (`thirailog/`): viewings, watchlists, the film catalog, theatres and a few settings. On the web preview the same data is kept in the browser's local storage. Poster images you pick are copied into a `posters/` folder, so they survive cache clears.

- Each viewing is its own entry, so the same film can be logged any number of times. Viewings logged on the same day stay in the order you saved them.
- A viewing keeps the theatre name as text, and also a theatre id when the theatre was chosen from the Theatres list.
- Statistics count viewings, not films. Viewings logged before the Solo or Group question existed are left out of those two counts.
- **Export** saves everything as one JSON file, including the poster images stored on the device. **Import** reads that file and adds its viewings, films, theatres, watchlists and posters to what is already there. Anything already there is kept as it is, and a film already on a watchlist is not added twice.
- Importing a phone backup in the web preview shrinks each poster into a small thumbnail kept inside the saved data, because a browser cannot store image files.
- **Erase all data** empties every data file and removes the stored posters, after one confirmation. Your theme choice is kept.

## Running it

```bash
npm install
npx expo start            # development server (use Expo Go or a development build)
npx expo start --web -c   # web preview in the browser, with the cache cleared
```

Expo Go only includes its bundled native modules. If a screen needs a module that Expo Go does not have, build a development client:

```bash
eas build -p android --profile development
npx expo start --dev-client
```

## Checks

```bash
npx tsc --noEmit    # typecheck
npx expo lint       # lint
npx expo-doctor     # project health
```

## Building

Builds run on EAS (`eas.json`):

| Profile | Output | Use |
|---|---|---|
| `development` | development client | local testing with `expo start --dev-client` |
| `preview` | APK (internal) | install on a phone to test |
| `production` | AAB | Google Play (submit track: internal) |

```bash
npx eas-cli@latest build --platform android --profile preview
```

The release build is limited to the `arm64-v8a` architecture with minification and resource shrinking enabled, to keep the APK small. Icons, the splash screen, fonts and other native assets only reach a phone through a new build.

## Project layout

```
src/
  app/          Expo Router routes: (tabs)/ for the five tabs, plus stack screens
  screens/      One file per screen
  components/   Shared UI (cards, buttons, year strip, add pill, pickers, dialogs)
  navigation/   The floating tab bar
  lib/          Data and helpers
    storage.ts    JSON files on the device (one queue for every read and write)
    library.ts    Viewings, watchlists and the film database
    theatres.ts   Theatres, search and old-data import
    stats.ts      Solo and Group counting, shared by Home and Statistics
    backup.ts     Backup export, import and erase
    posters.ts    Poster images picked from the photo library
    format.ts     Date helpers
    splashGate.ts Lets Home animations wait for the splash to finish
  api/          The saved film catalog
  hooks/        useLibrary, useMovieSearch, useRiseOnOpen
  theme/        Colours, type scale, spacing, theme switching
assets/         Icons, splash and hero images, navigation icons
docs/           Earlier analysis and redesign notes
```

## Conventions

- Routes live in `src/app/`. Keep components, hooks and helpers outside it.
- Use `npx expo install` to add packages, so versions stay compatible with SDK 58.
- Do not create or edit `android/` or `ios/` by hand. Native settings go in `app.json` and config plugins.

See `AGENTS.md` for the rules used when working on this repository.
