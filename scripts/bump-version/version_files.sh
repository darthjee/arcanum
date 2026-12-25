# shellcheck shell=bash
# Writes the new version into the files that carry it, for
# scripts/bump-version.sh.
# Meant to be sourced, not run.
#
# Globals read:  NEW_VERSION, NEXT_RELEASE, VERSION_FILE, CLI_PACKAGE_FILE,
#                BOOTSTRAP_FILE, README_FILE, REPO_SLUG (also at source time)
# Globals set:   BOOTSTRAP_VERSION_PATTERN, README_CURRENT_PATTERN,
#                README_NEXT_PATTERN (at source time)
# Functions used from other files: none

# The lines that get replaced (EREs), shared with the checks in checks.sh.
BOOTSTRAP_VERSION_PATTERN='^DEFAULT_VERSION="[^"]*"'
README_CURRENT_PATTERN="\*\*Current Version:\*\* \[[0-9]+\.[0-9]+\.[0-9]+\]\(https://github.com/${REPO_SLUG}/releases/tag/[0-9]+\.[0-9]+\.[0-9]+\)"
README_NEXT_PATTERN="\*\*Next Release:\*\* \[[0-9]+\.[0-9]+\.[0-9]+\]\(https://github.com/${REPO_SLUG}/compare/[0-9]+\.[0-9]+\.[0-9]+\.\.\.main\)"

write_version_file() {
  echo "$NEW_VERSION" > "$VERSION_FILE"
}

write_cli_package_version() {
  local tmp="${CLI_PACKAGE_FILE}.tmp"
  jq --arg v "$NEW_VERSION" '.version = $v' "$CLI_PACKAGE_FILE" > "$tmp"
  mv "$tmp" "$CLI_PACKAGE_FILE"
}

write_bootstrap_default_version() {
  sed -i.bak -E "s/${BOOTSTRAP_VERSION_PATTERN}/DEFAULT_VERSION=\"${NEW_VERSION}\"/" "$BOOTSTRAP_FILE"
  rm -f "${BOOTSTRAP_FILE}.bak"
}

write_readme_versions() {
  local url="https://github.com/${REPO_SLUG}"
  sed -i.bak -E \
    "s#${README_CURRENT_PATTERN}#**Current Version:** [${NEW_VERSION}](${url}/releases/tag/${NEW_VERSION})#" \
    "$README_FILE"
  sed -i.bak -E \
    "s#${README_NEXT_PATTERN}#**Next Release:** [${NEXT_RELEASE}](${url}/compare/${NEW_VERSION}...main)#" \
    "$README_FILE"
  rm -f "${README_FILE}.bak"
}
