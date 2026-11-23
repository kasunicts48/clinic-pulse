# `src/` layout

| Folder | Use for |
|--------|---------|
| `types/` | Domain interfaces and shared types only |
| `services/` | Real Nest API clients (`apps/api` + PostgreSQL) |
| `hooks/` | TanStack Query / state over services |
| `components/` | Presentational UI (feature subfolders as needed) |
| `pages/` | Route-level composition |

Rule of thumb: UI → hooks → services. Components must not fetch or embed fixtures.
