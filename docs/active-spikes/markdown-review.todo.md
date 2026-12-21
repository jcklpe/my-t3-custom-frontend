---
attention: live
---

# Markdown review integration to-do
See [integration scope](markdown-review.md).

## Done
- [x] Close live QA for rendered review and document citations in the combined frontend build. The installer uses the published Collaborative Markdown Review submodule pin.
- [x] Add `markdown-editing-t3-plugin` as a pinned submodule once its source and revision are available at a cloneable URL. Published the initial spike and pinned `19e44eb` at `vendor/markdown-editing-t3-plugin`.
- [x] Wire the module into the existing build and document how to update its pin. Verify a failed compatibility check leaves the previous build available. The installer applies the checked-out plugin commit before the web build and exits on patch failure before replacing the installed frontend. README documents the local checkout and shared pin.
