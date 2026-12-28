# Split the docker dispatch spec

Split `spec/bin/engineDispatchDocker_spec.js` (942 lines) into `spec/bin/engineDispatchDocker/`. Keep both top-level `describe` titles, and repeat `docker run argv` where its cases are spread over two files. Move the world setup, `useFakeDocker` and `onlyRunCall` into a new factory that each file calls.

| New file | Original lines |
| --- | --- |
| `status_map_spec.js` | 41-184 |
| `resolution_spec.js` (resolution table, native-only, flag validation) | 222-376 |
| `docker_run_argv_spec.js` | 377-467 |
| `docker_run_needs_spec.js` (the `--needs=*` blocks) | 468-623 |
| `path_arguments_spec.js` | 624-781 |
| `streams_image_nested_spec.js` (exit codes and streams, image acquisition, nested guard) | 782-942 |

## Files to Change
- `spec/bin/engineDispatchDocker_spec.js` — removed.
- `spec/bin/engineDispatchDocker/*_spec.js` — new.
- `spec/support/factories/engineDispatchDockerWorld.js` — new, shared per-test harness.
