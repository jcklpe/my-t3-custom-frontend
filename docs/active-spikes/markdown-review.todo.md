---
attention: live
---

# Markdown review integration to-do
See [integration scope](markdown-review.md).

## To do
- [ ] Build and smoke-test rendered review and document citations with Fleet, usage rings, and personal patches enabled against the installed T3 release.

## Ready for human QA
- The combined nightly build includes Markdown review, Fleet, and usage rings. Open the plugin's sample Markdown in the rendered preview and check the inline marks, resizable review sidebar, and citation dialog. The installer builds from the Collaborative Markdown Review plugin submodule. Published builds record a reachable plugin pin.

## Done
- [x] Add `markdown-editing-t3-plugin` as a pinned submodule once its source and revision are available at a cloneable URL. Published the initial spike and pinned `19e44eb` at `vendor/markdown-editing-t3-plugin`.
- [x] Wire the module into the existing build and document how to update its pin. Verify a failed compatibility check leaves the previous build available. The installer applies the checked-out plugin commit before the web build and exits on patch failure before replacing the installed frontend. README documents the local checkout and shared pin.
