# Daily Grind

A personal habit tracker. Every habit has a weight, every day gets a grade.

It works offline and needs no account. History stays in the browser unless you
turn on cloud sync.

## Run it

    npm install
    npm run dev        # http://localhost:5180
    npm test
    npm run build && npm run preview   # http://localhost:5181, works offline

Each web address keeps its own history, so 5180 and 5181 do not share data.
Move between them with Settings > Save a backup, then Import.

## How scoring works

- **Day**: points earned / points due, weighted 1 to 3. Part of an amount counts in part.
- **Week**: 70% daily average, 30% weekly goals.
- **Grades**: see `src/domain/score.js`.
- **Streak**: days at or above your pass line. Today never breaks a streak while it is unfinished; rest days are skipped.
- **History is frozen**: each day stores the habits and weights it had, so editing a habit never changes an old score.

## Code

- `src/domain`: all rules, as plain functions with no browser or React in them
- `src/lib`: saving, undo, sync, cloud client
- `src/ui`: screens
- `supabase/migrations`: cloud tables and their security rules
- `tests`: rules, importer, storage, sync, and the SQL run on a local Postgres

## Cloud sync and Buddy (optional)

1. Run `supabase/migrations/001_daily_grind.sql` in a Supabase project.
2. Create the accounts in the Supabase dashboard. The app has sign-in only, no sign-up.
3. Copy `.env.example` to `.env.local`, fill it in, and rebuild.

A buddy sees scores, streak and display name. Never habits, notes or mood.

`_private/` holds personal history and copies of the old app. Git ignores it.
