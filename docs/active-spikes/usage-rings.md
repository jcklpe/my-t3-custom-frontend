---
attention: live
---

# Usage rings
The [Usage Rings plugin](https://github.com/jcklpe/usage-rings-t3-plugin) extends Minimal Usage Display with per-account meters. This spike covers how those rings present accounts, limits and exhaustion.

## Goals
- See each Claude and Codex account's own remaining quota at a glance, so free school-provided access gets used when it is available.
- Tell school accounts apart from personal ones without hovering.
- Show accounts limited by a spend cap rather than by session and weekly windows.
- Keep the sidebar to accounts that can actually be used right now.

## Non-goals
- New quota sources. The rings show only what T3 already reports. OpenCode Free reports when a request hits its limit but no remaining balance or reset time, so it has no ring. Codex instances using T3's managed ChatGPT connection are in the same position: T3's server reports their limits as unsupported, and only a Codex CLI subscription login supplies figures.
- Replacing **Usage → Limits**, which remains the full per-account breakdown.

## Decisions
User decisions:
- Claude and Codex show one ring per account instead of one pooled ring per provider.
- School accounts get a burnt-orange provider logo. They are recognized by a display name containing "School" or "UT".
- A spend-capped account gets a ring charting its monthly spend.
- A ring auto-hides while its account or provider is used up, whether by session, weekly or spend limit. A used-up account disappears entirely, with no placeholder: not usable means out of sight.

Implementation choices:
- Each behavior is its own patch (`z-account-usage-rings`, `z2-spend-usage-ring`, `z3-hide-exhausted-usage`), applied in filename order after the inherited `minimal-usage-display.patch`, so one can be dropped when an upstream release breaks it.
- The spend ring is a single full circle, filling clockwise from 12 o'clock, so it reads differently from the two-half session/weekly meter. It appears only when an account reports no session or weekly window. On a personal Claude plan the monthly spend figure is optional extra usage, and spending it does not block the plan's own quota.
- A window counts as spent at 99% or more used, judged on each account's unrounded reading. The pooled percentage is rounded, so Antigravity's Gemini weekly quota at 0.86% left showed as "1% left" and stayed visible under an exactly-0% rule.
- A spent window hides its ring only while its reset time is still in the future or unknown. T3 keeps the last reading until it checks again, so a ring reappears once its reset time passes, even before fresh numbers arrive.
- T3 already suppresses a Claude or Codex session window when the account's weekly window is spent, so the session half alone is enough to catch a weekly block.
