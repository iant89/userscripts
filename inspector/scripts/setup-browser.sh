#!/usr/bin/env bash
#
# scripts/setup-browser.sh — install (or verify) a headless Chromium for the
# Web Inspector's Playwright regression tests.
#
# Idempotent: every step is probed first, and only runs when something is
# missing or at the wrong version. Re-running on a healthy setup does nothing
# but print a status table.
#
# What it covers, in order:
#   1. Node.js / npm — must already be present (the script never installs a
#      runtime or a version manager behind your back).
#   2. npm packages — `npm ci` restores node_modules from package-lock.json
#      (the lockfile stays authoritative) when @sparticuz/chromium is missing
#      or drifted.
#   3. Headless Chromium — extracted from the bundled @sparticuz/chromium
#      package into $TMPDIR (where the tests' PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
#      points), and its reported version is checked against the package. Falls
#      back to Playwright's managed Chromium when that CDN is reachable.
#
# Usage:
#   scripts/setup-browser.sh            # install what is missing, verify the rest
#   scripts/setup-browser.sh --check    # verify only; exit 1 if anything would be installed
#
# Environment:
#   PLAYWRIGHT_CHROMIUM=/path   Pre-provisioned Chromium binary; honoured as-is.
#   TMPDIR                      Where the @sparticuz/chromium payload is extracted (default /tmp).
#
# Exit codes: 0 all good (or warnings only), 1 a required dependency is missing and could not be
# fixed (or --check found drift), 2 bad usage.

set -euo pipefail

# ------------------------------------------------------------------------------------------ setup

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

TMP="${TMPDIR:-/tmp}"   # where the @sparticuz payload is extracted

MODE="install"          # install | check

for arg in "$@"; do
  case "$arg" in
    --check) MODE="check" ;;
    -h|--help)
      sed -n '2,25p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "unknown option: $arg (try --help)" >&2
      exit 2
      ;;
  esac
done

if [[ -t 1 ]]; then
  C_OK=$'\033[32m'; C_WARN=$'\033[33m'; C_ERR=$'\033[31m'; C_DIM=$'\033[2m'; C_BOLD=$'\033[1m'; C_OFF=$'\033[0m'
else
  C_OK=""; C_WARN=""; C_ERR=""; C_DIM=""; C_BOLD=""; C_OFF=""
fi

FAILURES=0
WARNINGS=0
CHANGES=0
declare -a SUMMARY=()

ok()      { SUMMARY+=("${C_OK}  ok   ${C_OFF} $1"); }
fixed()   { SUMMARY+=("${C_OK} fixed ${C_OFF} $1"); CHANGES=$((CHANGES + 1)); }
warn()    { SUMMARY+=("${C_WARN} warn  ${C_OFF} $1"); WARNINGS=$((WARNINGS + 1)); }
fail()    { SUMMARY+=("${C_ERR} FAIL  ${C_OFF} $1"); FAILURES=$((FAILURES + 1)); }
step()    { printf '%s==>%s %s\n' "$C_BOLD" "$C_OFF" "$1"; }
detail()  { printf '    %s%s%s\n' "$C_DIM" "$1" "$C_OFF"; }
run()     { printf '    $ %s\n' "$*"; "$@"; }
have()    { command -v "$1" >/dev/null 2>&1; }

# In --check mode nothing may be installed.
can_install() { [[ $MODE == "install" ]]; }

