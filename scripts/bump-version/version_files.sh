# Writes the new version into the files that carry it, for
# scripts/bump-version.sh.
# Meant to be sourced, not run.
#
# Globals read:  NEW_VERSION, NEXT_RELEASE, VERSION_FILE, CLI_PACKAGE_FILE,
#                BOOTSTRAP_FILE, README_FILE, REPO_SLUG
# Globals set:   none
# Functions used from other files: none

write_version_file() {
  echo "$NEW_VERSION" > "$VERSION_FILE"
}

write_cli_package_version() {
  local tmp="${CLI_PACKAGE_FILE}.tmp"
  jq --arg v "$NEW_VERSION" '.version = $v' "$CLI_PACKAGE_FILE" > "$tmp"
  mv "$tmp" "$CLI_PACKAGE_FILE"
}

write_bootstrap_default_version() {
  sed -i.bak -E "s/^DEFAULT_VERSION=\"[^\"]*\"/DEFAULT_VERSION=\"${NEW_VERSION}\"/" "$BOOTSTRAP_FILE"
  rm -f "${BOOTSTRAP_FILE}.bak"
}

write_readme_versions() {
  sed -i.bak -E \
    "s#\*\*Current Version:\*\* \[[0-9]+\.[0-9]+\.[0-9]+\]\(https://github.com/${REPO_SLUG}/releases/tag/[0-9]+\.[0-9]+\.[0-9]+\)#**Current Version:** [${NEW_VERSION}](https://github.com/${REPO_SLUG}/releases/tag/${NEW_VERSION})#" \
    "$README_FILE"
  sed -i.bak -E \
    "s#\*\*Next Release:\*\* \[[0-9]+\.[0-9]+\.[0-9]+\]\(https://github.com/${REPO_SLUG}/compare/[0-9]+\.[0-9]+\.[0-9]+\.\.\.main\)#**Next Release:** [${NEXT_RELEASE}](https://github.com/${REPO_SLUG}/compare/${NEW_VERSION}...main)#" \
    "$README_FILE"
  rm -f "${README_FILE}.bak"
}
