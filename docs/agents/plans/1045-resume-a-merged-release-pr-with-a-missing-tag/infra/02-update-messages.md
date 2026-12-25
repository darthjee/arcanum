# Update hints, usage and the tag prompt

- `set_merged_hint` and `set_unknown_merge_hint` no longer say a merged release cannot be resumed: they say to run `release.sh V` again, and keep the manual tag commands for when it refuses or CI is red.
- The usage text in `args.sh` describes resuming a merged, untagged release (explicit version only).
- `tag_release` prints, in the confirmation block, how many commits `origin/main` is ahead of the merge commit when that is more than zero. The merge commit is still what gets tagged.
- Adjust the "Globals read" headers of the touched parts to mention `resume_merged.sh`.

## Files to Change
- `scripts/release/merge.sh` — hints.
- `scripts/release/args.sh` — usage text.
- `scripts/release/tags.sh` — "ahead" line and header.
