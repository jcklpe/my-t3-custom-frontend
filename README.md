# My T3 Frontend
A custom build of T3 Code with per-account usage meters, document review, and a canvas for active agent threads. It started with juliobsz’s [Minimal Usage Display](https://github.com/juliobsz/minimal-usage-display) and uses the [MIT license](LICENSE).

## Plugins
Each plugin lives in its own repository. This frontend pins each one as a Git submodule under `plugins/` and combines them with the official T3 Code release. You can take one plugin into your own frontend without taking my other plugins, theme, or patches.

### Collaborative Markdown Review
Select text or an image in the Markdown preview to leave a comment. Review suggested edits inline, accept or reject them, and attach the discussion to your next chat message. [Plugin and installation guide](https://github.com/jcklpe/collaborative-markdown-review-t3-plugin).

![A suggested wording change in a Markdown file beside its discussion and Accept and Reject controls](docs/screenshots/markdown-review.png)

### Usage Rings
See the session and weekly limits for each Claude and Codex account in the sidebar. Spend-capped accounts get a monthly meter. Hover a ring to see its account and remaining quota. [Usage Rings plugin](https://github.com/jcklpe/usage-rings-t3-plugin).

![Three usage rings for sample accounts, with the Codex School monthly spend tooltip open](docs/screenshots/usage-rings.png)

### Theme Reload
Reload an imported theme from its JSON file after editing it, without removing and re-importing it. Select the reload button beside **Edit theme** in **Settings → Appearance**, choose the file once, and later reloads use the same file. [Theme Reload plugin](https://github.com/jcklpe/theme-reload-t3-plugin).

### Flank
Edit writable JSON, JSONC, and Python files directly in T3. Flank uses T3’s autosave and attaches code selections to chat. [Flank plugin](https://github.com/jcklpe/flank-t3-plugin).

### Collaborative Code Review
Select code in Flank and post a comment. The Review sidebar keeps it with the file and attaches the quoted code to your chat draft. Quotes use dark syntax highlighting, and clicking a line reference jumps to the matching passage. [Collaborative Code Review plugin](https://github.com/jcklpe/collaborative-code-review-t3-plugin).

### Scopefold
Follow nested blocks and fold them inline in JSON, JSONC, and Python code in chat or in the file panel. With Flank, the same guides and controls stay visible while you edit. Scopefold also supports Enzo when its integration is enabled. [Scopefold plugin](https://github.com/jcklpe/scopefold-t3-plugin).

### Fleet
See what your agents are doing across connected machines and open their threads from a shared canvas. Fleet’s upstream source lives in `plugins/t3-grid`. The adapter and patches in `integrations/fleet/` add Fleet to the finished build and keep usage meters in the T3 sidebar. [Fleet upstream](https://github.com/Lxvi101/t3-grid).

![The upstream Fleet canvas showing active threads grouped by machine](https://raw.githubusercontent.com/Lxvi101/t3-grid/60f2d653970a412ad6c144c67fe59bcb3d97f068/docs/canvas.png)

## Build and use on macOS
Clone this repository and run the installer from its root. It fetches the pinned plugins and the official T3 source for your installed version.

```sh
git clone --recurse-submodules https://github.com/jcklpe/my-t3-custom-frontend.git
cd my-t3-custom-frontend
bash ./install.sh
```

In T3 Code, choose **View → Use Custom Frontend…**, paste the `dist/` path copied by the installer, and select **Trust and Use**. Run the same installer after T3 updates. Set `T3_VERSION` to build against a specific release tag. **View → Restore Bundled Frontend** switches back to the bundled UI.

The build enlarges in-app context-menu rows and uses the optional 16-color terminal palette from [My T3 Theme](https://github.com/jcklpe/my-t3-theme).

## Enzo syntax highlighting
When `~/work/enzo-lang/enzo-vscode` exists, the installer uses its TextMate grammar to highlight `.enzo` files and fenced `enzo` blocks in chat with the active T3 code theme. Set `ENZO_VSCODE_DIR` to point to a checkout in another location. Rebuild the frontend after updating the grammar. [Enzo language](https://github.com/jcklpe/enzo-lang)

## Igor on macOS
Igor is an optional Mac companion that lets you choose which Chrome profile opens a chat link. Right-click an HTTP or HTTPS link in a sent T3 message and choose **Open in Chrome · Profile name**. Igor reads your existing Chrome profiles from this Mac. The choice applies to that click, and T3 still uses its usual port forwarding for localhost links.

With Google Chrome in `/Applications` and Rust installed, run:

```sh
bash ./install.sh --with-igor
```

Use the resulting `dist/` as your T3 custom frontend. The installer builds [Igor](integrations/igor), starts it as a per-user macOS LaunchAgent, and pairs it with the frontend using a token generated on your Mac. Regular frontend rebuilds reuse that pairing. Keep the generated `dist/igor-connection.json` private.

If the profile choices are missing, check that T3 is using the Igor-enabled frontend and that Chrome has at least one profile. Rerun the opt-in installer to restart Igor and refresh the frontend build.

To turn Igor off, run `bash integrations/igor/install.sh uninstall`. The profile choices disappear when the service stops.
