#!/usr/bin/env bash
set -euo pipefail

source_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
igor_home="$HOME/Library/Application Support/Igor"
token_file="$igor_home/token"
label="io.github.jcklpe.my-t3-frontend.igor"
agent="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"
port=43167

is_installed() {
  [ -f "$token_file" ] && [ -f "$agent" ]
}

configure() {
  local output="$1"
  if is_installed; then
    local token
    token="$(cat "$token_file")"
    [[ "$token" =~ ^[a-f0-9]{64}$ ]] || { echo "Invalid Igor token file." >&2; return 1; }
    (umask 077; printf '{"port":%s,"token":"%s"}\n' "$port" "$token" > "$output/igor-connection.json")
  fi
}

install_igor() (
  command -v cargo >/dev/null || { echo "Igor requires Rust and Cargo." >&2; return 1; }
  local chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  [ -x "$chrome" ] || { echo "Igor requires Google Chrome in /Applications." >&2; return 1; }
  local chrome_data="$HOME/Library/Application Support/Google/Chrome"
  local target="${IGOR_CARGO_TARGET_DIR:-$igor_home/target}"
  local plist value status attempt index=0
  local -a program_args=("$igor_home/igor" "$token_file" "$port" "$chrome" "$chrome_data")
  (umask 077; mkdir -p "$igor_home")
  mkdir -p "$(dirname "$agent")"

  CARGO_TARGET_DIR="$target" cargo build --release --locked --manifest-path "$source_dir/Cargo.toml"
  work="$(mktemp -d "$igor_home/install.XXXXXX")"
  trap 'rm -rf "$work"' EXIT
  if [ ! -f "$token_file" ]; then
    (umask 077; /usr/bin/openssl rand -hex 32 > "$work/token")
    mv "$work/token" "$token_file"
  fi
  install -m 700 "$target/release/igor" "$work/igor"

  plist="$work/agent.plist"
  /usr/bin/plutil -create xml1 "$plist"
  /usr/bin/plutil -insert Label -string "$label" "$plist"
  /usr/bin/plutil -insert ProgramArguments -array "$plist"
  for value in "${program_args[@]}"; do
    /usr/bin/plutil -insert "ProgramArguments.$index" -string "$value" "$plist"
    index=$((index + 1))
  done
  /usr/bin/plutil -insert RunAtLoad -bool YES "$plist"
  /usr/bin/plutil -insert KeepAlive -bool YES "$plist"
  /usr/bin/plutil -lint "$plist" >/dev/null

  if /bin/launchctl print "$domain/$label" >/dev/null 2>&1; then
    /bin/launchctl bootout "$domain/$label"
  fi
  mv "$work/igor" "$igor_home/igor"
  mv "$plist" "$agent"
  /bin/launchctl enable "$domain/$label"
  /bin/launchctl bootstrap "$domain" "$agent"
  for attempt in 1 2 3 4 5; do
    status="$(
      printf 'header = "Authorization: Bearer %s"\n' "$(cat "$token_file")" |
        /usr/bin/curl -s -o /dev/null -w '%{http_code}' --max-time 1 --config - \
          "http://127.0.0.1:$port/v1/chrome/profiles"
    )" || status=
    case "$status" in 200|503) return 0 ;; esac
    sleep 0.2
  done
  echo "Igor did not start on localhost port $port." >&2
  return 1
)

if [ "$(uname -s)" != "Darwin" ]; then
  case "${1:-}" in
    configure) exit 0 ;;
    is-installed) exit 1 ;;
  esac
  echo "Igor requires macOS." >&2
  exit 1
fi

case "${1:-}" in
  install) install_igor ;;
  is-installed) is_installed ;;
  configure) configure "$2" ;;
  uninstall)
    if /bin/launchctl print "$domain/$label" >/dev/null 2>&1; then
      /bin/launchctl bootout "$domain/$label"
    fi
    rm -f "$agent" "$igor_home/igor" "$token_file"
    ;;
  *) echo "Usage: bash integrations/igor/install.sh {install|is-installed|configure PATH|uninstall}" >&2; exit 2 ;;
esac
