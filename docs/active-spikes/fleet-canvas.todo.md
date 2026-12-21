---
attention: live
---

# Fleet canvas to-do
See [fleet-canvas.md](fleet-canvas.md) for purpose and decisions.

## Project organization
- Fleet source: `plugins/t3-grid`, a submodule pinned to v1.3.1 (`60f2d65`). Never edit it; changes go in `integrations/fleet/patches/`.
- Fleet patches: `10-nightly-bindings`, `20-no-updater`, `30-no-usage-rings`, `40-cleaner-asks-first`, `50-icon-only-launcher`, against the submodule's files.
- Adapter: `integrations/fleet/add-fleet.cjs`, called by `install.sh` step 6 after the frontend build.

## Validation
- `bash install.sh` rebuilds the frontend, applies the Fleet patches to a fresh export of the pinned commit and attaches Fleet. A binding that no longer matches T3 fails the install.
- Fleet's own tests on a patched copy: `node --test test/*.test.mjs` from the copy's folder. 48 pass with the first four patches; the launcher patch touches only markup and styles.
- To update Fleet: read the upstream diff between the pinned and new tag, with the security review's areas in mind, check out the new tag in `plugins/t3-grid`, repair patches that no longer apply, rerun the installer, and commit the new pin.

## Current state
Fleet v1.3.1 is built into `dist/` for T3 Code 0.1.16-nightly.20261211.6068 with all Fleet patches. Every Fleet binding matched, including the optional terminal, GPU sampling, thread commands, canvas terminals and new sessions.

## To Do

## Done
- Live QA for the Fleet sidebar, canvas, machine cards, and session controls closed by the maintainer.
- Security and privacy review of v1.3.1, recorded in [fleet-canvas.md](fleet-canvas.md#security-review). User decided on the four changes in response.
- Submodule, patches, adapter and installer step; built and published to `dist/`.
