---
attention: live
---

# Usage rings to-do
See [usage-rings.md](usage-rings.md) for purpose and decisions.

## Project organization
- Plugin: `plugins/usage-rings`, pinned to the [Usage Rings fork](https://github.com/jcklpe/usage-rings-t3-plugin). The custom patches in that submodule edit `apps/web/src/components/sidebar/SidebarUsageRings.tsx` in the official source.
- T3's pooling and window logic lives in `packages/shared/src/usageLimits.ts`. Claude's spend figure is read in `apps/server/src/provider/claudeUsageLimits.ts`.
- The installer rebuilds the source cache from the official tag on every run, so edit a patch here, never the cache.

## Validation
- `bash install.sh` reapplies every patch from a clean official checkout and builds `dist/`.
- Type check from the cache's `apps/web`: `../../node_modules/.bin/effect-tsgo tsc -p tsconfig.json --noEmit`. `vp check` currently fails to start oxlint on its `effecttsgo` plugin, and its formatter flags the patched file's long lines.

## Current state
Per-account rings, school marks and the spend ring are built and confirmed in T3. Auto-hide is built. The first QA round found Antigravity not hiding and personal Codex hiding when it should not; the threshold is fixed and the Codex cause is outside this fork.

## To Do

## Ready for Human QA
- Auto-hide used-up rings: an account or provider whose session, weekly or spend limit is used up disappears from the sidebar, and returns once its reset time passes. Built for T3 Code 0.1.16-nightly.20261211.6068 and type-checked. Check in the live sidebar the next time an account runs out, and that **Usage → Limits** still lists it.
  - QA on 2026-12-11: Antigravity stayed visible with its Gemini weekly quota used up, and the personal Codex ring disappeared. `agy usage --json` showed the Gemini weekly bucket at 0.86% remaining, which the pool rounds to 1% left, so the exactly-0% rule missed it. Changed the rule to 99% used on unrounded member readings, rebuilt and type-checked. Codex is recorded under Done.

## Done
- Give accounts with one reported allowance a full ring. The live T3 sidebar showed the weekly-only Codex meter using the whole track. Rendering checks also covered the session-only, session-and-weekly, and monthly spend layouts.
- One ring per Claude and Codex account, with burnt-orange logos for school accounts. Committed before this spike opened, with trailer `Patch: account-usage-rings`. The user found Claude School missing: it is spend-capped and reported no session or weekly window.
- Chart spend-capped accounts in a ring. T3 already reads a monthly spend percentage for such Claude accounts; the sidebar dropped them because it drew only session and weekly windows. Committed before this spike opened, with trailer `Patch: spend-usage-ring`. User confirmed the Claude School ring appears.
- Find why the personal Codex ring hides. QA on 2026-12-11: it disappeared after auto-hide shipped. A direct `account/rateLimits/read` against `~/.codex` reported only a weekly window at 19% used (plan `prolite`), so the rule should not hide it. T3 holds readings in memory only, so its current figure needed checking in **Usage → Limits**.
  - Resolved 2026-12-11, not an auto-hide fault. **Usage → Limits** showed "T3 Code cannot show limits for ChatGPT connections" for the personal instance, which uses T3's managed ChatGPT connection. T3's server hard-codes those limits as unsupported (`apps/server/src/provider/Drivers/CodexManagedProvider.ts`), so the account reports no windows and has no ring. The server ships inside the T3 app and the frontend cannot run the Codex CLI, so this fork cannot supply the figures. The remedy is a T3 setting: use the Codex CLI subscription login for that instance, as Codex School does. The direct read used the separate CLI login in `~/.codex`, not T3's connection.
