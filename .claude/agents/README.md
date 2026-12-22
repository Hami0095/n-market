# Agents

Subagent definitions for the work that recurs in this repository. Each one
states what to read before it starts and what it must refuse to do.

| Agent              | Use it when                                                             |
| ------------------ | ----------------------------------------------------------------------- |
| `api-module`       | Adding or changing a NestJS module in `apps/api`                        |
| `frontend-surface` | Building or changing a screen in any of the three Next.js applications  |
| `schema-change`    | Changing `schema.prisma` or writing a migration                         |
| `access-review`    | Reviewing anything that touches authorisation or delegated admin access |
| `commerce-review`  | Reviewing anything that touches money, stock, orders or payment         |

They exist so the rules in [`../../docs/memory-map.md`](../../docs/memory-map.md)
are applied the same way each time, rather than rediscovered per task.
