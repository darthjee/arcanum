import { chmod, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDir, removeTempDir } from './tempDir.js';

// A minimal `gh` CLI stand-in, controlled entirely via env vars, so
// parity specs that need to isolate `gh`-shelling code (both the shell
// script side and the native side's `resolve_pr_number.sh`/`GithubToken`
// calls) never touch the real network — per the repo-wide "no real
// network calls in specs" rule. Only the subcommands
// reply_comment_shell.sh / resolve_pr_number.sh / GithubToken.js /
// wait_ci_shell.sh actually issue are handled:
//   - `gh auth switch --user <x>` -> always succeeds.
//   - `gh auth token [--hostname <x>]` -> prints `$FAKE_GH_TOKEN`
//     (default `fake-gh-token`); fails when `$FAKE_GH_AUTH_TOKEN_FAIL`
//     is `1`, OR unconditionally when `createFakeGhBin`'s own
//     `authTokenAlwaysFails` option was set at build time (baked
//     directly into the script file, so it survives even an `env -i`
//     call that strips `FAKE_GH_AUTH_TOKEN_FAIL` itself — used to force
//     `GithubToken#get`'s own failure path, before it ever reaches a
//     real REST call, from a caller that can't rely on a runtime env
//     var surviving to the invocation under test — see
//     autoFixAllWaitCiParity_spec.js's engine_dispatch routing case).
//   - `gh pr view -R <ref> <branch> --json number -q .number` (also
//     matches `gh pr view <number> -R <ref> --json number ...`, in case
//     order ever changes) -> prints `$FAKE_GH_PR_NUMBER` when set;
//     otherwise fails (simulating "no pull request found for the
//     current branch").
//   - `gh pr view <number> -R <ref> --json headRefOid -q .headRefOid`
//     -> prints `$FAKE_GH_HEAD_SHA` (default `fake-head-sha`) when
//     `$FAKE_GH_PR_NUMBER` is set; otherwise fails, matching the
//     `number` case above.
//   - `gh pr view -R <ref> <branch|number> --json state -q .state` ->
//     prints `$FAKE_GH_PR_STATE` (default `OPEN`) — used by
//     `github.sh`'s `cmd_pr_state`.
//   - `gh pr view -R <ref> <branch|number> --json title -q .title` ->
//     prints `$FAKE_GH_PR_TITLE` (default `Fake PR title`) — used by
//     `github.sh`'s `cmd_pr_merge` cached-number/url branch.
//   - `gh pr view -R <ref> <branch> --json title,number,url` (no `-q`,
//     raw JSON on stdout) -> prints `{"title":..,"number":..,"url":..}`
//     built from `$FAKE_GH_PR_TITLE`/`$FAKE_GH_PR_NUMBER`/
//     `$FAKE_GH_PR_URL` (default derived from `$FAKE_GH_PR_NUMBER`) —
//     used by `github.sh`'s `cmd_pr_merge` uncached branch.
//   - `gh pr view -R <ref> <number> --json commits` (no `-q`) -> prints
//     `{"commits": $FAKE_GH_PR_COMMITS_JSON}` (default `[]`) — used by
//     `merge_body.sh`'s `merge_body_coauthors_list`.
//   - Every `gh pr view ...` invocation above fails (simulating "no pull
//     request found for the current branch") whenever `$FAKE_GH_PR_NUMBER`
//     is unset/empty.
//   - `gh pr merge <number> -R <ref> --squash --delete-branch --subject
//     <subject> [--body <body>]` -> succeeds (prints nothing) unless
//     `$FAKE_GH_PR_MERGE_FAIL` is `1` — used by `github.sh`'s
//     `cmd_pr_merge`.
//   - `gh pr comment <number> -R <ref> --body-file -` -> drains stdin
//     (into `$FAKE_GH_COMMENT_CAPTURE_FILE` when set, so a spec can
//     assert the exact posted body);
//     fails when `$FAKE_GH_COMMENT_FAIL` is `1`, otherwise succeeds
//     printing nothing (matching this migration's "gh pr comment isn't
//     captured/echoed" contract — see AutoFixAllReplyComment.js).
//   - `gh api repos/<owner>/<repo>/commits/<sha>/check-runs?per_page=100`
//     -> prints `{"check_runs": $FAKE_GH_CHECK_RUNS_JSON}` (default
//     `[]`) — used by wait_ci_shell.sh.
//   - `gh api repos/<owner>/<repo>/commits/<sha> -q
//     '.commit.committer.date'` -> prints `$FAKE_GH_COMMIT_DATE` (default
//     now) — used by wait_ci_shell.sh.
//   - `gh api user -q '.login'` -> prints `$FAKE_GH_USER_LOGIN` (default
//     `fake-merger`); fails when `$FAKE_GH_USER_FAIL` is `1` — used by
//     `merge_body.sh`'s `merge_body_coauthors_list`.
//   - `gh issue view <id> -R <ref> --json labels -q '.labels[].name'`
//     -> prints `$FAKE_GH_ISSUE_LABELS` (one label name per line —
//     embedded newlines in the env var itself, e.g. `'Ready for
//     Work\nCreated'`), or nothing when unset; fails when
//     `$FAKE_GH_ISSUE_VIEW_FAIL` is `1` — used by
//     tag_mutate.sh's `tag_mutate_add_label`/`tag_mutate_remove_label`
//     (queue_save_shell.sh's/queue_push_shell.sh's `_mark_enqueued`, and
//     `github.sh`'s `cmd_has_label`/`cmd_add_tag`/`cmd_remove_tag`).
//   - `gh issue list -R <ref> [--author <x>] --state open --json
//     number,title,updatedAt,labels --search ... --limit 100` -> prints
//     `$FAKE_GH_ISSUE_LIST_JSON` (default `[]`), ignoring the filters;
//     fails when `$FAKE_GH_ISSUE_LIST_FAIL` is `1` — used by
//     `monitor_issues_shell.sh`'s poll cycle.
//   - `gh issue edit <id> -R <ref> --add-label <label>` /
//     `gh issue edit <id> -R <ref> --remove-label <label>` -> succeeds
//     (prints nothing) unless `$FAKE_GH_ISSUE_EDIT_FAIL` is `1`.
//   - `gh pr view <number> -R <ref> --json state,comments,reviews` ->
//     prints `{"state":..,"comments":..,"reviews":..}` built from
//     `$FAKE_GH_PR_STATE` (default `OPEN`) / `$FAKE_GH_PR_COMMENTS_JSON`
//     (default `[]`) / `$FAKE_GH_PR_REVIEWS_JSON` (default `[]`) — used
//     by `monitor_pr_shell.sh`. Also fails, like every other `gh pr
//     view` case, when `$FAKE_GH_PR_NUMBER` is unset/empty.
//   - `gh api repos/<ref>/pulls/<number>/comments` -> prints
//     `$FAKE_GH_PR_REVIEW_COMMENTS_JSON` (default `[]`) — `monitor_pr_shell.sh`'s
//     inline-review-comments fetch.
//   - `gh api graphql ...` -> always succeeds, printing nothing —
//     `monitor_pr_shell.sh`'s `add_reaction`/`remove_reaction` GraphQL
//     mutations, which already swallow any failure via `|| true` on the
//     shell side, so there is no failure mode worth simulating here.
//   - `gh label list -R <ref> [--limit N] --json name -q '.[].name'` ->
//     prints `$FAKE_GH_REPO_LABELS` (one label name per line), or nothing
//     when unset — used by `sync_labels_shell.sh`.
//   - `gh label create <name> -R <ref> --color <c>` / `gh label edit
//     <name> -R <ref> --name <n> --color <c>` -> succeed (print nothing)
//     unless `$FAKE_GH_LABEL_WRITE_FAIL` is `1`.
//   - Whenever `$FAKE_GH_CALL_LOG` is set, every invocation's arguments
//     are first appended to that file (one `$*` line per call), so a spec
//     can assert exactly which `gh` calls were (or weren't) made.
/**
 * Build the `gh auth` subcommand's case branches (`switch`, `token`).
 * @returns {string} bash source for the `auth` subcommand's case body.
 */
