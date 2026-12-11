---
attention: live
---

# Usage rings to-do
See [usage-rings.md](usage-rings.md) for purpose and decisions.

## Project organization
- Patches: `patches/z-account-usage-rings.patch`, `patches/z2-spend-usage-ring.patch`, `patches/z3-hide-exhausted-usage.patch`. All edit `apps/web/src/components/sidebar/SidebarUsageRings.tsx` in the official source.
- T3's pooling and window logic lives in `packages/shared/src/usageLimits.ts`. Claude's spend figure is read in `apps/server/src/provider/claudeUsageLimits.ts`.
- The installer rebuilds the source cache from the official tag on every run, so edit a patch here, never the cache.

## Validation
- `bash install.sh` reapplies every patch from a clean official checkout and builds `dist/`.
- Type check from the cache's `apps/web`: `../../node_modules/.bin/effect-tsgo tsc -p tsconfig.json --noEmit`. `vp check` currently fails to start oxlint on its `effecttsgo` plugin, and its formatter flags the patched file's long lines.

## Current state
Per-account rings, school marks and the spend ring are built and confirmed in T3. Auto-hide is built. The first QA round found Antigravity not hiding and personal Codex hiding when it should not; the threshold is fixed and the Codex cause is unconfirmed.

## To Do
- Find why the personal Codex ring hides. QA on 2026-12-11: it disappeared after auto-hide shipped. A direct `account/rateLimits/read` against `~/.codex`, the personal instance's default home, reported only a weekly window at 19% used (plan `prolite`), so the rule should not hide it. T3 holds readings in memory only, so its current figure needs checking in **Usage → Limits**. One candidate is a stale window kept from an earlier reading, before that plan reported its weekly limit in the primary slot.

## Ready for Human QA
- Auto-hide used-up rings: an account or provider whose session, weekly or spend limit is used up disappears from the sidebar, and returns once its reset time passes. Built for T3 Code 0.1.16-nightly.20261211.6068 and type-checked. Check in the live sidebar the next time an account runs out, and that **Usage → Limits** still lists it.
  - QA on 2026-12-11: Antigravity stayed visible with its Gemini weekly quota used up, and the personal Codex ring disappeared. `agy usage --json` showed the Gemini weekly bucket at 0.86% remaining, which the pool rounds to 1% left, so the exactly-0% rule missed it. Changed the rule to 99% used on unrounded member readings, rebuilt and type-checked. Codex is tracked under To Do.

## Done
- One ring per Claude and Codex account, with burnt-orange logos for school accounts. Committed before this spike opened, with trailer `Patch: account-usage-rings`. The user found Claude School missing: it is spend-capped and reported no session or weekly window.
- Chart spend-capped accounts in a ring. T3 already reads a monthly spend percentage for such Claude accounts; the sidebar dropped them because it drew only session and weekly windows. Committed before this spike opened, with trailer `Patch: spend-usage-ring`. User confirmed the Claude School ring appears.
