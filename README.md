# My T3 Frontend
This custom frontend combines Usage Rings, Collaborative Markdown Review, Fleet, and personal patches on the official source for your installed T3 Code release. It began as a fork of juliobsz’s [Minimal Usage Display](https://github.com/juliobsz/minimal-usage-display) and uses the [MIT license](LICENSE).

## Build and use on macOS
From this checkout, run:

```sh
bash ./install.sh
```

The installer copies the output path to the clipboard on macOS. In T3 Code, choose **View → Use Custom Frontend…**, paste the path, and select **Trust and Use**. Select the `dist/` folder in this checkout. Git ignores the generated files. The original Minimal Usage Display installation can be selected independently. The inherited PowerShell installer belongs to the upstream project.

## Personal changes
The pinned [Usage Rings plugin](https://github.com/jcklpe/usage-rings-t3-plugin) in `plugins/usage-rings` is a public fork of Minimal Usage Display and owns its base patch and customizations. Claude and Codex show one usage ring per account with reported session or weekly limits. Hover for the account name and remaining quota. An account limited only by a monthly spend cap shows one full ring for the share of that cap still available. A ring is hidden while its account or provider is used up and returns when the limit resets. Account names containing School or UT get a burnt-orange provider logo. Other providers retain their existing grouped meters.

The build also includes [Fleet](https://github.com/Lxvi101/t3-grid) (MIT), a live canvas of agent threads across connected machines, opened from the Fleet icon at the bottom of the sidebar. It comes from the `vendor/t3-grid` submodule at a pinned release, with this fork's patches in `fleet/patches/`: it works with T3 Code Nightly, never checks for or installs updates itself, leaves usage rings to the sidebar, and its machine cleaner asks before running commands unless that setting is turned off. Clone with `--recursive`, or the installer fetches the submodule on its first run. To take a newer Fleet, review its changes, move the submodule to that release, and rerun the installer.

The [Collaborative Markdown Review plugin](https://github.com/jcklpe/collaborative-markdown-review) extends the rendered Markdown file preview. Its inline edits, review sidebar and chat citations build from the checked-out commit in `vendor/markdown-editing-t3-plugin`.

T3 action menus use the in-app context menu with rows at least 24 CSS pixels high. macOS-owned menus keep their system appearance. The terminal reads optional ANSI colors from My T3 Theme.

## Update
After T3 Code updates, run the same installer. It reads the last started version and fetches the matching official release tag. Use `T3_VERSION` if you need to select an exact tag explicitly. `MY_T3_FRONTEND_HOME` overrides the source cache location. Keep edits in this repository because the installer refreshes its cached source on each run.

The installer applies `patches/*.patch` in filename order, applies the Usage Rings and Collaborative Markdown Review plugins before compiling the frontend, adds Fleet with `fleet/add-fleet.cjs`, and publishes after a successful build. Node.js is required for the Fleet step. If a patch needs repair on a new release, update it and rerun. **View → Restore Bundled Frontend** switches back to T3's current bundled UI. Import My T3 Theme separately for appearance changes.