function buildAuthCase() {
  return `      switch)
        exit 0
        ;;
      token)
        if [[ "$AUTH_TOKEN_ALWAYS_FAILS" == "1" || "\${FAKE_GH_AUTH_TOKEN_FAIL:-}" == "1" ]]; then
          echo "fake gh: auth token failed" >&2
          exit 1
        fi
        echo "\${FAKE_GH_TOKEN:-fake-gh-token}"
        exit 0
        ;;
`;
}

/**
 * Build the inner `case "$json_field" in ... esac` dispatch used by
 * `buildPrViewCase()`, covering every `--json` field this fake supports.
 * @returns {string} bash source for the `--json`-field case body.
 */
function buildPrViewJsonCase() {
  return `        case "$json_field" in
          headRefOid)
            echo "\${FAKE_GH_HEAD_SHA:-fake-head-sha}"
            ;;
          number)
            echo "$FAKE_GH_PR_NUMBER"
            ;;
          state)
            echo "\${FAKE_GH_PR_STATE:-OPEN}"
            ;;
          title)
            echo "\${FAKE_GH_PR_TITLE:-Fake PR title}"
            ;;
          title,number,url)
            printf '{"title":"%s","number":%s,"url":"%s"}\\n' \\
              "\${FAKE_GH_PR_TITLE:-Fake PR title}" \\
              "$FAKE_GH_PR_NUMBER" \\
              "\${FAKE_GH_PR_URL:-https://github.com/example/repo/pull/$FAKE_GH_PR_NUMBER}"
            ;;
          url)
            echo "\${FAKE_GH_PR_URL:-https://github.com/example/repo/pull/$FAKE_GH_PR_NUMBER}"
            ;;
          url,isDraft)
            printf '{"url":"%s","isDraft":%s}\\n' \\
              "\${FAKE_GH_PR_URL:-https://github.com/example/repo/pull/$FAKE_GH_PR_NUMBER}" \\
              "\${FAKE_GH_PR_IS_DRAFT:-false}"
            ;;
          commits)
            echo "{\\"commits\\": \${FAKE_GH_PR_COMMITS_JSON:-[]}}"
            ;;
          state,comments,reviews)
            printf '{"state":"%s","comments":%s,"reviews":%s}\\n' \\
              "\${FAKE_GH_PR_STATE:-OPEN}" \\
              "\${FAKE_GH_PR_COMMENTS_JSON:-[]}" \\
              "\${FAKE_GH_PR_REVIEWS_JSON:-[]}"
            ;;
          *)
            echo "fake gh: unrecognized --json field: $json_field" >&2
            exit 1
            ;;
        esac
`;
}

