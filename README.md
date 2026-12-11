# My T3 Frontend
A personal fork of [Minimal Usage Display](https://github.com/juliobsz/minimal-usage-display) that adds provider usage rings to T3 Code's sidebar. It builds the official frontend source for the installed release and applies the checked-in patches. The original project and this fork use the [MIT license](LICENSE).

## Build and use on macOS
From this checkout, run:

```sh
bash ./install.sh
```

The installer copies the output path to the clipboard on macOS. In T3 Code, choose **View → Use Custom Frontend…**, paste the path, and select **Trust and Use**. Select the `dist/` folder in this checkout. Git ignores the generated files. The original Minimal Usage Display installation can be selected independently. The inherited PowerShell installer belongs to the upstream project.

## Personal changes
Claude and Codex show one usage ring per account with reported session or weekly limits. Hover for the account name and remaining quota. An account limited only by a monthly spend cap shows one full ring for the share of that cap still available. A ring is hidden while its account or provider is used up and returns when the limit resets. Account names containing School or UT get a burnt-orange provider logo. Other providers retain their existing grouped meters.

T3 action menus use the in-app context menu with rows at least 24 CSS pixels high. macOS-owned menus keep their system appearance. The terminal reads optional ANSI colors from My T3 Theme.

## Update
After T3 Code updates, run the same installer. It reads the last started version and fetches the matching official release tag. Use `T3_VERSION` if you need to select an exact tag explicitly. `MY_T3_FRONTEND_HOME` overrides the source cache location. Keep edits in this repository because the installer refreshes its cached source on each run.

The installer applies `patches/*.patch` in filename order and publishes after a successful build. If a patch needs repair on a new release, update it and rerun. **View → Restore Bundled Frontend** switches back to T3's current bundled UI. Import My T3 Theme separately for appearance changes.
