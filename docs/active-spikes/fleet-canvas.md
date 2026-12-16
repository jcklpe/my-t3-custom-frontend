---
attention: live
---

# Fleet canvas
[Fleet](https://github.com/Lxvi101/t3-grid) (t3-grid, MIT) adds a live canvas to T3 Code: agent threads across connected machines, their status and subagent links, grouped by project, with terminals, notes, previews and machine load alongside. This spike brings it into this fork, so Fleet and the fork's own patches run as one custom frontend.

## Goals
- Use Fleet without giving up the fork's patches. T3 can select only one custom frontend at a time, and stock Fleet replaces the whole UI.
- Take Fleet updates only after reviewing them.
- Keep Fleet's behavior on this machine safe by default.

## Non-goals
- Changing Fleet's features beyond the decisions below. Fixes that would help every Fleet user belong upstream.
- Fleet's own installer, launchd updater and `~/.t3/frontends/t3-fleet` folder. This fork's installer builds everything.

## Decisions
User decisions:
- Fleet comes in as a git submodule, pinned to a release. Updates come only from moving that pin.
- No updater: no launchd job, and no in-app **Update to…** button, which would run `curl | sh` from GitHub.
- Fleet's usage rings and Usage panel are removed. The sidebar rings from the usage-rings spike are the only usage display.
- The sidebar launcher is the Fleet icon alone, without the "Fleet" label. Its tooltip and accessible name stay "Fleet".
- The machine **Clean up** agent asks before running commands by default, instead of starting with full access. The setting can still be turned off per machine view.

Implementation choices:
- Fleet's own files stay untouched in `plugins/t3-grid`. The installer exports the pinned commit to a temporary folder, applies `integrations/fleet/patches/*.patch` in filename order, and runs `integrations/fleet/add-fleet.cjs` on the finished build. One patch per behavior, as with the frontend patches.
- `integrations/fleet/add-fleet.cjs` does what Fleet's `build.cjs` does after copying T3's bundled client: it runs Fleet's `bridge.cjs` against the build, writes Fleet's modules and stylesheet beside it, adds the import map and stylesheet to `index.html`, and parses every generated module. It passes an empty Fleet version, a second guard against update checks.
- Fleet 1.3.1 targets T3 Code Beta. In Nightly 0.1.16 the device and scratch-space bindings Fleet looks for in a `ServerUpdateAction` chunk live in `main`, so `10-nightly-bindings` reads them from `main` and calls the scratch opener by its own name, since Fleet's binding code is appended to `main`.
- Fleet still binds by matching T3's minified code. A T3 update that moves those internals fails the install with a clear message and leaves the previous build in place.

## Security review
Reviewed v1.3.1 on 2026-12-14 before adoption. A focused read of the network, command, permission and HTML-insertion paths, not a line-by-line audit of all ~8.5k lines.
- No analytics or telemetry. The only outbound request was the update check against GitHub's public releases API, removed by `20-no-updater`.
- Machine load sampling runs fixed, read-only commands (`ps`, `ioreg`, `sysctl`; `top` and `nvidia-smi` on Linux) in a private T3 terminal while a machine is on view. No thread or project text is inserted into a command. Preview suggestions run a one-off `lsof` for listening ports.
- **Clean up** starts an agent only on a click; upstream it defaults to full access, changed by `40-cleaner-asks-first`.
- Thread titles, paths and names pass through Fleet's `esc` before HTML insertion; the spot checks found no unescaped user text.
- The bridge also edits T3's chat code in the build: its visit tracker, so a Fleet card doesn't mark a thread read on sight, and the composer height measurement under zoom.
- Canvas layout, notes and settings live in the app's local storage on this Mac.