/**
 * Build the `gh pr view` case branch, covering every `--json` field this
 * fake supports (delegating the field dispatch to
 * `buildPrViewJsonCase()`).
 * @returns {string} bash source for the `pr view` case branch.
 */
function buildPrViewCase() {
  return `      view)
        if [[ -z "\${FAKE_GH_PR_NUMBER:-}" ]]; then
          echo "no pull requests found for branch" >&2
          exit 1
        fi
        json_field="$(_json_flag_value "$@")"
${buildPrViewJsonCase()}        exit 0
        ;;
`;
}

/**
 * Build the `gh pr` mutation case branches (`merge`, `comment`, `create`,
 * `ready`, `edit`).
 * @returns {string} bash source for the `pr` mutation case branches.
 */
function buildPrMutationCase() {
  return `      merge)
        if [[ "\${FAKE_GH_PR_MERGE_FAIL:-}" == "1" ]]; then
          echo "fake gh: merge failed" >&2
          exit 1
        fi
        exit 0
        ;;
      comment)
        if [[ -n "\${FAKE_GH_COMMENT_CAPTURE_FILE:-}" ]]; then
          cat >"\${FAKE_GH_COMMENT_CAPTURE_FILE}"
        else
          cat >/dev/null
        fi
        if [[ "\${FAKE_GH_COMMENT_FAIL:-}" == "1" ]]; then
          echo "HTTP 422: Validation Failed" >&2
          exit 1
        fi
        exit 0
        ;;
      create)
        if [[ "\${FAKE_GH_PR_CREATE_FAIL:-}" == "1" ]]; then
          echo "fake gh: pr create failed" >&2
          exit 1
        fi
        echo "\${FAKE_GH_PR_CREATE_URL:-https://github.com/example/repo/pull/99}"
        exit 0
        ;;
      ready)
        if [[ "\${FAKE_GH_PR_READY_FAIL:-}" == "1" ]]; then
          echo "fake gh: pr ready failed" >&2
          exit 1
        fi
        exit 0
        ;;
      edit)
        if [[ "\${FAKE_GH_PR_EDIT_FAIL:-}" == "1" ]]; then
          echo "fake gh: pr edit failed" >&2
          exit 1
        fi
        exit 0
        ;;
`;
}

/**
 * Build the `gh api` subcommand's case branches.
 * @returns {string} bash source for the `api` subcommand's case body.
 */
function buildApiCase() {
  return `      repos/*/commits/*/check-runs*)
        echo "{\\"check_runs\\": \${FAKE_GH_CHECK_RUNS_JSON:-[]}}"
        exit 0
        ;;
      repos/*/commits/*)
        echo "\${FAKE_GH_COMMIT_DATE:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"
        exit 0
        ;;
      user)
        if [[ "\${FAKE_GH_USER_FAIL:-}" == "1" ]]; then
          echo "fake gh: api user failed" >&2
          exit 1
        fi
        echo "\${FAKE_GH_USER_LOGIN:-fake-merger}"
        exit 0
        ;;
      repos/*/pulls/*/comments)
        echo "\${FAKE_GH_PR_REVIEW_COMMENTS_JSON:-[]}"
        exit 0
        ;;
      graphql)
        exit 0
        ;;
`;
}

