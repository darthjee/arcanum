# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# The squash merge of the release pull request for scripts/release.sh. Nothing
# is reverted and no branch is deleted. Everything read from GitHub is
# untrusted data and is never evaluated. Meant to be sourced, not run.
#
# Globals read:  REPO_SLUG (release.sh), SHA_REGEX (args.sh), VERSION
#                (preflight.sh), RELEASE_BRANCH, HEAD_SHA, BASE_SHA (branch.sh,
#                resume.sh or resume_merged.sh), PR_URL (pr.sh, resume.sh or
#                resume_merged.sh), PR_HEAD, PR_STATE, PR_MERGEABLE, PR_CHECKS,
#                POLL_INTERVAL, POLL_TIMEOUT (pr.sh)
# Globals set:   MANUAL_HINT, MERGE_SHA
# Functions used from other files:
#   fail (args.sh), confirm (confirm.sh), classify_checks (checks.sh),
#   query_pr (pr.sh)

# One line: state, head and merge commit, "-" for a missing one.
MERGE_VIEW_FILTER='
  def field: if . == null or . == "" then "-" else tostring | gsub("[\t\r\n]"; " ") end;
  if (.headRefOid | type) != "string" or (.state | type) != "string" then error("not a pull request") else . end
  | [.state, .headRefOid, .mergeCommit.oid?] | map(field) | join("\t")'

# How to give the release up, while nothing is merged.
abandon_hint() {
  cat <<HINT
To start over: close the pull request, delete the branch and run again:
  gh pr close ${PR_URL} -R ${REPO_SLUG}
  git push origin --delete ${RELEASE_BRANCH}
  git branch -D ${RELEASE_BRANCH}
HINT
}

# The commands that tag <commit> by hand.
tag_commands() {
  cat <<HINT
  git fetch origin
  git tag -a -m ${VERSION} ${VERSION} $1
  git push --no-follow-tags origin refs/tags/${VERSION}
HINT
}

# The hint for an open, unmerged pull request.
set_open_pr_hint() {
  MANUAL_HINT="To resume, run the script again with ${VERSION}. To finish by hand instead, once CI is green:
  gh pr merge ${PR_URL} -R ${REPO_SLUG} --squash --match-head-commit ${HEAD_SHA}
Then wait for CI on main to pass and tag the merge commit:
$(tag_commands '<merge commit>')
$(abandon_hint)"
}

# The hint for when the merge was asked for but not confirmed.
set_unknown_merge_hint() {
  MANUAL_HINT="Check whether the pull request was merged. Either way, run the script again with
${VERSION} to resume.
If it was merged and the script refuses, or CI on main is red, finish by hand: once
CI on main is green, tag its merge commit:
$(tag_commands '<merge commit>')
If it was not merged, you can also merge it by hand, or close it and delete the
branch ${RELEASE_BRANCH}."
}

# The hint for everything that fails once MERGE_SHA is merged.
set_merged_hint() {
  MANUAL_HINT="The pull request is merged. To resume, run the script again with ${VERSION}.
Merge commit: ${MERGE_SHA}
Check its CI: https://github.com/${REPO_SLUG}/commit/${MERGE_SHA}
If the script refuses, or CI is red, finish by hand: when CI is green, tag it
(pushing the tag publishes):
$(tag_commands "$MERGE_SHA")"
}

# The pull request may have changed while the prompt waited.
recheck_before_merge() {
  local verdict main_sha
  query_pr || fail 5 "could not query the pull request again; nothing was merged."
  [[ "$PR_STATE" == "OPEN" ]] \
    || fail 5 "the pull request is ${PR_STATE}: someone else closed or merged it."
  [[ "$PR_HEAD" == "$HEAD_SHA" ]] \
    || fail 5 "the pull request's head is ${PR_HEAD}, not the pushed ${HEAD_SHA}."
  [[ "$PR_MERGEABLE" != "CONFLICTING" ]] || fail 4 "the pull request has conflicts with main."
  verdict="$(classify_checks <<<"$PR_CHECKS")"
  [[ "$verdict" != "red" ]] || fail 3 "CI failed."
  [[ "$verdict" == "green" && "$PR_MERGEABLE" == "MERGEABLE" ]] \
    || fail 5 "the pull request is not green and mergeable any more."

  git fetch --quiet origin || fail 5 "could not fetch from origin; nothing was merged."
  main_sha="$(git rev-parse origin/main)" || fail 5 "could not read origin/main; nothing was merged."
  if [[ "$main_sha" != "$BASE_SHA" ]]; then
    MANUAL_HINT="$(abandon_hint)"
    fail 5 "origin/main moved since ${RELEASE_BRANCH} was created, so the bump does not cover the new commits. Nothing was merged: close the pull request, delete the branch and run again."
  fi
}

# wait_for_merge <status of gh pr merge>: sets MERGE_SHA once the pull request
# says it is merged, or exits 5.
wait_for_merge() {
  local merge_status="$1" started=$SECONDS json answer state head sha

  while true; do
    state=""
    if json="$(gh pr view "$PR_URL" -R "$REPO_SLUG" --json state,headRefOid,mergeCommit)" \
      && answer="$(jq -r "$MERGE_VIEW_FILTER" <<<"$json")"; then
      IFS=$'\t' read -r state head sha <<<"$answer"
    else
      echo "Warning: could not query the pull request; retrying." >&2
    fi

    case "$state" in
      MERGED)
        [[ "$head" == "$HEAD_SHA" ]] \
          || fail 5 "the pull request was merged with head ${head}, not the pushed ${HEAD_SHA}. Review what was merged before tagging."
        if [[ "$sha" =~ $SHA_REGEX ]]; then
          MERGE_SHA="$sha"
          return 0
        fi
        ;;
      OPEN)
        if [[ "$merge_status" -ne 0 ]]; then
          set_open_pr_hint
          fail 5 "gh pr merge failed and the pull request is still open."
        fi
        ;;
      CLOSED) fail 5 "the pull request was closed without being merged." ;;
    esac

    [[ $((SECONDS - started)) -lt $POLL_TIMEOUT ]] \
      || fail 5 "timed out after ${POLL_TIMEOUT}s without seeing the pull request merged."
    sleep "$POLL_INTERVAL"
  done
}

# Confirms and squash merges the green pull request; sets MERGE_SHA.
merge_release_pr() {
  local status=0
  set_open_pr_hint

  echo "Ready to squash merge ${VERSION} into main."
  echo "  Pull request: ${PR_URL}"
  echo "  Head:         ${HEAD_SHA}"
  confirm "Merge it?" || fail 1 "the merge was not confirmed; nothing was merged."

  recheck_before_merge

  set_unknown_merge_hint
  # The pull request, not this exit status, says whether it was merged.
  gh pr merge "$PR_URL" -R "$REPO_SLUG" --squash --match-head-commit "$HEAD_SHA" || status=$?
  wait_for_merge "$status"

  set_merged_hint
  echo "Merged as ${MERGE_SHA}."
}
