# Agents

Subagent definitions for the work that recurs in this repository. Each one
states what to read before it starts and what it must refuse to do.

| Agent                   | Use it when                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `api-module`            | Adding or changing a NestJS module in `apps/api`                                              |
| `instagram-integration` | Anything touching the Instagram connection, profile import, content sync or the Meta provider |
| `frontend-surface`      | Building or changing a screen in any of the three Next.js applications                        |
| `schema-change`         | Changing `schema.prisma` or writing a migration                                               |
| `access-review`         | Reviewing anything that touches authorisation or delegated admin access                       |
| `commerce-review`       | Reviewing anything that touches money, stock, orders or payment                               |

They exist so the rules in [`../../docs/memory-map.md`](../../docs/memory-map.md)
are applied the same way each time, rather than rediscovered per task.

## Current state of the Instagram work

Recorded here because it is the part most likely to be picked up by somebody
who did not write it.

The integration speaks **Instagram API with Unified Login**. It began on
Instagram Login and had to move: Meta states that newly created apps cannot set
up that API at all. Facebook Login was the alternative and was rejected because
it requires the seller's Instagram account to be linked to a Facebook Page.

Built and covered by tests against a fake provider: the OAuth flow, the content
library and sync, and the profile import with its per-field opt-in.

**Not yet exercised against a real Meta app.** No `META_APP_ID`,
`META_APP_SECRET` or `META_LOGIN_CONFIG_ID` has been configured on any
developer machine, so every field fact in the code comes from Meta's
documentation and not from a live call. Before the first real connection
somebody still has to: have a business portfolio own the app, create a login
configuration carrying the "Instagram Login Compatible" label, register an
**HTTPS** redirect URL — `http://localhost` will not do — and accept an
Instagram Tester invitation. `docs/architecture/integration-architecture.md`
lists all of it.

Treat `instagram-integration.md` as the brief for that work.
