#!/usr/bin/env bash
# Opens Brave with its own profile and the Mock Location extension.
#   ./mock-browser.sh [url...]    open the browser
#   ./mock-browser.sh --install   add it to the applications menu
set -euo pipefail
here="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
profile="${MOCK_BROWSER_PROFILE:-${XDG_DATA_HOME:-$HOME/.local/share}/mock-browser}"
ext_id=feelpailimeljapdimjcgbiecioiakni

if [[ "${1:-}" == --install ]]; then
  apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$apps"
  cat > "$apps/mock-browser.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Mock Location Browser
Exec="$here/mock-browser.sh" %U
Icon=$here/extension/icons/128.png
Categories=Network;WebBrowser;
StartupWMClass=mock-browser
DESKTOP
  echo "Added \"Mock Location Browser\" to your applications menu."
  exit
fi

browser="$(command -v brave-browser || command -v chromium || command -v chromium-browser)" \
  || { echo "Brave or Chromium is needed. (Google Chrome no longer loads extensions this way.)" >&2; exit 1; }

# First run only: pin the extension's button to the toolbar.
if [[ ! -e "$profile/Default/Preferences" ]]; then
  mkdir -p "$profile/Default"
  chmod 700 "$profile"
  echo "{\"extensions\":{\"pinned_extensions\":[\"$ext_id\"]}}" > "$profile/Default/Preferences"
fi

exec "$browser" --user-data-dir="$profile" --load-extension="$here/extension" \
  --class=mock-browser --no-first-run --no-default-browser-check ${MOCK_BROWSER_FLAGS:-} "$@"