# Compare dotted versions: returns 0 when $1 >= $2.
version_ge() {
  [[ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n1)" == "$2" ]]
}

# Read a JSON path from a file (node is guaranteed present by step 1).
json_get() {
  node -e 'const o=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const v=process.argv[2].split(".").reduce((a,k)=>a?.[k],o);if(v===undefined)process.exit(1);console.log(typeof v==="string"?v:JSON.stringify(v))' "$1" "$2"
}

# Prints the version of a launchable Chromium binary, or nothing.
chromium_version_of() {
  local bin="$1"
  LD_LIBRARY_PATH="$SPARTICUZ_LIBS:$TMP:${LD_LIBRARY_PATH:-}" \
    "$bin" --headless=new --no-sandbox --disable-gpu --version 2>/dev/null | awk '{print $2}' || true
}

SPARTICUZ_BIN="$TMP/chromium"
SPARTICUZ_LIBS="$TMP/al2023/lib"
ENV_FILE="$TMP/web-inspector-browser-env.sh"

# ------------------------------------------------------- 1. Node.js / npm (must be present)

step "Node.js / npm"
NODE_OK=0
if have node && have npm; then
  NODE_VER="$(node --version | sed 's/^v//')"
  NPM_VER="$(npm --version)"
  if version_ge "$NODE_VER" "20.0.0" && version_ge "$NPM_VER" "7.0.0"; then
    ok "node v$NODE_VER, npm v$NPM_VER"
    NODE_OK=1
  else
    fail "node v$NODE_VER / npm v$NPM_VER is too old — need Node >= 20 and npm >= 7 (https://nodejs.org/)"
  fi
else
  fail "node/npm not found on PATH — install Node >= 20 (npm ships with it) and re-run"
fi

# ------------------------------------------------------------------------------ 2. npm packages

step "npm packages (package-lock.json is authoritative)"
if [[ $NODE_OK -ne 1 ]]; then
  detail "skipped (no usable node)"
else
  # The browser comes from @sparticuz/chromium; drift is detected by comparing
  # the installed version against the one pinned in package-lock.json (exact),
  # falling back to the package.json range with its ^/~ stripped.
  WANT_VERSION="$(json_get package-lock.json packages.node_modules/@sparticuz/chromium.version 2>/dev/null || true)"
  if [[ -z "$WANT_VERSION" ]]; then
    WANT_VERSION="$(json_get package.json devDependencies.@sparticuz/chromium 2>/dev/null | sed 's/[^0-9.]//g' || true)"
  fi
  HAVE_VERSION="-"
  if [[ -f node_modules/@sparticuz/chromium/package.json ]]; then
    HAVE_VERSION="$(json_get node_modules/@sparticuz/chromium/package.json version 2>/dev/null || true)"
  fi
  if [[ -n "$WANT_VERSION" && "$HAVE_VERSION" == "$WANT_VERSION" ]]; then
    ok "@sparticuz/chromium $HAVE_VERSION present at the pinned version"
  elif can_install; then
    detail "installed @sparticuz/chromium is '${HAVE_VERSION:-missing}', lockfile wants $WANT_VERSION"
    if run npm ci --no-audit --no-fund --loglevel=error; then
      HAVE_VERSION="$(json_get node_modules/@sparticuz/chromium/package.json version 2>/dev/null || true)"
      if [[ "$HAVE_VERSION" == "$WANT_VERSION" ]]; then
        fixed "npm ci restored node_modules to the lockfile (@sparticuz/chromium $HAVE_VERSION)"
      else
        fail "npm ci ran but @sparticuz/chromium is still not $WANT_VERSION"
      fi
    else
      fail "npm ci failed — see output above"
    fi
  else
    fail "@sparticuz/chromium is '${HAVE_VERSION:-missing}', want $WANT_VERSION (run without --check to fix)"
  fi
fi

# ------------------------------------------------------- 3. headless Chromium (Playwright tests)

# The tests launch $PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH when it is set, so the
# provisioned binary is handed to them through that variable (plus the bundled
# NSS/NSPR library path, which Chromium needs on distros without libnss3).
step "headless Chromium (Playwright tests)"
if [[ $NODE_OK -ne 1 ]]; then
  detail "skipped (no usable node)"
  BROWSER_READY=0
else
  BROWSER_READY=0

  # 3a. Explicit override wins.
  if [[ -n "${PLAYWRIGHT_CHROMIUM:-}" ]]; then
    if [[ -x "$PLAYWRIGHT_CHROMIUM" ]] && v="$(chromium_version_of "$PLAYWRIGHT_CHROMIUM")" && [[ -n "$v" ]]; then
      ok "PLAYWRIGHT_CHROMIUM -> Chromium $v"
      BROWSER_BIN="$PLAYWRIGHT_CHROMIUM"
      BROWSER_READY=1
    else
      fail "PLAYWRIGHT_CHROMIUM=$PLAYWRIGHT_CHROMIUM is not a launchable Chromium"
    fi
  fi

  # 3b. Bundled @sparticuz/chromium payload: verify the extracted binary matches the package major.
  if [[ $BROWSER_READY -eq 0 && -n "${WANT_VERSION:-}" ]]; then
    WANT_MAJOR="${WANT_VERSION%%.*}"
    HAVE_VER="$( [[ -x "$SPARTICUZ_BIN" ]] && chromium_version_of "$SPARTICUZ_BIN" || true )"
    HAVE_MAJOR="${HAVE_VER%%.*}"
    if [[ -n "$HAVE_VER" && -n "$WANT_MAJOR" && "$HAVE_MAJOR" == "$WANT_MAJOR" && -d "$SPARTICUZ_LIBS" ]]; then
      ok "bundled Chromium $HAVE_VER at $SPARTICUZ_BIN (bundled NSS libs at $SPARTICUZ_LIBS)"
      BROWSER_BIN="$SPARTICUZ_BIN"
      BROWSER_READY=1
    elif can_install; then
      if [[ -n "$HAVE_VER" ]]; then
        detail "found Chromium $HAVE_VER at $SPARTICUZ_BIN but package is $WANT_MAJOR.x — re-extracting"
        rm -f "$SPARTICUZ_BIN"
      else
        detail "extracting @sparticuz/chromium $WANT_MAJOR.x to $TMP (one-time, ~150 MB)"
      fi
      if node -e '
          (async () => {
            const m = await import("@sparticuz/chromium");
            const bin = "node_modules/@sparticuz/chromium/bin/";
            await m.default.executablePath();
            await m.inflate(bin + "al2023.tar.br");
          })().catch((e) => { console.error(String(e)); process.exit(1); });
        ' && HAVE_VER="$(chromium_version_of "$SPARTICUZ_BIN")" && [[ -n "$HAVE_VER" ]]; then
        fixed "bundled Chromium $HAVE_VER extracted to $SPARTICUZ_BIN"
        BROWSER_BIN="$SPARTICUZ_BIN"
        BROWSER_READY=1
      else
        detail "bundled Chromium could not be launched here (missing system libs?)"
        detail "on Debian/Ubuntu: sudo apt-get install -y libnss3 libnspr4 libatk-bridge2.0-0 libgbm1 libxkbcommon0 libasound2"
      fi
    else
      detail "bundled Chromium not extracted (run without --check)"
    fi
  fi

  # 3c. Playwright-managed Chromium (needs its CDN to be reachable).
  if [[ $BROWSER_READY -eq 0 ]]; then
    PW_PATH="$(node -e 'import("playwright-core").then((m) => { try { process.stdout.write(m.chromium.executablePath() ?? ""); } catch {} }).catch(() => {})' 2>/dev/null || true)"
    if [[ -n "$PW_PATH" && -x "$PW_PATH" ]]; then
      ok "Playwright Chromium at $PW_PATH"
      BROWSER_BIN="$PW_PATH"
      BROWSER_READY=1
    elif can_install; then
      detail "trying Playwright's managed Chromium download"
      if run npx --no-install playwright-core install chromium >/dev/null 2>&1 && [[ -n "$(node -e 'import("playwright-core").then((m) => { try { process.stdout.write(m.chromium.executablePath() ?? ""); } catch {} }).catch(() => {})' 2>/dev/null)" ]]; then
        fixed "Playwright Chromium installed"
        BROWSER_BIN="$(node -e 'import("playwright-core").then((m) => { try { process.stdout.write(m.chromium.executablePath() ?? ""); } catch {} }).catch(() => {})' 2>/dev/null)"
        BROWSER_READY=1
      else
        detail "Playwright CDN unreachable or install failed"
      fi
    fi
  fi

  if [[ $BROWSER_READY -eq 0 ]]; then
    warn "no headless Chromium — the Playwright tests cannot run (re-run this script to try again)"
    BROWSER_BIN=""
  fi
fi

# One machine-readable record of how to launch the provisioned browser, so the
# tests can be run with the same environment:
#   source $TMPDIR/web-inspector-browser-env.sh && npm test
if [[ $MODE == "install" && -n "${BROWSER_BIN:-}" ]]; then
  {
    printf '# Generated by scripts/setup-browser.sh — the environment the Playwright tests need.\n'
    printf '# Source it before running npm test: source %s\n' "$ENV_FILE"
    printf "export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='%s'\n" "$BROWSER_BIN"
    if [[ "$BROWSER_BIN" == "$SPARTICUZ_BIN" && -d "$SPARTICUZ_LIBS" ]]; then
      printf "export LD_LIBRARY_PATH='%s:%s'\n" "$SPARTICUZ_LIBS" "$TMP"
    fi
  } > "$ENV_FILE"
  detail "wrote $ENV_FILE (source it, then run: npm test)"
fi

# ------------------------------------------------------------------------------------ report

echo
printf '%sWeb Inspector browser status%s (%s mode)\n' "$C_BOLD" "$C_OFF" "$MODE"
for line in "${SUMMARY[@]}"; do printf '%s\n' "$line"; done
echo

if [[ $FAILURES -gt 0 ]]; then
  printf '%s%d problem(s).%s\n' "$C_ERR" "$FAILURES" "$C_OFF"
  exit 1
fi
if [[ $MODE == "check" ]]; then
  printf '%sEverything required is installed at the expected versions.%s\n' "$C_OK" "$C_OFF"
else
  if [[ $CHANGES -gt 0 ]]; then
    printf '%sInstalled/updated %d item(s).%s ' "$C_OK" "$CHANGES" "$C_OFF"
  else
    printf '%sNothing to do — already up to date.%s ' "$C_OK" "$C_OFF"
  fi
  printf 'Next: %ssource %s && npm test%s\n' "$C_BOLD" "$ENV_FILE" "$C_OFF"
fi
[[ $WARNINGS -gt 0 ]] && printf '%s%d warning(s) above.%s\n' "$C_WARN" "$WARNINGS" "$C_OFF"
exit 0
