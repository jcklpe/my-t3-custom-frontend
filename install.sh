#!/usr/bin/env bash
# Build My T3 Frontend for the version of T3 Code installed on this machine.

set -euo pipefail

WITH_IGOR=no
case "${1:-}" in
  --with-igor) WITH_IGOR=yes; shift ;;
esac
[ "$#" -eq 0 ] || { echo "Usage: bash ./install.sh [--with-igor]" >&2; exit 2; }

UPSTREAM="https://github.com/pingdotgg/t3code.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

HOME_DIR="${MY_T3_FRONTEND_HOME:-$HOME/.my-t3-frontend}"
T3_HOME="${T3CODE_HOME:-$HOME/.t3}"
SRC="$HOME_DIR/src"
FRONTEND="$SCRIPT_DIR/dist"
IGOR="$SCRIPT_DIR/integrations/igor"

if [ -t 1 ]; then C='\033[36m'; G='\033[32m'; R='\033[31m'; B='\033[1m'; N='\033[0m'; else C= G= R= B= N=; fi
step() { printf "\n${C}> %s${N}\n" "$1"; }
fail() { printf "\n${R}x %s${N}\n" "$1" >&2; exit 1; }

printf "${B}My T3 Frontend${N}\n"

# 1. Which T3 Code version is installed?
step "Finding your T3 Code version"
VERSION="${T3_VERSION:-}"
if [ -z "$VERSION" ] && [ -f "$T3_HOME/userdata/desktop-last-started-version" ]; then
  VERSION="$(tr -d '[:space:]' < "$T3_HOME/userdata/desktop-last-started-version")"
fi
if [ -z "$VERSION" ] && command -v t3 >/dev/null 2>&1; then
  VERSION="$(t3 --version | sed -E 's/^t3[[:space:]]+v?//' | tr -d '[:space:]')"
fi
[ -n "$VERSION" ] || fail "Couldn't find T3 Code. Open the desktop app once, or set T3_VERSION (see About T3 Code)."
VERSION="${VERSION#v}"
TAG="v$VERSION"
echo "  T3 Code $VERSION"

# 2. Tools: git and Vite+ (vp), which T3 Code builds with.
step "Checking tools"
command -v git >/dev/null 2>&1 || fail "Git is required. Install it and run this again."
if ! command -v vp >/dev/null 2>&1; then
  echo "  Installing Vite+ (https://viteplus.dev)"
  curl -fsSL https://vite.plus | bash
  for dir in "${VP_HOME:-$HOME/.vite-plus}/bin" "$HOME/.local/bin" \
    "${XDG_DATA_HOME:-$HOME/.local/share}/vite-plus/bin" "$HOME/Library/Application Support/vite-plus/bin"; do
    [ -d "$dir" ] && PATH="$dir:$PATH"
  done
  export PATH
  command -v vp >/dev/null 2>&1 ||
    fail "Vite+ installed, but this shell can't see it yet. Open a new terminal and run the installer again."
fi
echo "  git and vp found"

# 3. Official source at that exact version.
step "Getting T3 Code $TAG from github.com/pingdotgg/t3code"
mkdir -p "$HOME_DIR"
no_tag="No release tag $TAG upstream. A local or preview build of T3 Code can't be matched."
if [ ! -d "$SRC/.git" ]; then
  git -c core.autocrlf=false clone --quiet --depth 1 --branch "$TAG" "$UPSTREAM" "$SRC" || fail "$no_tag"
else
  git -C "$SRC" -c core.autocrlf=false fetch --quiet --depth 1 origin "refs/tags/$TAG:refs/tags/$TAG" || fail "$no_tag"
  git -C "$SRC" -c core.autocrlf=false checkout --quiet --force "$TAG"
  # Keeps node_modules (ignored) so updates install faster.
  git -C "$SRC" clean --quiet -fd
fi
git -C "$SRC" config core.autocrlf false