/**
 * Build the `gh issue` subcommand's case branches (`view`, `edit`).
 * @returns {string} bash source for the `issue` subcommand's case body.
 */
function buildIssueCase() {
  return `      view)
        if [[ "\${FAKE_GH_ISSUE_VIEW_FAIL:-}" == "1" ]]; then
          echo "fake gh: issue view failed" >&2
          exit 1
        fi
        if [[ -n "\${FAKE_GH_ISSUE_LABELS:-}" ]]; then
          printf '%s\\n' "$FAKE_GH_ISSUE_LABELS"
        fi
        exit 0
        ;;
      list)
        if [[ "\${FAKE_GH_ISSUE_LIST_FAIL:-}" == "1" ]]; then
          echo "fake gh: issue list failed" >&2
          exit 1
        fi
        echo "\${FAKE_GH_ISSUE_LIST_JSON:-[]}"
        exit 0
        ;;
      edit)
        if [[ "\${FAKE_GH_ISSUE_EDIT_FAIL:-}" == "1" ]]; then
          echo "fake gh: issue edit failed" >&2
          exit 1
        fi
        exit 0
        ;;
`;
}

/**
 * Build the `gh label` subcommand's case branches (`list`, `create`,
 * `edit`).
 * @returns {string} bash source for the `label` subcommand's case body.
 */
function buildLabelCase() {
  return `      list)
        if [[ -n "\${FAKE_GH_REPO_LABELS:-}" ]]; then
          printf '%s\\n' "$FAKE_GH_REPO_LABELS"
        fi
        exit 0
        ;;
      create|edit)
        if [[ "\${FAKE_GH_LABEL_WRITE_FAIL:-}" == "1" ]]; then
          echo "fake gh: label write failed" >&2
          exit 1
        fi
        exit 0
        ;;
`;
}

/**
 * @param {boolean} authTokenAlwaysFails - whether `gh auth token` should
 *   unconditionally fail, baked in as a literal (not read from the
 *   runtime environment) at script-generation time.
 * @returns {string} the fake `gh` script's full source.
 */
function buildGhScript(authTokenAlwaysFails) {
  return `#!/usr/bin/env bash
set -euo pipefail

AUTH_TOKEN_ALWAYS_FAILS=${authTokenAlwaysFails ? '1' : '0'}

if [[ -n "\${FAKE_GH_CALL_LOG:-}" ]]; then
  printf '%s\\n' "$*" >> "$FAKE_GH_CALL_LOG"
fi

_json_flag_value() {
  local prev=""
  for arg in "$@"; do
    if [[ "$prev" == "--json" ]]; then
      echo "$arg"
      return 0
    fi
    prev="$arg"
  done
}

case "\${1:-}" in
  auth)
    case "\${2:-}" in
${buildAuthCase()}    esac
    ;;
  pr)
    case "\${2:-}" in
${buildPrViewCase()}${buildPrMutationCase()}    esac
    ;;
  api)
    case "\${2:-}" in
${buildApiCase()}    esac
    ;;
  issue)
    case "\${2:-}" in
${buildIssueCase()}    esac
    ;;
  label)
    case "\${2:-}" in
${buildLabelCase()}    esac
    ;;
esac

echo "fake gh: unrecognized invocation: $*" >&2
exit 1
`;
}

/**
 * Build a throwaway directory containing an executable `gh` stand-in
 * (see this file's header comment for the subcommands it handles),
 * meant to be prepended to `PATH` for the duration of a single spec.
 * @param {object} [opts] - options.
 * @param {boolean} [opts.authTokenAlwaysFails] - when `true`, `gh auth
 *   token` unconditionally fails, regardless of `FAKE_GH_AUTH_TOKEN_FAIL`
 *   — see this file's header comment.
 * @returns {Promise<{binDir: string, cleanup: Function}>} the built
 *   fake `gh`'s directory and a cleanup callback.
 */
export async function createFakeGhBin({ authTokenAlwaysFails = false } = {}) {
  const binDir = await createTempDir('arcanum-core-fake-gh-');
  const ghPath = path.join(binDir, 'gh');

  await writeFile(ghPath, buildGhScript(authTokenAlwaysFails));
  await chmod(ghPath, 0o755);

  return { binDir, cleanup: () => removeTempDir(binDir) };
}
