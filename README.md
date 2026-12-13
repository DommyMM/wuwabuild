# WuWaBuilds Frontend

Next.js App Router frontend for [wuwa.build](https://wuwa.build), a Wuthering Waves build creator and leaderboard.

Stack: Next.js 16, React 19, TypeScript 6, Tailwind CSS 4, Motion (`motion` on npm).

Routes live under `app/`. The `(game)` route group wraps every page that needs game-data providers. Ten languages ship: English, Japanese, Korean, Chinese (Simplified and Traditional), German, Spanish, French, Thai, Ukrainian.

## Where to look

- Code map and guardrails: [AGENTS.md](./AGENTS.md)
- Behavior and architecture by topic: [docs/README.md](./docs/README.md)
- Leaderboard API: [`../lb/AGENTS.md`](../lb/AGENTS.md)

## Commands

```bash
npm install
npm run dev
npm run build      # runs lint first
npm run start
npm run lint       # eslint plus tsc --noEmit
npm run knip       # unused files, exports and dependencies
```

There is no test script in this package.

## Production logs

```bash
vercel logs --project wuwabuild --environment production --since 1h --source serverless --json
vercel usage --json
```

- The repo is not `vercel link`ed, so pass `--project`
- Each `vercel logs` call returns the newest 50 rows of its window whatever `--limit` says, so page with `--until`. Most rows are static cache hits, which `--source serverless` drops
- `vercel metrics` needs Observability Plus, which is off

## Environment

Set these in a local `.env`, which is not committed. Both URLs point at the Cloudflare Worker gateway in production, which holds `X-Internal-Key` and forwards to Railway. Defaults target localhost so a dev machine needs neither.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_LB_URL` | in prod | Leaderboard reads and writes, default `http://localhost:8080` |
| `NEXT_PUBLIC_OCR_URL` | in prod | OCR import and issue reports, default `http://localhost:5000` |
| `NEXT_PUBLIC_POSTHOG_KEY` | no | PostHog analytics, see [docs/posthog.md](./docs/posthog.md) |

The frontend holds no internal key and no R2 credentials. Every API call goes through the gateway.
