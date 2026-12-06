# Spec revision hashing

Add `core/lib/utils/spec-hub/SpecRevision.js`, a small class that computes the revision of a resolved spec.

- `static async compute(repoPath, files)`: `files` is the ordered list `[hub, ...parts]` of repo-relative paths. It returns `sha256:<hex>`. For each file it feeds `<path>\n<byte length>\n<content bytes>` into one `crypto.createHash('sha256')`, reading each file as a Buffer.
- `static PATTERN`: `/^sha256:[0-9a-f]{64}$/`, exported for the parser in step 02.

Specs in `core/spec/lib/utils/spec-hub/SpecRevision_spec.js`, using a temp dir:
- the same files give the same hash (deterministic)
- a one-byte content change changes the hash
- swapping the order of two parts changes the hash
- renaming a part with identical content changes the hash
- the output matches `PATTERN`

## Files to Change
- `core/lib/utils/spec-hub/SpecRevision.js`: new.
- `core/spec/lib/utils/spec-hub/SpecRevision_spec.js`: new.
