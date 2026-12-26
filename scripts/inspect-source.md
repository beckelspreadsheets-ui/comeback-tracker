# Short source lookups for agents

From the repository root, search for a literal, narrow to one file, then read the surrounding lines.

```sh
node scripts/inspect-source.mjs 'import' scripts
node scripts/inspect-source.mjs 'import' scripts/check-race-route.mjs
node scripts/inspect-source.mjs --line 2 scripts/check-race-route.mjs
```

Supply one or more literal paths. Use `--` before a search for the literal `--line` or `--help`. Git searches tracked working-tree text in the checkout, skipping tmp, build, builds, dist, dist-*, node_modules, .vite, .next and coverage directories.

Search shows the first 12 matching lines and flags additional hits. Each snippet shows up to 180 characters near the first match. An ellipsis marks clipped text. Line mode prints the start of the requested line and up to four lines on either side. Exit codes are 0 for a hit, 1 for no hit or unavailable line, and 2 for errors.

Run `node --test scripts/test-inspect-source.mjs` to check the CLI in disposable Git repositories.