# 4. Apply the checked-in patches in filename order.
step "Applying frontend patches"
for patch in "$SCRIPT_DIR"/patches/*.patch; do
  [ -f "$patch" ] || fail "No frontend patches found."
  git -C "$SRC" apply --whitespace=nowarn "$patch" ||
    fail "$(basename "$patch") does not apply to T3 Code $VERSION. Update the patch and rerun."
done

if [ "$WITH_IGOR" = yes ] || bash "$IGOR/install.sh" is-installed; then
  step "Adding Igor's Chrome profile menu"
  git -C "$SRC" apply "$IGOR/patches/chrome-profile-menu.patch" ||
    fail "The Igor menu patch does not apply to T3 Code $VERSION."
  cp "$IGOR/igorClient.ts" "$SRC/apps/web/src/components/chat/igorClient.ts"
fi

# Build from the checked-out plugin commit so the usage patch stack stays reproducible.
USAGE_PATH="plugins/usage-rings"
USAGE_SRC="$SCRIPT_DIR/$USAGE_PATH"
step "Adding usage rings"
if [ ! -e "$USAGE_SRC/.git" ]; then
  git -C "$SCRIPT_DIR" submodule update --init "$USAGE_PATH" ||
    fail "Couldn't fetch the Usage Rings plugin."
fi
(
  usage_export="$(mktemp -d)" || exit 1
  trap 'rm -rf "$usage_export"' EXIT
  git -C "$USAGE_SRC" archive HEAD | tar -x -C "$usage_export" &&
    bash "$usage_export/apply.sh" "$SRC"
) || fail "Usage rings do not apply to T3 Code $VERSION. The installed frontend is still available."

# 5. Apply Markdown review before building the web client.
MARKDOWN_PATH="plugins/collaborative-markdown-review-t3-plugin"
MARKDOWN_SRC="$SCRIPT_DIR/$MARKDOWN_PATH"
if [ ! -e "$MARKDOWN_SRC/.git" ]; then
  git -C "$SCRIPT_DIR" submodule update --init "$MARKDOWN_PATH" ||
    fail "Couldn't fetch the Markdown review submodule."
fi
# Build the checked-out commit, including local preview commits, without using uncommitted edits.
if git -C "$MARKDOWN_SRC" cat-file -e HEAD:apply.sh 2>/dev/null; then
  step "Adding Markdown review"
  (
    markdown_export="$(mktemp -d)" || exit 1
    trap 'rm -rf "$markdown_export"' EXIT
    git -C "$MARKDOWN_SRC" archive HEAD | tar -x -C "$markdown_export" &&
      bash "$markdown_export/apply.sh" "$SRC"
  ) || fail "Markdown review does not apply to T3 Code $VERSION. The installed frontend is still available."
else
  echo "  Skipping Markdown review: this submodule commit contains planning docs only."
fi

THEME_RELOAD_PATH="plugins/theme-reload"
THEME_RELOAD_SRC="$SCRIPT_DIR/$THEME_RELOAD_PATH"
step "Adding theme reload"
if [ ! -e "$THEME_RELOAD_SRC/.git" ]; then
  git -C "$SCRIPT_DIR" submodule update --init "$THEME_RELOAD_PATH" ||
    fail "Couldn't fetch the Theme Reload plugin."
fi
(
  theme_reload_export="$(mktemp -d)" || exit 1
  trap 'rm -rf "$theme_reload_export"' EXIT
  git -C "$THEME_RELOAD_SRC" archive HEAD | tar -x -C "$theme_reload_export" &&
    bash "$theme_reload_export/apply.sh" "$SRC"
) || fail "Theme reload does not apply to T3 Code $VERSION. The installed frontend is still available."

FLANK_PATH="plugins/flank-t3-plugin"
FLANK_SRC="$SCRIPT_DIR/$FLANK_PATH"
step "Adding Flank"
if [ ! -e "$FLANK_SRC/.git" ]; then
  git -C "$SCRIPT_DIR" submodule update --init "$FLANK_PATH" ||
    fail "Couldn't fetch the Flank plugin."
fi
(
  flank_export="$(mktemp -d)" || exit 1
  trap 'rm -rf "$flank_export"' EXIT
  git -C "$FLANK_SRC" archive HEAD | tar -x -C "$flank_export" &&
    bash "$flank_export/apply.sh" "$SRC"
) || fail "The Flank patch does not apply to T3 Code $VERSION. The installed frontend is still available."

CODE_REVIEW_PATH="plugins/collaborative-code-review-t3-plugin"
CODE_REVIEW_SRC="$SCRIPT_DIR/$CODE_REVIEW_PATH"
step "Adding Collaborative Code Review"
if [ ! -e "$CODE_REVIEW_SRC/.git" ]; then
  git -C "$SCRIPT_DIR" submodule update --init "$CODE_REVIEW_PATH" ||
    fail "Couldn't fetch the Collaborative Code Review plugin."
fi
(
  code_review_export="$(mktemp -d)" || exit 1
  trap 'rm -rf "$code_review_export"' EXIT
  git -C "$CODE_REVIEW_SRC" archive HEAD | tar -x -C "$code_review_export" &&
    bash "$code_review_export/apply.sh" "$SRC"
) || fail "Collaborative Code Review could not extend Flank. The installed frontend is still available."

SCOPEFOLD_PATH="plugins/scopefold-t3-plugin"
SCOPEFOLD_SRC="$SCRIPT_DIR/$SCOPEFOLD_PATH"
step "Adding Scopefold"
if [ ! -e "$SCOPEFOLD_SRC/.git" ]; then
  git -C "$SCRIPT_DIR" submodule update --init "$SCOPEFOLD_PATH" ||
    fail "Couldn't fetch the Scopefold plugin."
fi
(
  scopefold_export="$(mktemp -d)" || exit 1
  trap 'rm -rf "$scopefold_export"' EXIT
  git -C "$SCOPEFOLD_SRC" archive HEAD | tar -x -C "$scopefold_export" &&
    bash "$scopefold_export/apply.sh" "$SRC"
) || fail "The Scopefold patch does not apply to T3 Code $VERSION. The installed frontend is still available."

ENZO_SOURCE="${ENZO_VSCODE_DIR:-$HOME/work/enzo-lang/enzo-vscode}"
if [ -d "$ENZO_SOURCE" ] || [ -n "${ENZO_VSCODE_DIR:-}" ]; then
  step "Adding Enzo syntax highlighting"
  ENZO="$SCRIPT_DIR/integrations/enzo"
  ENZO_FILES="$SRC/apps/web/src/components/files"
  [ -f "$ENZO_SOURCE/syntaxes/enzo.tmLanguage.json" ] ||
    fail "Enzo grammar not found. Set ENZO_VSCODE_DIR to the enzo-vscode folder."
  git -C "$SRC" apply --whitespace=nowarn "$ENZO/code-preview.patch" ||
    fail "The Enzo preview patch does not apply to T3 Code $VERSION."
  git -C "$SRC" apply --whitespace=nowarn "$ENZO/chat-code.patch" ||
    fail "The Enzo chat patch does not apply to T3 Code $VERSION."
  cp "$ENZO/EnzoPreviewWorker.tsx" "$ENZO/enzoTextMateTheme.ts" "$ENZO/enzoChatHighlighting.ts" \
     "$ENZO/enzoBracketLanguage.ts" "$ENZO_FILES/"
  cp "$ENZO_SOURCE/syntaxes/enzo.tmLanguage.json" "$ENZO_FILES/"
  printf '%s\n' 'import "../files/enzoBracketLanguage";' >> "$SRC/apps/web/src/components/code-mirror/installedExtensions.ts"
fi

# 6. Build.
step "Installing dependencies (first run takes a few minutes)"
(cd "$SRC" && vp install)
step "Building the frontend"
(cd "$SRC/apps/web" && vp build)
[ -f "$SRC/apps/web/dist/index.html" ] || fail "The build finished without apps/web/dist/index.html."
NEXT="$(mktemp -d "$SCRIPT_DIR/.dist-next.XXXXXX")"
FLEET="$(mktemp -d)"
trap 'rm -rf "$NEXT" "$FLEET"' EXIT
mkdir "$NEXT/build"
cp -R "$SRC/apps/web/dist/." "$NEXT/build/"

# 7. Fleet canvas from the pinned plugins/t3-grid submodule, with this fork's Fleet patches.
step "Adding Fleet"
FLEET_SRC="$SCRIPT_DIR/plugins/t3-grid"
if [ ! -f "$FLEET_SRC/bridge.cjs" ]; then
  git -C "$SCRIPT_DIR" submodule update --init plugins/t3-grid || fail "Couldn't fetch Fleet into plugins/t3-grid."
fi
command -v node >/dev/null 2>&1 || fail "Node.js is required to add Fleet."
# The pinned commit only: local edits in the submodule are never built.
git -C "$FLEET_SRC" archive HEAD | tar -x -C "$FLEET"
for patch in "$SCRIPT_DIR"/integrations/fleet/patches/*.patch; do
  [ -f "$patch" ] || continue
  (cd "$FLEET" && git apply --whitespace=nowarn "$patch") ||
    fail "$(basename "$patch") does not apply to the pinned Fleet. Update the patch and rerun."
done
node "$SCRIPT_DIR/integrations/fleet/add-fleet.cjs" "$NEXT/build" "$FLEET" ||
  fail "Fleet could not attach to T3 Code $VERSION. Its bindings may need updating."

if [ "$WITH_IGOR" = yes ]; then
  step "Installing Igor for this macOS user"
  bash "$IGOR/install.sh" install || fail "Could not install Igor. The previous frontend is still available."
fi
bash "$IGOR/install.sh" configure "$NEXT/build" || fail "Could not configure the frontend for Igor."

# 8. Publish to the fixed folder T3 Code watches; it reloads when index.html lands.
step "Installing to $FRONTEND"
PREVIOUS="$NEXT/previous-frontend"
if [ -d "$FRONTEND" ]; then
  mv "$FRONTEND" "$PREVIOUS"
fi
if ! mv "$NEXT/build" "$FRONTEND"; then
  if [ -d "$PREVIOUS" ]; then
    mv "$PREVIOUS" "$FRONTEND"
  fi
  fail "Could not replace the frontend."
fi
printf "%s" "$VERSION" > "$HOME_DIR/version"

copied=""
if command -v pbcopy >/dev/null 2>&1; then printf "%s" "$FRONTEND" | pbcopy && copied=" (copied to your clipboard)"
elif command -v wl-copy >/dev/null 2>&1; then printf "%s" "$FRONTEND" | wl-copy && copied=" (copied to your clipboard)"
elif command -v xclip >/dev/null 2>&1; then printf "%s" "$FRONTEND" | xclip -selection clipboard && copied=" (copied to your clipboard)"
fi

printf "\n${G}Done. Built for T3 Code %s.${N}\n\n" "$VERSION"
echo "First time? In T3 Code open View > Use Custom Frontend..., paste this folder$copied"
echo "and choose Trust and Use:"
printf "\n  ${B}%s${N}\n\n" "$FRONTEND"
echo "Already using it? T3 Code reloads by itself."
echo "After T3 Code updates, run this command again."
