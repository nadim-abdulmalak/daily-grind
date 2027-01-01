# Daily Grind

A habit tracker that grades your day by what matters, not by how many boxes you ticked.

**[Try it with sample data](https://daily-grind-app.vercel.app/?demo)** · [Start your own](https://daily-grind-app.vercel.app) (no account, your data stays in your browser)

![The Today screen: a C grade at 54%, with habits grouped by time of day](docs/images/today.png)

## Why

Most trackers count ten glasses of water and one hour of studying as the same tick. Here every habit has a weight from 1 to 3, partial progress counts in part, and the day gets a grade from F to S. It also tells you the one habit that would lift the grade.

## What it does

- **Fair scoring.** A week is 70% daily average and 30% weekly goals. Rest days don't break a streak, and neither does a day that isn't over yet.
- **Honest history.** Each day keeps the habits and weights it had, so editing a habit never rewrites an old score.
- **Insights in plain words,** such as "Saturday is your weak spot".
- **Works offline** after the first visit, and installs on a phone.
- **Optional sync and a Buddy,** who sees your scores but never your habits, notes or mood.

<p>
  <img src="docs/images/progress.png" alt="Progress screen with level, streaks and insights" width="68%">
  <img src="docs/images/phone.png" alt="The Today screen on a phone" width="24%">
</p>

## How it's built

React and Vite, with Supabase only if you turn on sync.

- All the rules live in [`src/domain`](src/domain) as plain functions, with no React or browser code, so they can be tested directly.
- Damaged or full browser storage never silently loses data: the bad copy is set aside and the last daily backup loads. See [`src/lib/store.js`](src/lib/store.js).
- The database rules are tested too: [`tests/schema.test.js`](tests/schema.test.js) runs the real SQL on a local Postgres.

## Run it

```
npm install
npm run dev
npm test
```

Then open http://localhost:5180, or http://localhost:5180/?demo for the sample data.

<details>
<summary>Turn on cloud sync and Buddy</summary>

1. Run `supabase/migrations/001_daily_grind.sql` in a Supabase project.
2. Create the accounts in the Supabase dashboard. The app has sign-in only, no sign-up.
3. Copy `.env.example` to `.env.local`, fill it in, and rebuild.

</details>

---

Designed and directed by [Nadim Abdul Malak](https://github.com/nadim-abdulmalak), built with Claude Code. [MIT licence](LICENSE).
