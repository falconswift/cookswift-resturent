# Vercel + Neon (after GitHub push)

Repo: https://github.com/falconswift/cookswift-resturent

## 1. Import on Vercel

1. https://vercel.com/new → Import `falconswift/cookswift-resturent` (Vercel project name: **bla-restaurant**)
2. Framework: **Next.js** (uses `vercel.json`)
3. Root directory: `.` (repo root)

## 2. Environment variables (Production + Preview)

Copy from local `.env.local` (never commit this file):

| Variable | Notes |
|----------|--------|
| `DATABASE_URL` | Neon pooler URL (`sslmode=require`) |
| `DIRECT_DATABASE_URL` | Neon direct host |
| `SUPABASE_DB_URL` | Same as `DATABASE_URL` for scripts |
| `NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID` | Restaurant shop UUID |
| `NEXT_PUBLIC_PLATFORM_SHOP_ID` | Same shop id for single-tenant |
| `NEXT_PUBLIC_BRAND` | `cafecookswift` or `flame9` |
| `NEXT_PUBLIC_RESTAURANT_ONLY` | `true` |
| `NEXT_PUBLIC_PERMANENT_LICENSE` | `true` |
| `NEXT_PUBLIC_SHOW_DEMO_LOGINS` | `true` (optional dev convenience) |
| `NEXT_PUBLIC_USE_LOCAL_SQLITE` | `false` |
| `NEXT_PUBLIC_USE_MOCK` | `false` |
| `NEXT_PUBLIC_APP_URL` | `https://your-project.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | placeholder OK if using Neon-only bridge |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | placeholder OK |
| `SUPABASE_SERVICE_ROLE_KEY` | placeholder OK |

`vercel.json` already sets: `NEXT_PUBLIC_USE_LOCAL_SQLITE=false`, `NEXT_PUBLIC_BRAND=cafecookswift`.

## 3. CLI deploy (optional)

```bash
npx vercel login
npx vercel link   # project: cookswift-cafe
npx vercel env pull
# Add secrets in Vercel dashboard, then:
npx vercel deploy --prod
```

## 4. Database

Neon project must have schema (`npm run docker:migrate` against `DATABASE_URL`) and demo users if needed.