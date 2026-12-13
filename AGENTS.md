# WuWaBuilds Frontend

Next.js App Router application for the build editor, profiles and leaderboards at
[wuwa.build](https://wuwa.build).

`docs/README.md` routes to the behavior and architecture docs. Read the relevant one before changing that
surface, and treat code as the final source of truth.

| Area | Location |
| --- | --- |
| Routes and layouts | `app/` |
| Build editor and cards | `components/edit/`, `components/card/`, `contexts/` |
| Leaderboards | `components/leaderboards/`, `lib/lb.ts`, `lib/lbServer.ts` |
| Shared calculations and data | `lib/calculations/`, `contexts/GameDataContext.tsx` |
| OCR import flow | `components/import/`, `hooks/useOcrImport.ts`, `app/api/` |
| Data sync tooling | `scripts/` |
| Durable behavior notes | `docs/` |

## Guardrails

- Update the corresponding file in `docs/` when behavior or an invariant changes
- `lib/lbServer.ts` is server-only, never import it from a client component
- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code, since the
  installed version is newer than model training data. `llms.txt` in that folder indexes the guides by
  topic.
- `lib/changelog.ts` is the public changelog. Add player-visible features, fixes, OCR and import accuracy
  changes, new game data, and noticeable performance improvements. Skip refactors, dependency updates,
  internal tooling, SEO and analytics, and anything not yet live.
- Group related work into one changelog line rather than mirroring commits. User-facing changes from `lb/`
  and `backend/` belong here too.

## Verification

Routine checks are `npm run lint`. Run `npm run build` for anything production-facing.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
