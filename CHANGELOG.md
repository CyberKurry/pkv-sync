# Changelog

All notable changes to PKV Sync will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to semantic versioning starting at v1.0.0.

## [Unreleased]

## [1.11.0] - 2026-12-10

### Changed

- Admin Web UI and Obsidian plugin: the front ends now share one
  infrastructure-console design system. The accent moves from terracotta
  to signal blue, fills are flat (no gradients), radii are square-leaning,
  and status colours keep their own semantic meaning in both themes. Light
  remains the default surface and dark is an equal counterpart; every
  text/background pair used for text meets WCAG 2.1 AA.
- Admin Web UI ergonomics: every pointer target is at least 24×24 px with
  36 px primary controls (44 px on login/setup), keyboard focus is a
  visible outline that is never suppressed, a skip link jumps to the main
  content, the mobile drawer is a labelled control, table header cells
  carry `scope="col"`, scrollable tables are bounded regions with pinned
  headers, and the settings section rail sticks while the form scrolls.
- Obsidian plugin ergonomics: the settings panel uses the same control
  heights and flat fills, the conflict list rows are real buttons (they
  were click-only `div`s and the only way into the resolver), and the
  migrate, rollback-confirm, delete-conflicts and loading/error modal
  families — previously emitted with no stylesheet rule at all — are now
  styled.

### Fixed

- Admin file history and diff headers now show the full path once, with
  labeled vault and owner details on history and an expandable commit
  range on diffs. Long paths wrap within the card on narrow screens.

### Security

- Plugin tooling: `ws` 8.22.1 → 8.23.1 clears GHSA-37g9-w4hg-h9qr (memory
  exhaustion via unbounded automatic pong responses). It is a dev-only
  transitive dependency of the test environment (`happy-dom`); the plugin
  ships no runtime dependencies, so `main.js` is unchanged. The lockfile
  pins the official registry URL and integrity hash, and `npm ci` installs
  8.23.1 from it.

## [1.10.2] - 2026-11-20

### Fixed

- MCP Registry: `mcp/server.json` and the image's ownership annotation now
  use the GitHub namespace's canonical case (`io.github.CyberKurry/pkv-sync`),
  which is the namespace the registry grants and the exact string its OCI
  ownership check compares. The lowercase form could never publish: both
  the device-flow and PAT logins grant the mixed-case namespace.

## [1.10.1] - 2026-11-19

### Fixed

- MCP: `edit_file`'s `anchor_not_found` error for a heading chain reported
  the position of the last segment that matched instead of the one that
  failed — a miss on the first segment said "segment 0" (not a legal
  position) and a miss on the second pointed at the first, so an agent
  retrying from the message edited the wrong heading (R19-2). The message
  now names the segment that failed.
- CI/release: the release workflow's plugin job still ran bare
  `npm audit --audit-level=moderate` while CI had switched to the
  documented audit gate. The picomatch advisory (no patched release
  exists) would have failed the step on every release, and the docker and
  release jobs depend on that job — no image, no assets (R19-1). Both
  workflows now run `node scripts/audit-gate.mjs`, pinned by a test that
  fails if they drift apart again.

- Plugin: a file edited during a pull's download window (the widest
  window in the engine) was answered with a sidecar of its own new
  content and a silent skip, while the head advanced past the remote edit
  that was never applied. The next pass then pushed the window edit with
  `if-match == head`, and the server fast path overwrote the other
  device's committed edit with no conflict UI; the delete twin silently
  resurrected a remotely deleted file the same way (R18-1). The batch
  text/blob/delete branches now refuse the pass like the inline paths do:
  the head stays pinned and the next pass runs the normal conflict flow
  (remote on disk, local in the sidecar). The SSE inline delete follows
  the same contract (fallback pull instead of an advancing head).
- Server: disabling a user only flipped `users.is_active`; their device
  tokens stayed active and admin sessions were left to the live
  `is_active` checks. The disable action now shares the password-reset
  bundle — every device token is revoked and the user's admin sessions
  are deleted — so any token-only reader (the MCP token cache, future
  endpoints) cannot miss the deactivation (R18-2). Re-enabling requires a
  fresh login; the admin manual documents it in all five languages.
- Server: the merge read path answered every git failure as 400
  `bad_commit`, which the plugin's per-file whitelist then quarantined
  for 15 minutes — a transient storage fault (locked repo, I/O hiccup,
  corruption) masqueraded as a file property (R18-3). Read errors now
  classify like writes: locked → 409 `head_mismatch` (retryable),
  missing commit/invalid path → 400 `bad_commit`, everything else → 5xx.

- Plugin/server: `move_file`'s default link rewrite percent-encoded paths
  byte-wise, turning every non-ASCII path (`新.md`, `café.md`, Japanese
  titles, emoji) into mojibake in all inbound Markdown links, permanently
  breaking them inside a push that reported success (R17-H1). The encoder
  now iterates characters; non-ASCII passes through untouched and only the
  reserved ASCII set is escaped.
- Plugin/server: a file deleted while its remote edit was in flight
  (pull spans many round trips) was skipped silently, the head advanced
  past never-applied content, and the next pass pushed a delete over the
  other device's committed edit with no conflict copy anywhere (R17-H4).
  The vanish is now routed to the scan-time deletion verdict: the remote
  content keeps a `.conflict-*` sidecar, the index entry drops, and no
  delete is re-pushed. A path appearing between the scan and the check now
  refuses the pass (head pinned) instead of letting the next pass overwrite
  the remote edit via the fast path.
- Plugin: quarantined files were reported only on the pass that received
  the rejection; from the second pass on the status bar returned to green
  and "last synced" advanced while the file stayed missing from the vault
  (R17-H3). The refusal is now reported on every pass that ends without
  syncing the file.
- Plugin/server: one per-file 400 (`file_too_large`, `path_conflict`,
  `missing_blob`, `blob_size_mismatch`, `bad_commit`) wedged every other
  pending change behind a permanently red status, because those codes were
  treated as request/session errors instead of content properties
  (R17-H2). They now join the closed per-file contract that drives
  bisect-and-quarantine; the taxonomy is documented on both sides.
- Server: a stale blob push (lost response retried with a fresh
  idempotency key, or two devices both-adding the same attachment) minted
  a permanent `.conflict-*` sidecar per attempt on every device, because
  the blob auto-merge never compared head's blob with the pushed blob
  (R17-H5). Head already holding exactly the blob now answers Clean.
- Server: rollback answered 500 when post-move metadata reconcile or the
  activity insert failed — the rollback itself had already happened, a
  retry was told `rolled_back: false`, and live subscribers missed the
  head move (R17-M5). Bookkeeping failures degrade to error logs and the
  Rollback event publishes unconditionally.
- Server: after a push's metadata transaction failed, download
  authorization (blob_refs) was only restored after a full-tree reconcile
  — and only if the reconcile succeeded — leaving pullers reading blob
  pointers that 404'd until then (R17-M6). The cheap idempotent
  blob_refs protection now runs first, unconditionally.
- Server: deleting a directory path behaved differently depending on
  whether another device had pushed first — the fast path counted it and
  broadcast a phantom Delete event, the auto-merge path answered 400
  `bad_commit` (R17-M8). All git readers now answer a directory as
  absent and the fast path skips the no-op entirely.
- Server: blob-store I/O failures (network mount hiccup) were reported as
  400 `invalid_hash` — deterministic, retry-never-succeeds — and would
  quarantine the file under the new per-file whitelist (R17-L1). Only a
  malformed hash stays 400; I/O failures are 5xx.
- Plugin: a device literally named `remote` produced local sidecars the
  resolver judged as remote content, so "keep local" trashed the remote
  copy on disk and "accept remote" republished the local draft vault-wide
  (R17-M3). Both sanitizers now reserve the literal `remote` for the role
  marker and map the device name to `device`.
- Plugin: logging out or switching accounts kept the previous account's
  vault selection and last-sync stamp, so the first sync hammered the old
  vault id with the new token (404/403 loop) while the UI showed the old
  vault name (R17-M4). Connection changes now clear that derived state.
- Plugin: an interrupted self-update could brick the plugin — the recovery
  layer never read the `.bak` it maintained and promoted `main.js` first,
  so a truncated `main.js` with a broken staged copy could never be
  repaired by the plugin it lives in (R17-M1). Recovery now restores from
  the backup and restores `main.js` last; the residual window (broken
  staged copy and no intact backup) is documented.
- Plugin/docs: a pull beyond the 50,000-entry response budget 413s with no
  pagination, leaving an opaque red status; the client now names the
  remedial action ("split the vault") in all five languages and the admin
  manual documents the constant limit and the structural fix (R17-M7,
  short term; pagination is a separate feature).
- Docs: the Docker quickstarts (README and hardening guide, all five
  languages) now create the bind-mount `data` directory and chown it to
  uid 65532 before `docker compose up` — Docker used to create it
  root:root and every fresh install failed to create the database
  (R17-M2).

## [1.10.0] - 2026-11-15

### Added

- Plugin: `obsidian://pkv-connect?s=<server>&k=<deployment key>` deep
  links (as emitted by the admin settings page) now open an explicit
  confirm modal showing the target host before anything is written — any
  web page can trigger the scheme, so the link never connects silently.
  Confirming mirrors the settings-tab Connect button exactly
  (commit → verify connection still current → resume, and the same
  localized failure notices — data-commit recovery warnings, first-run
  setup guidance — instead of raw internal error codes, fenced by
  `parseServerUrl`'s https-off-loopback rules so a hostile link dies
  before anything is staged); the confirm button is single-shot, so a
  double click cannot run two connect flows, and the saved address and
  deployment key only prefill the connection — sign-in is still done
  with the user's own account.
- `pkvsyncd genkey` now also prints an `obsidian://pkv-connect` link
  template (host placeholder) after the config.toml snippet, so operators
  can see how the deployment key turns into a one-click plugin connect
  link; the fully computed link lives on the admin settings page.
- Admin settings (Network section) now show the computed
  `obsidian://pkv-connect?s=<server>&k=<deployment_key>` connect link in a
  readonly field with a copy button (localized "Copied" feedback; falls
  back to select+copy on non-secure contexts), plus a QR code of the same
  link so mobile users can scan instead of typing: Obsidian opens straight
  from the `obsidian://` scheme. The QR is generated server-side as inline
  SVG by the new dependency `qrcodegen` (MIT; chosen because it is the
  only QR crate with zero transitive dependencies — `cargo tree -p
  qrcodegen` lists the crate alone — and the QR spec is frozen, so its
  2022 release is complete rather than abandoned). An inline `<svg>`
  element is DOM content, not an image fetch, so it renders under the
  admin CSP with no `img-src data:` relaxation, and a link that somehow
  exceeds QR capacity degrades to no QR rather than a page failure. The
  link uses `[server].public_host` over https and falls back to the
  loopback bind address over plain http, with a localized hint when only
  the loopback link is available. public_host normalization (one
  `https://`/`http://` scheme strip, trailing slashes, blank → unset) is
  now one shared helper used by both the connect link and the admin CSRF
  origin check. The page is served `Cache-Control: no-store` like the
  other key-bearing admin pages, and the deployment key still never
  enters logs: the link is computed once at router build and rendered
  only behind an admin session.
- Plugin setting "Prune folders emptied by remote deletions" (on by
  default) with a first-run notice: the first time the sync engine
  prunes an emptied folder, one Notice names the folder and points at
  the setting, so the tree reorganization is never silent; further
  prunes stay quiet. The checkbox lives next to the history UI toggle,
  takes effect immediately on the running engine (the adapter re-reads
  the switch on every deletion), and the notice follows the configured
  plugin language like every other notice.
- Plugin command "Confirm empty-vault deletions": the explicit escape
  hatch for the empty-scan breaker. It opens a warning modal reporting
  how many index entries the last scan held, explains that an empty scan
  usually means unavailable storage (revoked permissions, unmounted
  drive) rather than a whole-vault deletion, and only then lets the
  user push the deletions exactly once.

### Changed

- Storage internals: `list_tree`, `list_tree_under`, and the diff-side
  tree map now share one resolve-and-walk collector instead of three
  copies of the same skeleton, so prefix pruning and the pointer/header
  gates cannot drift between entrances. Pure refactor, no behavior
  change; all existing tests pass unchanged.
- Plugin internals: the settings-tab Connect button and the confirmed
  `pkv-connect` deep link now run one shared connect flow
  (`runConnectFlow`) instead of two byte-identical copies. Pure
  refactor, no behavior change: the settings tab still remembers the
  server config at the same point (via the flow's `onConnected` hook),
  still shows the success notice for the host it just connected to, and
  both callers' regression suites pass unchanged (zero test edits).
- MCP `search`: vaults with more than 5000 visible files no longer fail
  with "too many files to search". The 5000-file listing window is now a
  cap reported as `tree_capped: true` with a `next_after` cursor to page
  through the rest, and content-budget exhaustion likewise stops the page
  with a cursor instead of erroring — a page may now legitimately return
  zero matches with a non-null `next_after` (keep paging until it is
  null). The budget cursor resumes after the last fully scanned file —
  non-text and blob-pointer entries count as scanned, so runs of
  no-match files and leading runs of non-text attachments can neither
  livelock pagination nor silently strand text files beyond the cap; the
  defense-in-depth post-read guard (tree entry sizes that lied past the
  pre-read gate) also yields a resumable cursor page instead of a silent
  completion. Only a single file larger than the whole content budget —
  or a stop cursor that makes no progress between pages — still errors,
  because no progress is possible in those cases.
- MCP tool metadata: the search tool description now interpolates the
  actual listing-window cap (`SEARCH_MAX_TREE_FILES`) instead of a
  hardcoded "5000", and states the concurrent-push stability caveat —
  files added or renamed to a path sorting before the cursor are
  invisible to later pages, so pin `at` for a stable walk. The
  now-unreachable "too many files to search: " entry was removed from
  the stdio transport's public-error whitelist (the bail it matched was
  deleted with the old hard cap).

### Fixed

- Server: the blob-pointer body guard now covers the **auto-merge** write
  path, not just the fast path. The two paths are two producers of one
  contract, and only one of them refused a text body that parses as a
  pointer in its entirety — so a stale-base push committed exactly the
  shape the guard exists to refuse, and every other device's pull then
  404'd on a blob that was never uploaded and wedged at that commit.
  The judgment is now one shared helper both paths call.
- Plugin: a path whose percent-decode never settles is refused. The
  plugin and the server disagreed at the decode round budget: the server
  runs four rounds plus a final check (still mutating → `invalid_path`),
  while the plugin ran four rounds and then *accepted*. That let a
  four-round chain slip past the sibling-overwrite refusal and a
  five-plus-round chain be classified as syncable and pushed into a
  deterministic 400. Both sides now pin the round-by-round boundary in
  matching depth tables.
- Plugin: a file the server refuses deterministically (`invalid_path`,
  `invalid_text`, `path_excluded`, `wrong_file_kind`) no longer wedges the
  whole vault. Only 413 was isolated before, so such a file failed the
  pass before the pull step ran — leaving the vault neither pushable nor
  pullable, with no in-app way out. The file is now withheld by
  fingerprint and reported once, the rest of the batch still lands, and a
  manual retry clears the withholding.
- MCP: `expected_hashes` no longer works as a content oracle for hidden
  paths. It was the one path-taking tool that skipped the shared
  visibility producer, so it echoed the real sha256 of `.obsidian/*`-class
  files, used `actual=null` as an existence test and `actual=binary-pointer`
  as a type test — and dry-run reached it without consuming write quota.
  Hidden and absent paths now answer identically. Guard values must also
  be a 64-character sha256, so the literal `"null"` can no longer assert
  that a file does not exist.
- MCP: `link_graph` resolves link targets outside its `path_prefix`.
  `path_prefix` selects which files become nodes; it must not select where
  their links resolve. With a `kind` filter the two were the same
  expression, so a wiki page under the prefix citing a source page
  outside it was reported as a **broken link** — a false statement the
  calling agent is expected to act on, and the repair it implies destroys
  a correct link. The public docs already promised the fixed behaviour.
- Plugin: a pull re-reads each file immediately before writing or trashing
  it. The dirty verdict came from a scan snapshot taken before that file's
  download, hash or whole batch of round trips, so an edit landing in
  between was silently overwritten — or **trashed**, taking the user's
  only copy with it. All four disk-writing paths now share one re-read,
  which captures anything newer in a conflict sidecar instead.
- Plugin: the realtime (SSE) apply path now honours the local exclusion
  rules. It called the apply helpers directly, so a vault whose local
  excludes are narrower than the server's — keeping `.obsidian/plugins/**`
  out of sync on purpose — had those files trashed by a remote delete: a
  local exclusion silently overridden by the realtime stream. Pushes, pulls
  and events now share one predicate. (Entry added retroactively: the fix
  shipped in `9368fc1` before this changelog commit landed.)
- Plugin: a path the server refuses deterministically is now **reported**,
  not just withheld. The withholding mechanism shipped in the previous
  release without its reporting half, so a refused file disappeared from
  the vault under a green status with `lastSyncSuccessAt` advanced and no
  notice anywhere — worse than the wedged state it replaced. The user now
  gets one notice per path, and a pass carrying a refused file no longer
  claims a clean sync.
- Plugin: percent escapes with a malformed tail are folded the way the
  server folds them. `decodeURIComponent` is all-or-nothing, so a single
  malformed triplet made the plugin stop half-decoded and accept a name
  the server stores differently (`a%25zz.md` → `a%zz.md`), reopening the
  silent-overwrite shape the decode rules exist to close.
- Plugin: a file created (or deleted) after the pull's scan snapshot is no
  longer overwritten or lost. The recheck short-circuited when the scan
  had seen nothing, so a remote **add** could overwrite a brand-new local
  file that had never been pushed anywhere.
- Plugin: the migration flow lists files it could not carry over. A
  deterministically refused path made the migration finish and report
  "Migrated N files" while the new vault was silently missing it.
- MCP: `write_file`, `delete_file` and `write_files` now refuse hidden
  paths like every other tool, so an agent can no longer overwrite
  `.obsidian/app.json` and then be unable to read back what it wrote.
- API: commit details no longer list excluded paths. An admin who added
  `scratch/**` to the excludes could still read `scratch/<name>`, its
  change type and its old path from `/commits/:commit` — the names leaked
  even though the contents did not.
- MCP: `link_graph` fetches the full resolution tree only when a `kind`
  filter needs it, so the common `path_prefix`-without-`kind` call no
  longer pays for two tree walks.
- Plugin: a "Confirm empty-vault deletions" click that lands while a sync
  pass is already running is now honoured by a pass that starts *after*
  it. It used to survive into whatever pass ran next, which meant a
  whole-vault deletion nobody had confirmed for that moment — exactly what
  the breaker exists to prevent.
- Server: the scheduled metadata reconcile no longer stamps
  `last_sync_at`. It runs every six hours for every vault, so the admin
  dashboard's "synced today" count and the Active badge read as true for
  vaults no client had touched in a year. Reconcile repairs metadata; it
  is not a sync.
- Plugin empty-vault confirm: the accept button is now single-shot like
  the connect confirm modal's — it disables itself on the first click,
  so a double click cannot re-fire the confirmation. Arming was already
  idempotent and the sync coalesces, so this aligns the two modals'
  click behavior rather than fixing a double-run.
- Plugin commands: three commands still read the strings snapshot
  captured at plugin startup, so their text ignored a language change
  until reload — the show-status flash notice, the account-refresh
  success/failure notices (and its status-bar error line), and the
  empty-vault confirm modal (title, warning body, buttons and its
  not-configured notices). All command callbacks now read
  `plugin.text()` at invocation time, matching the rest of the file;
  command-palette names still register once at startup, as Obsidian
  requires, so a language change still needs a reload to re-name them.
- Plugin sync: folders emptied by a remote delete are now pruned. When a
  pulled deletion removes the last file under a path, the emptied parent
  folders used to linger on every client. The delete now walks the parent
  chain upward (stopping at the first non-empty folder) and trashes each
  emptied folder through the same "deleted files" preference as the file
  itself. Emptiness is read from the real filesystem, so a folder that
  still holds dot-entries like `.nomedia` is kept; dot-root chains and the
  config folder are never pruned; and a prune failure never fails the
  sync pass.
- Plugin startup: the sync engine start and vault watchers are deferred
  until the workspace layout is ready. Obsidian initializes community
  plugins before enumerating vault files, so a first pass started from
  onload() could observe an empty vault; deferring also stops the vault
  'create' event from firing for every existing file during boot.
  Unloading the plugin before the layout becomes ready now cancels the
  deferred startup — the workspace-owned onLayoutReady queue cannot be
  unregistered, so its queued callback bails out instead of reviving an
  engine on an unloaded plugin.
- Plugin confirm command: the confirmed empty-vault deletion override
  is now scoped to the whole sync pass. It used to be consumed by the
  first scan classification, so a push that hit a head-mismatch retry
  inside the same pass re-held the deletions while the pass still
  reported success — the user's confirmation was spent with no effect.
  Every classification in a pass now shares the pass-level decision;
  an empty-scan pass with nothing classifiable as a deletion no longer
  pins a perpetual "deletions held" status; and the confirm modal
  re-resolves the engine before arming so a replaced generation cannot
  receive a stale confirmation.
- Plugin sync engine: a vault scan that lists zero files against a
  populated sync index no longer broadcasts a whole-vault deletion.
  Cold-start caches, revoked storage permissions, or unmounted drives
  used to read as "the user deleted everything" and push N delete
  changes to every device. The deletions are now held and the pass ends
  in an error status; an explicit confirm is the only way through.
- Server storage: a corrupted object whose type no longer matches its
  tree entry again fails the tree listing loudly instead of being
  silently listed with a header-only size (corrupt repositories only;
  the old full-read path failed in find_blob).

### Performance

- Server storage: tree listings no longer materialize every blob's
  content. `list_tree` (and the tree maps built from it) now reads each
  blob's object header for its size and only loads the content of blobs
  at or under the pointer-sniff cap (512 B) to detect blob pointers;
  measured on a 5k-file repo (debug build, loose objects) the walk drops
  from ~580 ms to ~195 ms.
- MCP `search` with a `path_prefix`: the tree walk itself is now pruned
  to the prefix — subtrees that cannot contain it are never opened and
  blobs outside it never read an object header, so a narrow wiki layer
  no longer pays for listing the whole vault tree.
- MCP `link_graph` with a `path_prefix`: same pruned walk as `search` —
  the graph build previously post-filtered a full-vault `list_tree` by
  the prefix; now the walk itself is scoped to the subtree, so a
  narrow layer's link graph no longer pays for listing the whole tree.

## [1.9.0] - 2026-11-08

### Added

- Admin vault browser: Markdown files open in a sanitized preview with a
  source tab, collapsed YAML properties, read-only tasks, and locally served
  parsing assets. Images are explicit links; preview failures retain the source.
- Live upgrade progress in the admin panel: "Upgrade now" disables the
  button on submit and the dashboard polls the new
  `GET /admin/upgrade/status` endpoint every 2 seconds (self-scheduling
  timeout, survives the server restart mid-upgrade), showing the
  updater's current stage — pulling, recreating, health checks — and
  reloading on the terminal outcome. Polling also starts on page load
  when a request is pending or an upgrade is in progress. The status
  endpoint reports whether a marker awaits pickup plus the updater's
  last record (phase, from/target versions, reason, step).
- Upgrade progress steps: both updaters record a coarse `step`
  (`pull` / `recreate` / `health`) in `upgrade-status.json` while an
  upgrade is in progress, so the admin panel can show which stage is
  running instead of a bare "in progress"; terminal records carry no
  step, and the field is absent from older status files (parsed as
  empty).

### Fixed

- Admin file list and detail cards: restore header spacing, label owner and
  size without uppercasing names, wrap long paths, and give rendered documents
  readable typography with local scrolling for code and tables.
- Admin dashboard: the CPU card showed ~0% regardless of load — sysinfo
  derives `cpu_usage()` from the delta between two refreshes, and the
  metrics collector refreshed back-to-back (a microsecond window) with
  a fresh `System` per page load, so it never converged. The collector
  now sleeps the library's `MINIMUM_CPU_UPDATE_INTERVAL` between the
  two samples (it already runs on the blocking pool) (R14-M6).
- Admin panel: the language switcher on `/admin/login` and `/setup` no
  longer requires an admin session — its only audience is the logged-out
  visitor, and every click used to land as a bare 401 JSON with the
  language unchanged. Both route forms now set the whitelisted language
  cookie and redirect back (the language value stays whitelisted, the
  redirect target keeps passing the open-redirect guard; GET carries no
  CSRF scope) (R14-M5).
- Server: pushing a text note whose ENTIRE body parses as a PKV Sync
  blob-pointer JSON is now refused with 400 `invalid_text`. The store
  reads any pointer-shaped content back as a blob reference, but no
  blob was uploaded — every other device's pull then failed on the
  404 blob download and wedged at that commit until the source was
  edited. The guard reuses the read side's own judgment
  (`into_file_for_path`) and covers both the REST and MCP push
  entries (R14-M4).
- MCP `move_file`: the moved document's own Markdown self-links were
  rewritten against the OLD directory (the scan tree reports the file
  at its pre-move path), so moving `n/a.md` containing
  `[self](./a.md)` to `n/sub/a.md` produced `./sub/a.md` — a link the
  identity-preserving move itself had broken. The moved file's links
  are now planned from its final directory (R14-M9).
- Admin API: deleting an admin who had ever saved a runtime setting
  failed with a sticky 500 — `runtime_config.updated_by` is the schema's
  only `users` foreign key without an `ON DELETE` action, and the
  constraint tripped after the user's vaults were already gone. The
  delete flow now clears the attribution first (the same NULL the
  update-check seeding writes), so the deletion completes (R14-M8).
- Plugin scan filter: Windows-unsafe filename components (DOS device
  names like `aux.md`/`com1.md` with or without extensions, components
  containing a colon, trailing dots or spaces) are refused at scan
  time, mirroring the server's all-platform rule. Previously such files
  were pushed into a deterministic 400 `invalid_path` on every pass,
  wedging the whole vault's push stream (the same no-quarantine
  mechanism as the case-rename bug); they now simply stay local
  (R14-M3).
- Plugin scan filter: a local file whose name contains a literal
  percent-escape (`a%41.md`) is now refused for syncing. The server
  stores every pushed path at its fixed-point decode (`aA.md`), so the
  literal and a sibling spelled with the decoded name collapsed onto
  one server file with independent index keys — silent mutual overwrite
  without a conflict sidecar — and the pull re-delivered the file under
  the decoded name. Valid multibyte escapes (`%E6%96%87.md` → `文.md`)
  fold the same way and are refused too (supersedes the earlier
  accept-rule pinned by the invalid-UTF-8 twin test); a bare `%` with
  no hex digits is not an escape and still syncs (R14-M1).
- Plugin conflict resolution: "keep my deletion" on a delete-vs-remote-edit
  conflict now also removes the file copy the pull had re-delivered at
  the original path. The resolve handler looked the file up and
  discarded the result, so the copy survived with no index entry and the
  next scan pushed it back to the server — silently inverting the
  user's verdict (R14-M2).
- Admin panel: the upgrade progress widget treated a terminal
  `upgrade-status.json` record as final even while a fresh request was
  still waiting for the updater (the marker is only removed after the
  terminal record is written, and a new click recreates it instantly) —
  showing "done" and reloading every 2-second poll for the whole pickup
  window, or indefinitely on updater paths that keep the marker for
  retry. A pending request now outranks a terminal record unless the
  record covers it (same target, recorded after the request) (R14-M7).
- Server: a case-only rename (`todo.md` → `Todo.md`) sent as one push
  batch (delete + upsert — the shape every plugin scan produces, since
  Obsidian emits no rename events) was rejected as a case conflict,
  permanently wedging the whole vault's push stream with a 400. Both
  fold checks now exempt the old spelling when the same batch deletes
  it: the resulting tree holds a single spelling, the same
  hazard-removal reasoning the delete exemption already documented.
  Genuine two-spelling hazards are still rejected (R14-H2).
- Plugin realtime sync: a mixed SSE event (one push batch carrying an
  inline note plus a binary attachment, or notes over the inline budget)
  stranded every non-inline sibling permanently — the inline apply
  advanced the index head to the event's commit, and the fallback pull
  (a server-side tree diff where `since == head` returns nothing) could
  never reach the stratum below it. Inline applies and deletes now record
  per-file state WITHOUT advancing the head; the head advances once, at
  event level, only when the whole event applied, and a fallback pull
  runs from the event's parent so the tree diff re-delivers the full
  range (R14-H1).
- Docker updater: discover the running image via Compose canonical labels
  (`com.docker.compose.project`/`service`, `oneoff=False` first) instead of
  the default container-name shape — deployments that pin `container_name:`
  previously made the lookup fail, which aborted every upgrade with
  "cannot determine the running image"; the name-shape match remains as the
  last-resort fallback.

## [1.8.1] - 2026-11-07

### Fixed

- Plugin conflict sidecars: the name grammar had three hand-rolled
  parsers that disagreed (a sidecar one accepted, another refused to
  parse — invisible in the conflict UI), and the same-second collision
  nonce lived only in engine memory, so two sidecars from different
  commits in one second still overwrote each other across a plugin
  reload. Sidecar names now always carry an 8-char nonce (matching the
  server's grammar), parsing is a single producer, and legacy
  nonce-less sidecars stay visible.
- Docker updater path: "Upgrade now" silently did nothing after the
  first invocation. Docker has no file-appearance trigger, so the
  `restart: "no"` oneshot consumed at most one request and every later
  click was dropped. The updater container is now a resident poller
  (idle cost: one stat every `PKV_UPDATER_POLL` seconds, default 30),
  its exit codes separate idle/refused (0) from config errors (2) and
  failed-and-rolled-back (3), requests older than
  `PKV_UPDATER_MAX_AGE` seconds (default 1800) are refused as stale
  instead of applied, and every attempt is recorded in
  `data/upgrade-status.json` with the last outcome shown in the admin
  dashboard (applied / refused / failed) — a dropped click is now
  distinguishable from an applied one. The systemd updater script
  gains the same stale guard and outcome record; the admin hint (5
  languages) no longer presents the two paths as equivalent one-click
  options.

## [1.8.0] - 2026-11-06

### Added

- MCP `edit_file`: anchored edits (heading subtree, block id, or ordered
  literal text) behind the same dry-run/CAS/hash-guard pipeline as the
  other write tools, with `anchor_not_found`/`anchor_ambiguous` errors.
- MCP `backlinks`: bounded inbound-link context (line numbers, snippets,
  raw link text, optional alias) with `truncated`/`total`/scan-integrity
  reporting.
- `read_file` accepts `detail: "concise"` (sha256 + 8 KiB head) and
  `list_files` accepts `limit`; both disclose clipping explicitly.
- `move_file` now rewrites every inbound link in the same commit
  (identity-preserving, auto content-hash guards, `links_updated`
  report); `rewrite_links: false` selects the previous raw move.

### Changed

- `move_file` defaults to rewriting inbound links; pass
  `rewrite_links: false` for the pre-1.8.0 raw move. Case-only renames
  (`Old.md` → `old.md`, NFC → NFD) are now rejected at the entry on
  every path, dry or real.
- MCP tool-business failures (validation, not-found, hash guards,
  session scoping) now answer as `isError: true` results carrying the
  public prefixed message, which models can self-correct from; unknown
  tools return `-32602` instead of `-32000`. Authentication and
  protocol errors keep their JSON-RPC envelopes.
- `link_graph` responses add `scan_complete`/`incomplete_reasons`
  (omitted when the scan completed) so an incomplete scan can no longer
  read as a complete graph; the previous fields are unchanged.
- Links inside math (`$…$`, `$$…$$`), HTML elements, and unsupported
  frontmatter shapes are no longer parsed, reported, or rewritten —
  hosts the scanner cannot prove closed mark the scan incomplete
  instead of guessing.
- `read_file` full responses above 64 MiB are refused (previously the
  text path had no ceiling; binary already had one).

### Fixed
- Backlink snippets were clamped through an expression that always
  collapsed to the line start (and could panic mid-UTF-8 character);
  snippets now center on the link within the requested window, cut only
  at character boundaries. A rewrite whose link could not be safely
  re-encoded now refuses the whole move instead of silently leaving the
  inbound link stale, and rewrite-move dry runs enforce the same batch
  shape budget as the real call.

- A percent escape that decodes into bytes which are not valid UTF-8
  (`a%FFb.md`) was accepted by the plugin but renamed by the server to
  `a\uFFFDb.md` (lossy replacement) — the same file then existed under
  two names on the two ends and never converged. Both ends now refuse
  such paths (server: `InvalidUtf8Escape`; plugin: excluded at scan
  time), while literal lone `%` names (`100%.md`) stay ordinary.
- MCP `read_file` text responses had no size ceiling (binary responses
  were capped at 64 MiB): a large `max_file_size` let one read expand
  its content twice — as `structuredContent` and its text mirror — into
  an unbounded wire response. Text reads are now capped like binary,
  and every successful tool result is envelope-checked at 1 MiB before
  serialization (`mcp_response_too_large`).
- The plugin's remote-delete apply had a snapshot→trash race: a user
  edit landing in that window was destroyed by the trash while the
  conflict sidecar only held the pre-edit bytes. The delete now
  re-snapshots before trashing (mirroring the inline-text recheck); a
  changed hash skips the trash so the edit survives for the next pull.
- Two remote conflicts for the same note landing inside the same second
  (from different commits) wrote to the same second-stamped conflict
  sidecar path — the second write silently overwrote the first sidecar's
  content. Same-path collisions within one pass now append a short nonce.
- MCP: hostile link-syntax floods (`[[`, `[`, backtick runs) no longer
  make document scans quadratic — one crafted file could stall every
  scan-path tool (`backlinks`, `move_file` rewrites, `edit_file`) for
  minutes. Scan work is now budgeted and degrades honestly with a
  `search_budget` incomplete-scan reason instead of burning CPU.
- MCP: `move_file` with the default empty `parent_commit` now resolves
  the current head and succeeds (previously it failed before scanning);
  all reads, the rewrite scan, and the commit pin the same commit, and
  the rewrite plan carries each file's scanned content so a concurrent
  edit can never receive byte-offset patches planned against older
  bytes.

### Performance

- MCP: case-fold comparison keys take an ASCII fast path (identical
  results for ASCII paths; full NFD pipeline unchanged for non-ASCII),
  backlink line resolution is single-pass, literal-only `edit_file`
  skips the span scan, and heading anchor host probes are logarithmic.

## [1.7.4] - 2026-11-04

- The sync-now button's refresh icon was keyed off a display-text
  comparison against the current locale's label — any wording change
  (or a second button sharing the label) silently dropped the icon.
  The icon is now an explicit render-time parameter.
- A panicking periodic-cleanup run permanently wedged the cleanup latch:
  the fire-and-forget tick never reached its reset on the unwind path,
  so every later tick skipped and cleanup stopped silently — worse than
  the pre-fix loop, which at least logged the panic. The latch reset is
  RAII now (released on every exit path, including panics), and the
  unwind path logs a specific marker so a panicking cleanup stays
  observable.
- A local file whose name contains a percent-escaped path separator
  (`a%2Fb.md`) was scanned and pushed by the plugin even though the
  server rejects that wire shape (it decodes to a different tree,
  `a/b.md`) — the user saw an opaque sync failure with no pointer at
  the file. The plugin now refuses such paths at scan time with the
  same rule as the server (each decode round re-checked, so
  `%252F`-style re-encodings are caught too; unicode escapes are
  unaffected), and the deletion classifier consults the same rule so an
  index entry written by an older version is never misread as a local
  delete — the file simply stays out of the sync conversation instead
  of a delete being emitted for a file the user still has.
- The "sync keeps failing on the same error" notice fired even when a
  success sat between the failures: the streak counter never reset, so
  fail → succeed → same-fail still notified, and a manual sync neither
  counted toward nor cleared the streak. Success (timer or manual) now
  resets the streak; the notice means consecutive failures.

- Self-service password change did not invalidate the MCP token cache:
  `change_password` hand-wrote its UPDATEs, bypassing the repository
  methods that bump `users.auth_epoch` and `tokens.validity_epoch` — the
  two keys the MCP validity cache checks. Other devices' tokens, already
  revoked in the database, kept authenticating MCP sessions for up to 5s
  after the change. The transaction now bumps both epochs on commit.
- The periodic cleanup loop awaited its per-tick task, so one cleanup
  run that never returned (a stuck git gc on pathological I/O) froze
  every later tick with no signal — the exact failure the R8 rework
  claimed to prevent. The tick is now detached; a still-running previous
  run makes the next tick skip loudly instead of the loop dying. The
  same batch bounds the vault push-lock waits in rollback and vault
  deletion (previously unbounded, hanging those HTTP requests forever).
- REST read endpoints (file read, commits, file history, diff) answered
  path-visibility from the TARGET vault's configuration before checking
  ownership: a request for another user's vault id revealed whether a
  guessed path was inside that vault's allowlist ("file not found") or
  not ("vault not found"), and a stranger's broken glob config surfaced
  as `vault_settings_invalid`. Ownership is now checked inside the
  shared visibility helper before any vault settings load — REST and MCP
  use the same order.
- A server update manifest that offered a NEWER version but could not
  serve it verifiably (off-origin asset URLs, missing digests) made the
  in-app check report "already up to date" forever — the server-side
  twin of the GitHub-source defect fixed in 1.7.3. Broken manifests now
  fail the check with the offending asset named; only "not newer"
  answers "no update".
- The second settings-write path (`lastSyncSuccessAt`,
  `lastUpdateCheckAt`) had no failure handling: one failed timestamp
  write turned a successful sync pass into an error status (the engine
  awaits the bookkeeping call right after reporting success) or was
  misreported as an update-check failure. It now has the same contract
  as the main save (localized notice, connection-fenced) and
  bookkeeping failures no longer fail the pass.
- One permanently unreadable local file (exclusive lock, foreign 0600)
  failed every scheduled sync with only a red status bar and no pointer
  at the blocking file. Scheduled passes now count consecutive identical
  failures and raise one localized notice on the second occurrence; a
  different error re-arms the notice. The fail-the-pass semantics are
  deliberately unchanged.
- Server path normalization percent-decoded before splitting, so a
  literal filename like `a%2Fb.md` was stored as the two-level path
  `a/b.md` — a different tree than the client's vault, causing
  permanent conflict noise or path conflicts. Escapes may encode
  characters, never structure: percent-encoded separators (`%2F`,
  `%5C`, and their re-encoded forms) are rejected on both sides of the
  wire.
- `write_files` (MCP) enforced per-file size limits but no batch budget:
  a 100-file batch of near-limit writes was legal by the tool's own
  rules and buffered whole before any content check ran. The batch's
  total write bytes now get one `max_file_size` budget with a public
  "split the batch" error.

- A half-typed connection-field draft could permanently overwrite the
  saved credentials: blurring the server URL or deployment key field ran
  a settings save that persisted the drafted value into the auth store —
  the only persistence layer for connection fields, and what the plugin
  restores on the next launch. Selecting all in the deployment key box,
  typing one character and clicking elsewhere replaced `k_xxx` with `k`
  for good. Auth persistence now writes the committed connection
  identity; a draft becomes real only through the Connect button.
- The GitHub update-check source folded HTTP failures into "no update":
  GitHub API 403 (the unauthenticated 60 req/h per-IP rate limit —
  realistic behind NAT), 5xx responses and moved repositories all
  reported "PKV Sync plugin is up to date" while a newer release could
  exist. Only a 404 (the repository has no releases) still means "no
  update"; every other HTTP failure is now surfaced as a check error.
- A settings-write failure (disk full, permissions) escaped as an
  unhandled rejection from every fire-and-forget settings save — the
  language toggle, theme picker, timezone select and connection-field
  blur left memory settings changed, disk unwritten and no notice.
  Failed saves now show a localized message with the underlying reason
  and still rethrow to awaited callers.
- Any settings save could flip the status bar from error/offline back to
  "connected": the bar's update path ignored the engine's last reported
  state, so the 24h update check writing `lastUpdateCheckAt` masked a
  sync failure until the next pass re-reported it. The engine's status
  now owns the bar; update() only fills in before the engine speaks, and
  engine teardown forgets it.
- The manual-sync retry of oversize-cooled files could be silently
  deferred: issuing it while a sync pass was already past its batch
  setup coalesced onto that pass, whose cooldown state was fixed — the
  notice said "PKV Sync complete" while the learned 413 cooldowns
  stayed. A manual retry now also clears the cooldowns mid-flight, so
  the coalesced pass itself retries the cooled files.
- One permanently held vault push lock could freeze every scheduled
  server cleanup forever, with no log line saying cleanup stopped: both
  the metadata-reconcile and git-gc sweeps acquired the lock without a
  bound and ran inline in the timer task. Both now skip that vault after
  a bounded wait (warned), and each cleanup tick runs in its own task so
  a hung run cannot kill the loop.
- The blob GC could delete a file that a concurrently finishing push was
  about to reference: it decided deletions from a protected-set snapshot
  taken before scanning, so a push whose upload row had just expired
  could commit a pointer to a blob the GC then reclaimed. The GC now
  re-checks upload rows and blob references for each hash immediately
  before deleting it.
- Release publishing no longer silently skips unmatched artifact paths:
  the publish step enables `fail_on_unmatched_files`, so a renamed
  binary or plugin asset fails the release instead of shipping a release
  whose checksums reference files that were never attached.

### Changed

- The conflict-resolution modal classifies files as text using the same
  effective extension set as the sync engine (server-configured with the
  default fallback) instead of a private hardcoded 17-extension list
  that could disagree with the engine about the same file.
- Internal redundancy cleanup (behavior-preserving, no other
  user-visible change): one token-liveness producer replaces four
  implementations and four dead repository methods were removed; one
  bounded push-lock acquisition replaces five hand-rolled preambles
  (and a duplicated test/production timeout constant); the
  chunked-delete shared-bind constant, the plugin's text-path
  predicate, its push-changes constant and the connection-field
  enumeration each collapsed to a single definition (intentional
  field subsets now documented); test-fixture constructors
  (FileChange::upsert_text) replaced ~190 literal spellings across the
  server tree.

## [1.7.3] - 2026-11-02

### Security

- Resolved Dependabot alerts #35-38: `rustls` 0.23.45 → 0.23.46, the single
  patch release covering all four advisories — RUSTSEC-2026-0346 /
  GHSA-c8m5-c952-6cm4 (moderate, session Debug formatting could expose TLS
  master secrets/resumption PSKs; not reachable here — requires a custom
  ClientSessionStore that debug-prints sessions, this repo uses reqwest
  defaults), RUSTSEC-2026-0349 / GHSA-w44r-93j7-qv28 (low, ServerHello
  poisons the per-name key-exchange record; nominally client-reachable via
  reqwest but requires a MITM plus hybrid key-exchange context — hygiene
  fix), RUSTSEC-2026-0348 / GHSA-h2v8-394m-p7vv (low, Brotli certificate
  decompression could allocate up to 1 GiB pre-auth; not reachable — the
  non-default `brotli` feature is off), and RUSTSEC-2026-0347 /
  GHSA-vp88-798v-h67f (low, ECH rejection could expose buffered application
  data; not reachable — `EchMode::Enable` is not used). Lockfile-only bump;
  no other crates move.

- The plugin's built-in update check always reported "PKV Sync plugin is up
  to date" when the update source was GitHub. The client queried the main
  repository's latest release, whose assets are the plugin zip and server
  binaries — never the individual `main.js`/`manifest.json` files the
  self-updater requires, with no sha256 digests anywhere in the notes — so
  every check silently collapsed to "no update". The GitHub source now
  queries the plugin mirror repository (`cyberkurry/pkv-sync-plugin`), whose
  releases carry the three individual assets; releases that are newer than
  the running plugin but cannot serve a verified self-update (missing
  assets or missing digests) now surface an error instead of "up to date",
  and the server source falls back to GitHub only when the manifest
  endpoint is genuinely absent (404/405/501) rather than on any failure.
- Editing the server URL or deployment key in the settings tab applied the
  full connection switch on every keystroke: the sync engine was torn down,
  all timers cleared, and the half-typed value persisted to disk — leaving
  the vault silently unsynced with no recovery path unless the user clicked
  Connect. Keystrokes now stage an in-memory draft only; the field's
  change/blur event and the Connect button perform the real commit.
- Five settings-tab API calls (account details, allowlist save, delete
  vault, create vault) bypassed the connection fencing introduced for the
  explicit connect flows: a response or late click arriving after a server
  switch could render the old server's data into the new connection's panel
  — or create a vault on the old server and select it. All five now capture
  the connection before the request and verify it before applying results.
- The "will retry in Ns" message on a rejected push was computed when the
  error was constructed, so by the time the user saw it the countdown could
  be stale or already expired. The message is now computed when read.
- The opt-in Docker self-updater profile never upgraded the deployment and
  instead created a broken duplicate stack: it invoked compose against its own
  container's view of the repo, so the project name resolved to `compose`
  (creating `compose-pkv-sync-1` rather than reconfiguring the running
  service) and every relative bind resolved under `/compose`, where the
  daemon helpfully created `config.toml` as an empty directory the duplicate
  then crash-looped on. The deployment's coordinates are now passed in: the
  compose project is pinned, `PKV_HOST_DIR` (a required variable set to the
  deployment directory's absolute path) anchors the binds, and the base
  compose interpolates the same variable with a `.` default so plain
  `docker compose up -d` is unchanged.
- The updater's rollback re-pinned `latest` instead of the running version:
  `PKV_SYNC_TAG` was never passed to the updater container, so a failed
  upgrade to X could "roll back" to `latest` == X. The rollback target is
  now the image the service is running, captured before anything changes
  it; the image lookup also matches the exact `<project>-<service>-<n>`
  container name — the old substring filter matched the socket proxy first
  and silently disabled the downgrade guard (and `v`-prefixed tags now
  parse too).
- The upgrade request marker could never be cleared: the updater deleted it
  from a read-only data mount (`rm: Read-only file system`), so the request
  re-fired on every updater start — including after a successful upgrade.
  The data mount is now writable and the updater carries `DAC_OVERRIDE`
  (the marker is owned by the server's uid, not root).
- The updater's health check used `curl`, which the `docker:*-cli` image
  does not ship — every health check exited 127 and every upgrade was
  rolled back, even when the new version was perfectly healthy. It now
  uses the busybox `wget` that image does ship. (Found in the end-to-end
  verification pass; earlier reports died at port binding before reaching
  this line.)
- `tecnativa/docker-socket-proxy` was pinned as `0.4.2`, a tag that does
  not exist (the repository only publishes `v`-prefixed tags), so the
  updater profile failed to start with `failed to resolve reference`. Both
  the updater and Traefik overlays now pin `v0.4.2`.

### Changed

- Release publishing now attaches the individual plugin files
  (`main.js`, `manifest.json`, `styles.css`) to the main repository's GitHub
  release and embeds their sha256 digests in the release notes; the plugin
  mirror release notes carry the same digest block. This is the shape the
  in-app updater consumes, and `SHA256SUMS` now covers the individually
  downloadable plugin files.

## [1.7.2] - 2026-11-01

### Changed

- All five migration guides now describe byte-sized batches, cancellation, final
  local-state saving and recovery, including retained partial remote imports.

- Connection storage failures now show localized save, recovery or apply
  messages with the original cause instead of internal `data_commit_*` codes.
  Failures that pause sync emit one warning and preserve the recovery barrier.
- Sync recovery from account refresh, connect or login now checks the accepted
  connection inside the publication queue. An older operation cannot start a
  new server's engine when a connection switch was queued during its save.
- A file rejected with a single-file `413` stays out of mixed batches during
  its five-minute cooldown, even if another file becomes pending. Manual
  probing still retries it without bypassing the server's hard limit.
- Explicit connections again show first-run setup, invalid deployment-key and
  network errors. Background config refreshes keep the last valid config, and
  responses from an old or superseded connection remain silent.
- Migration no longer reports completion if engine recovery fails or another
  selection supersedes it. The modal shows the recovery or scope error while
  preserving any vault selection and index already committed successfully.
- Refreshing account info now resumes sync when the server fills in a user ID
  or corrects the username, while preserving migration and storage-recovery
  pauses. Previously the identity update stopped the engine without restarting it.
- Pushes are now batched by serialized JSON byte size as well as change count.
  A sync with 722 text changes used to be sent as one ~2.4 MB request that the
  server rejected with `413` on every attempt, so the vault never synced. The
  plugin now targets 1 MiB per request, keeps the server's 2 MiB inline limit
  as a hard ceiling, and splits a rejected batch in half (recursively, bounded
  by a per-run failure budget) until each part is accepted. Successful
  sub-batches are acknowledged individually — their index entries and the
  advanced head are persisted before the next request starts — so a later
  failure never re-sends an accepted prefix.
- A file whose own request is still too large is reported by path and left
  unsynced instead of silently skipping it and advancing the global pull
  cursor. A server `Retry-After` on `413` defers the run instead of splitting,
  and a rejected single file enters a five-minute cooldown that a manual sync
  clears.
- `GET /api/config` now advertises `push_limits` (`max_json_bytes`,
  `max_changes`), and the push route declares its 2 MiB body limit explicitly.
  Clients fall back to the legacy 2 MiB / 1,000-change values when the field is
  missing, so older servers keep working. The OpenAPI contract documents the
  new field and the `413` response, including the caveat that a reverse proxy
  may enforce a smaller limit with a non-JSON body.
- Migration from Obsidian Sync now stops at every async boundary once the modal
  is cancelled or the connection/selected vault changes, instead of finishing
  the remaining uploads and then asking whether it was cancelled. The final
  step commits the new selection and the migrated index as ONE queued record;
  a rejected write is rolled back and verified by reading the record back, and
  a write whose outcome cannot be confirmed pauses sync behind a persistence
  barrier instead of continuing on unknown disk state. The modal marks that
  save phase as not cancellable and stops rendering after it is dismissed.
- A delayed `GET /api/config` answer can no longer overwrite a newer server's
  capabilities, debounce, text extensions or push limits: every answer is
  checked against the connection it was requested for, so switching servers (or
  rotating a token/deployment key) while a request is in flight drops the stale
  result — including a stale failure, which must not clear the new scope's
  last-known-good config. All connection, account and vault writes now go
  through one gated entry (`setConnectionPatch` / `setSelectedVault`), so a
  check-then-assign pair can no longer be interleaved by another change.

## [1.7.1] - 2026-10-31

### Fixed

- Published Docker images now provide both `1.7.1` and `v1.7.1` tags, matching
  the version pinned by the Compose examples and MCP Registry entry. Previous
  releases published only the `v`-prefixed tag, so the unprefixed image in those
  configurations returned `manifest unknown`. Release images also carry the
  MCP server ownership label, matching the development Dockerfile.
- Admin activity device/agent and tool text filters could not be submitted with
  JavaScript enabled: the only submit button was inside `noscript`, and the two
  text fields prevented implicit Enter submission. The Apply button is now
  always available, so clicking it or pressing Enter submits all active filters.
- The official Docker images (both the CI multi-stage `Dockerfile` and the
  release-binary `Dockerfile.release`) installed only `ca-certificates` and
  `curl` in the runtime layer. The server disables the Git smart HTTP
  endpoints and gc/reflog pruning whenever the `git` binary is missing from
  `PATH` — regardless of the `enable_git_smart_http` toggle — so on Docker
  every clone/fetch returned `503 git_unavailable` even with the feature
  enabled. Both runtime images now install `git`; a regression test pins
  the package list, and integration tests cover the missing-binary
  degradation path (503 `git_unavailable`, `/api/config` capability
  `git_smart_http: false`).
- `npm audit --audit-level=moderate` (a CI gate) failed on newly published
  advisories against build-only devDependencies with no code change:
  `@vitest/mocker`/`vitest` 4.1.11 (moderate, code injection via manual mock
  registration) and `vite` 8.0.16 (high, `launch-editor` argument escaping).
  Bumped `vitest`/`@vitest/coverage-v8` to `^4.1.12` and let `npm audit fix`
  take `vite` to 8.3.5 within the existing range; plugin tests (438),
  `tsc --noEmit`, and the production build are green, `npm audit` now exits 0.
- That dependency bump was prepared on a machine whose npm pulls from a
  cloud-internal mirror, so 58 newly written `resolved` URLs in
  `plugin/package-lock.json` pointed at `mirrors.tencentyun.com` — a host
  that only resolves inside that cloud. `npm ci` in CI (and the Docker
  plugin-builder stage) died with `ENOTFOUND` on both jobs. All 58 URLs are
  rewritten back to `https://registry.npmjs.org`; verified with a clean
  `rm -rf node_modules && npm ci`, `npm audit` (0), vitest 438/438,
  `tsc --noEmit`, and a production build.
- The blob existence check probed the store serially, paying one round trip
  per hash; over a network-mounted blob directory that multiplied the
  latency by the batch size. Probes now run with bounded concurrency (32 at
  a time) while the response keeps the request's order.
- A burst of stale events after an SSE reconnect (the server replays up to
  64 of them) each triggered its own full sync — a vault scan plus an HTTP
  pull per event — even though one convergence covers the whole burst. The
  engine now remembers the position the last convergence reached and skips
  further syncs until the head moves, so the burst costs one sync.
- The blob upload check trusted the metadata database alone: when the
  blob directory was restored without its rows (or a blob file was removed
  by hand), the server told the client "nothing missing", so the client
  never re-uploaded and every push retried the same batch forever on
  `missing_blob`. A blob now counts as available only when the vault's
  records and the store agree.
- An auto-merge batch whose changes all resolved to no-ops returned without
  recording the idempotency entry or the activity trail, so a retrying
  client was reprocessed as a brand-new push. No-op batches now record both.
- Conflict sidecars created without a device name were named after the
  account's login username, which then synced to every device in the vault.
  They fall back to the neutral `device` token instead.
- Poll/debounce-triggered sync passes are fire-and-forget, but their
  rejections were never consumed: every timer tick while offline produced
  an unhandled promise rejection (the failure was already shown in the
  status bar). All timer kicks now share one helper that swallows the
  rejection.
- The mirrored text-extension set was compared by string, so a server that
  merely reordered the array triggered an engine rebuild on every config
  fetch; it is now compared as a set. The plugin also re-reads the server
  config every tenth poll tick, so a long-running session notices a
  server-side extension change instead of waiting for a reload.
- A rebuild-forbidden settings save (the migration path) still let the
  config mirror trigger a rebuild: during a migration the new vault id is
  saved BEFORE the migrated index, so a mirror-triggered rebuild could
  start an engine on the new vault with the old empty index and re-push
  everything. The mirror now honours the caller's rebuild permission.
- The realtime stream's reconnect backoff reset as soon as the server
  accepted the connection, so a server that accepts and immediately closes
  produced a permanent ~1 Hz reconnect storm; backoff now resets only when
  the stream actually delivers data. A 401/403 (revoked or expired token)
  used to be retried as a generic transient error every 30 seconds forever;
  it now stops the stream and reports that realtime sync was stopped by an
  authentication failure (polling keeps the vault syncing).
- The SSE resume-position probe ran its git lookup inline on a tokio
  worker thread on the REST path (the MCP path already used the blocking
  pool), so a cold-cache lookup stalled request processing. Both streams
  now share one async probe that runs the lookup on the blocking pool;
  behavior is unchanged (unlocatable/malformed positions still mean
  `lagged`).
- The case-fold guard (which rejects two names that a case-insensitive
  client would collapse onto one file) missed canonically equivalent
  spellings: `café.md` in NFC and NFD are two git entries but one file on
  APFS, so the phantom-delete hazard stayed open for non-ASCII names. The
  comparison key is now NFD-normalized before case folding; the guard also
  keeps catching non-ASCII case pairs (`Ä`/`ä`) that a pure ASCII fold
  would have stopped seeing.
- A pull that failed on one file (a blob whose bytes do not match, a disk
  error) was retried from the same base, and every retry re-wrote the
  delete-vs-modify conflict copy under a fresh timestamp — an unbounded
  pile of identical `.conflict-*` copies of the same remote content. The
  engine now remembers the copies it wrote this session and reuses them
  while they still exist, so a retry is idempotent without hiding a new
  conflict later.
- A conflict copy the filesystem refuses to write (sidecar name over the
  path limit, read-only directory) failed the entire pull on every attempt,
  leaving the sync head stuck with no way out. That failure now surfaces as
  a notice and the delete-vs-modify verdict is still accepted — nothing
  local is at stake (the file was already deleted) and the remote content
  remains in the server history.
- The generated-conflict-sidecar detector matched any name containing
  `.conflict-` followed by four digits, so ordinary user files such as
  `report.conflict-2024.md` were treated as server-generated conflict copies
  and bypassed administrator exclude globs on every read surface. Detection
  now requires the full generated grammar (date, time, device token and
  optional extension) that both the server and the plugin emit.
- A replayed SSE event older than the local sync position could overwrite
  newer content and roll the sync head BACK: after a reconnect whose resume
  point predated a poll that had already synced past it, the replay was
  applied inline because the dirty check only compares hashes (which still
  matched), and the index accepted whatever commit it was handed. Events now
  apply inline only when they extend the current position exactly; anything
  else converges through a sync, so a stale replay can neither clobber newer
  content nor regress the head.
- The `.obsidian` sync allowlist editor could wipe the server-side
  allowlist: the save button was clickable before the current value
  finished loading, and a failed load left the textarea empty — clicking
  save then sent the empty list as a full replacement while the UI reported
  success. Saving is now blocked until the current value arrives, a failed
  load turns the button into an explicit retry, and a late load can no
  longer overwrite what the user typed.
- Closing the migration dialog while it was running did not cancel it: the
  vault switch, index save, and "migrated N files" notice all fired after
  the user walked away. A close mid-run now suppresses the completion path
  — no vault switch, no success notice; the engine is rebuilt so the
  session stays functional.
- The "Update now" button stayed permanently disabled after a failed update
  (offline, checksum mismatch): the failure path rethrew and skipped the
  re-enable, leaving the banner advertising an update the button could not
  deliver. The button state now resets from the current update
  availability, so retry works.
- The conflict list and the file-menu resolve entry silently rendered
  nothing when a conflict sidecar vanished between listing and reading.
  Both surfaces now show the error with a retry instead of a bare title or
  a no-op menu click.
- The conflict-resolution dialog reported read failures (sidecar already
  resolved, IO error) as "binary file" while still offering the destructive
  accept buttons. A read failure now shows the actual reason with a retry
  and no accept actions — the user sees the contents before deciding
  anything.
- The push file-kind gate was one-way: text content targeting a path
  outside the server's configured text extensions (`data.csv`, `script.sh`,
  `README`, `Makefile`) was rejected with `wrong_file_kind`, while blob
  uploads silently flipped configured text paths to binary pointer storage.
  Text content now proves its own kind (valid UTF-8) and is accepted on any
  path; a blob upload targeting a configured text path is rejected instead.
  The plugin also mirrors `supported_text_extensions` from the server on
  every config fetch, so a server-side extension change no longer leaves
  stale clients re-sending a rejected batch forever.
- Pushing a path whose name case-folds onto a different existing entry in
  the same directory (for example `todo.md` against an existing `Todo.md`)
  was accepted by the case-sensitive git store but collapses onto one file
  on case-insensitive clients (macOS, Windows): the sync index then tracked
  a spelling that did not exist on disk, read it as deleted, and the re-sent
  delete destroyed the other device's file vault-wide. Upserts that would
  create such a pair — against the tree or within one batch — are now
  rejected with `path_conflict`; deleting either side remains the supported
  remedy.
- `pull` counted the 50k-entry budget against the raw git trees before the
  exclusion filter, so a vault holding more than 50k hidden entries (admin
  added excludes, hidden paths that lost their allowlist) failed every pull
  with 413 forever — even when only a handful of files were visible — and
  no API could clear the state. The budget now counts only the entries the
  response can carry.
- `pull` with an unresolvable `since` (commit pruned from history, plugin
  state restored from another server, hand-written API call) failed with a
  500 that clients retry forever. An unknown base is now answered like a
  first sync: the full tree with `from: null`, so the client converges.
- Vault-wide data loss when a device's deletion was rejected by the server
  (delete-vs-modify): the client kept the path in its sync index after the
  rejection, so its next pass re-classified the missing file as a fresh
  local delete and re-sent it — the server's fast path (`if_match` equals
  head) then deleted the file unconditionally, destroying the other
  device's committed edit on every device. The rejected-delete verdict is
  now accepted: the remote content is preserved in a `.conflict-*` sidecar
  and the path leaves the index with the head advance, so the deletion is
  never re-litigated.
- REST SSE reconnects with an unlocatable `Last-Event-ID` (history the
  server no longer has — GC'd, rolled back, or state imported from another
  server) silently replayed nothing and continued the live stream, letting
  the client advance its head over commits it never applied; a later edit
  then overwrote the missed remote changes. The REST stream now runs the
  same existence probe the MCP stream already has: an unlocatable or
  malformed resume position emits `lagged`, forcing a full resync.
- The conflict-resolution dialog's "Keep local" destroyed the user's local
  edit and "Accept remote" republished the local draft to every device:
  the dialog assumed the conflict sidecar always held the remote version,
  but in the common dirty-vs-remote shape the sidecar holds the LOCAL
  draft (the disk keeps the remote). Actions and column headers are now
  derived from the sidecar's actual role, which is encoded in its
  generated name, and both "keep local" shapes preserve the user's data.
- The sync engine's SSE subscription leaked one server connection on every
  settings save, login/logout, and vault switch (rebuild aborted the
  engine but never stopped its event stream); after 16 rebuilds the
  per-user SSE cap silently demoted sync to polling until restart.
  Rebuild and invalidate now share one teardown sequence.
- A failed migration to PKV Sync left the sync engine permanently null for
  the session: the status bar still showed "connected" while every file
  change silently no-oped. The engine is now rebuilt on the failure path.
- MCP `delete_file` with `dry_run` reported the change as an `upsert`. The
  dry-run answer for single-change tools was built separately from the batch
  path and hardcoded the change kind, so an agent asking "what would this
  delete do" was told "it would write the file" — the preview lied about the
  one thing it exists to preview. Both paths now derive the report from the
  same `PushChange` mapping, so the divergence is structurally impossible.
- MCP `search` silently returned an empty result when a `frontmatter` filter
  used an unsupported value (`false`, a number, `null`, an array, an
  object): every file was dropped with no error, which reads as "no page
  matches". The filter is now validated at the entry of every call and
  rejects those values with `invalid_path`, naming the key and the value.
  The first fix validated inside the per-file loop, so a vault with nothing
  scannable under the given prefix — binary-only, or a prefix that excludes
  every text file — still returned an empty result without the check ever
  running; that path is closed and pinned by a regression test.


### Changed

- `restore --force` now refuses to clear a non-empty directory that does
  not look like a PKV Sync data directory (no `metadata.db`/`vaults`/`blobs`
  artifacts). One mistyped `--data-dir` can no longer wipe an unrelated
  directory such as `$HOME`; restoring over a real data dir still works.
- MCP JSON-RPC `decorate_result` no longer panics if a tool ever returns a
  non-object result; such results pass through undecorated instead of
  killing the request thread.

## [1.7.0] - 2026-10-15

### Added

- `mcp/server.json` describes the server for the MCP Registry (OCI package on
  `ghcr.io`, stdio transport, `PKV_TOKEN`/`PKV_VAULT_ID` configuration). The
  public-doc check now fails when its version, image tag or namespace drifts
  from the release, so a stale entry cannot be published or point at a tag
  that was never built.

- `pkvsyncd mcp` accepts `PKV_VAULT_ID` when `--vault` is omitted, so an MCP
  client can configure the vault through the environment the way it already
  configures the token through `PKV_TOKEN` (an empty value counts as unset).
  This is what the MCP Registry entry for this server relies on.

- Admin activity: MCP writes are now attributable. Each `mcp_write` /
  `mcp_delete` row records the tool that made the change alongside the
  token's device name (the agent), the activity page shows the tool next to
  the device, and the list can be filtered by `?agent=` (exact device name)
  and `?tool=` (escaped `LIKE` on the details JSON, so `%`/`_` cannot widen
  the match). The action dropdown gains the MCP actions, and rows written
  before this change render exactly as they did.

- MCP write tools gain two guards for agent-driven edits: `dry_run` returns
  what the call would write (`would_write`, with `rename` expressed as one
  entry) without committing, recording activity or consuming the 60/min
  write quota, and `expected_hashes` refuses a batch whose file changed since
  the caller read it (`content_diverged` names the path with the expected and
  actual hashes). `read_file` now returns the `sha256` that guard wants, so a
  caller never has to re-encode the payload to compute it. The `deletes`
  field keeps its `Vec<String>` shape — the guard is an additive top-level
  map, so existing clients are unaffected.

- MCP `stale_pages`: the mechanical half of wiki lint. Each wiki page
  declares `sources:` and the `source_commit` it was last reconciled
  against (see the LLM-wiki howto); the tool diffs that anchor against the
  vault head and reports changed, removed and renamed sources per page, so
  an agent can rewrite the pages whose evidence moved instead of guessing
  which ones went stale. Design notes: it reports git tree facts and never
  judges whether a claim is wrong; a source the server cannot check
  (excluded, hidden, or nonexistent) comes back as `unresolved_sources`
  rather than being dropped; a page with no anchor is listed under
  `missing_source_commit` instead of being measured against a guess; and a
  page whose listing was clipped at the diff entry cap is reported with
  `verified: false` even when nothing is listed, so an incomplete scan
  cannot read as clean. Anchors are resolved once per distinct commit, which
  keeps a 1000-commit / 200-page vault at ~100ms.

- MCP `search` gains structured filters for LLM-maintained wiki vaults: a
  `frontmatter` filter (top-level scalars match as trimmed whole strings;
  `true` requires the key to exist, and the howto's indented `sources:` block
  counts), a `path_prefix` scope, and an opaque `after` pagination cursor.
  `limit` stays a hard cap; pages tile the match set exactly, so nothing is
  skipped or duplicated, and the cursor always advances. A `after` value this
  server did not issue is rejected as `invalid_cursor` instead of silently
  restarting the walk.

- MCP `link_graph` gains a `kind` filter so the wiki layer can be linted on
  its own. Only files whose top-level frontmatter `kind:` matches become
  nodes, but link targets still resolve against every visible text file, so a
  wiki page citing a source page is not reported as a broken link while a
  genuinely missing target still is; orphans are computed inside the layer.

### Fixed

- The container image carries the MCP Registry ownership annotation
  (`io.modelcontextprotocol.server.name`), without which the registry refuses
  the OCI package. `docs_check` now holds the image annotation, the
  `server.json` name, its 100-character description limit and the image tag
  in agreement, so a publish cannot fail on metadata that drifted.

- `changes_since` now reports truncation when the underlying git tree diff
  was clipped at its entry cap. The clip was previously silent, so a large
  diff could read as "nothing else changed" — the same failure mode a stale
  wiki page hides behind.

- Release: the plugin store mirror can no longer be sunk by the attestation
  workflow it generates. Pushing a file under `.github/workflows/` needs the
  mirror token's Workflows permission, and the 1.6.1 run showed what happens
  without it: the whole tree push was rejected, so the mirror tag and release
  were never created and the plugin store silently stayed on 1.6.0. The
  content commit now leaves `.github` alone, the generated workflow is
  refreshed in its own commit, and a rejected push there downgrades to a
  `::warning::` plus a local reset instead of failing the job — attestations
  are optional enrichment, the store release is not.

## [1.6.1] - 2026-10-14

### Added

- Release: GitHub artifact attestations for the release assets. The main
  repository now attests the binaries, the plugin zip and `SHA256SUMS`; the
  plugin store mirror carries a generated workflow that attests `main.js`,
  `manifest.json` and `styles.css` on every published release, so
  `gh attestation verify main.js --repo cyberkurry/pkv-sync-plugin` proves
  the assets came from this repository's source (the check behind the plugin
  review's Releases note).

- Plugin: the settings tab implements `getSettingDefinitions()`, Obsidian's
  declarative settings API (1.13+), so it is indexed by settings search. One
  titled group renders the existing custom panel, and its search aliases are
  derived from the active language bundle to cover every section (server URL,
  language, theme, devices, vaults, `.obsidian` allowlist, conflict cleanup,
  updates, account). No user-facing strings change.

### Changed

- Plugin: settings re-renders after state changes go through
  `SettingTab#update()` when the runtime provides it, with the imperative
  `display()` path kept as the fallback for Obsidian < 1.13.0 — the rendered
  panel itself is unchanged, and `minAppVersion` stays where it is.

### Fixed

- Plugin: resolve the TypeScript strictness findings from the Obsidian plugin
  review. `normalizeTextExtensions` narrows `unknown` through a typed
  `asStringArray` helper instead of the `any[]` that `Array.isArray` widens to
  (no `no-unsafe-*` violations remain in `settings.ts`); `loadData()` is read
  as `unknown`; the redundant assertions in `plugin-data.ts` and
  `sync-orchestrator.ts` are gone; the LCS tables in the diff renderer are
  typed `number[][]`; and `LocalStorageSave` takes `unknown` — with its
  `null`-clears-the-value contract documented — instead of the collapsed
  `unknown | null` union.
- Plugin: resolve the Obsidian API findings from the plugin review. Sync now
  follows the vault's config folder (`Vault#configDir`, with `.obsidian` as the
  default) instead of hardcoding it: the hard-exclude and migration glob
  matchers, the adapter's config-folder walk, and the settings starter
  allowlist all derive from the configured folder, so a renamed config folder
  is excluded and allowlisted correctly. Deletions (sync trash, bulk conflict
  deletion, and conflict resolution) use `FileManager#trashFile` instead of
  the deprecated `Vault#trash`, so they respect the user's "deleted files"
  preference; and the Electron `safeStorage` bridge reads `require`/`Buffer`
  from `window` instead of `globalThis`.
- Server: the vault events stream (`/api/vaults/{id}/events`, the stream the
  Obsidian plugin subscribes to) now ends when the shutdown signal had already
  been triggered before it subscribed. It shared the `/mcp` streams' race —
  authentication, replay and the SSE-slot claim all happen before the
  subscription, so a shutdown landing in that window left `changed()` waiting
  forever and `with_graceful_shutdown` blocked until `TimeoutStopSec`/SIGKILL.
  Both transports now use one shared `shutdown_requested` helper that checks
  the current value before waiting.
- Server (MCP): an unverifiable `Last-Event-ID` resume position asks the client
  to resync instead of silently serving a live stream. Only the case where the
  commit is provably absent already did; a storage error (unreadable
  repository, bad vault path, panicked probe task) fell through to a plain live
  stream, which would drop every event between the client's position and now
  without a word — the invisible divergence the `lagged` contract exists to
  prevent. The `Missing`/`Unknown` split is kept for logging (the latter now
  warns), but both take the resync direction.
- Server (MCP): a stdio session can no longer keep its listen subscriptions
  alive indefinitely while the token store is unreachable. The transient
  tolerance that used to be unlimited is now capped at 600 drain ticks
  (~30s): past it the session is treated as no longer valid, so an actually
  revoked session stops receiving pushes instead of riding out the outage.
  The transition is logged once, not on every 50ms drain tick.
- Server (MCP): a JSON-RPC batch `POST /mcp` is answered with the `-32600`
  error inside a `200` JSON-RPC envelope rather than HTTP `400`. An array can
  never carry `params._meta`, so a batch always classifies as a legacy request
  and the documented era rule — legacy errors always come back wrapped in a
  `200` envelope — now holds without exceptions; it is also what the transport
  spec asks for (a body batching requests is answered with a JSON object), and
  it matches stdio's byte-identical `-32600` line. `public-docs/mcp-howto.*`
  and the stdio transport comment are updated to match.
- Plugin: the Electron `safeStorage` bridge again degrades to localStorage when
  there is no `window` at all. It now probes with `typeof window` and reads
  `window.require`/`window.Buffer` from it, so Electron's main process, a
  worker, or any Node-side tool that imports the bundle returns `null` instead
  of throwing a `ReferenceError` while the plugin is still being constructed.
- Plugin: renaming the vault's config folder no longer drops the default
  folder's device-state excludes. `workspace.json`, `workspace-mobile.json`,
  `workspaces.json` and `cache/**` stay hard-excluded under both the active
  config folder and `.obsidian`, matching the server's literal hard excludes —
  previously those paths could be allowed through and then fail as
  `path_excluded`, or sync per-device UI state. Themes and snippets under a
  stale `.obsidian` remain ordinary paths a user allowlist can pick up.

## [1.6.0] - 2026-10-12

### Added

- Server: `[admin].allow_insecure_admin` (default `false`) — an explicit
  escape hatch for deployments that cannot set `[server].public_host`
  (loopback local dev, or an admin UI reached over an SSH tunnel). With it
  on and `public_host` unset, the admin CSRF origin check is bypassed —
  requests are treated as same-origin always, which is the documented risk:
  any origin may post to `/admin/*`, and the session cookie is issued
  without the `Secure` flag. The server refuses to start when the hatch is
  combined with a non-loopback bind and no `public_host`, and logs a
  startup warning while it is active. The double-submit-cookie CSRF paths
  for `/admin/login` and `/setup` stay active regardless.
- MCP 2026-07-28 dual-era support on `/mcp` (embedded) and stdio: modern
  per-request `_meta` protocol handling with `MCP-Protocol-Version`/
  `Mcp-Method`/`Mcp-Name` header validation (`-32020`), `server/discover`,
  `resultType`/`ttlMs`/`cacheScope` result envelopes, `202 Accepted` for
  notifications, `-32022` version negotiation with the supported list, and
  legacy `initialize` that echoes the client's legacy version;
  `subscriptions/listen` on HTTP returning `notifications/resources/updated`
  for `pkv://vault/<id>` URIs with ack-first ordering and connection-scoped
  cancellation; stdio transport gains the same modern-era dispatch plus
  `subscriptions/listen` with `notifications/cancelled` termination; client
  notifications are now acknowledged by silence instead of a spurious
  `-32600` error. The modern negotiation surface (`server/discover`
  `supportedVersions` and the `-32022` supported list) is modern-only
  (`2026-07-28`); legacy versions stay supported through the `initialize`
  handshake but are no longer advertised for modern negotiation, so the
  server never rejects a version it just listed.

### Changed

- Internal: the MCP auth-error and last-event-id enums dropped their
  never-read payloads (two `#[allow(dead_code)]` removed); aborted plugin
  sync passes no longer surface a false "sync failed" notice.

- `GET /mcp` lag events now carry the affected vault id in the event data
  (still named `lagged`; previously empty): a live broadcast overflow names
  the vault that fell behind so multi-vault clients can resync just that
  vault instead of rereading everything. Replay-level lag signals (a
  `Last-Event-ID` reconnect whose position is too old or spans other
  vaults) stay vault-agnostic and keep the empty data, since a single event
  id cannot identify one vault. Clients that ignore the data field are
  unaffected.
- **Removed standalone MCP HTTP deployment** (`pkvsyncd mcp --transport http
  --bind`): MCP HTTP now exists only embedded in `pkvsyncd serve`. `[mcp].
  embed_in_serve` now defaults to `true` (set `false` to disable). Existing
  standalone deployments should point clients at the main server's `/mcp`.
- internal: the single-variant `McpTransport` enum and the no-op
  `--transport` CLI flag were removed after the standalone removal left
  them dead — `pkvsyncd mcp` now takes only `--vault`/`--token` (9078319).
- internal: shared listen-filter parsing and SSE response helpers were
  extracted with no behavior change (0def8dc).
- MCP JSON-RPC error codes moved out of the range the 2026-07-28 spec
  freezes: rate limit `-32029` → `-63001`, auth `-32001` → `-63002` (HTTP
  statuses unchanged).
- internal: dropped MCP tests that asserted on their own source text
  (`include_str!` substring checks in `mcp/tools.rs`, plus the
  `Serialize`/`as_str` guard in `config.rs`) — the behaviors they pinned
  stay covered by the behavioral suite — and replaced the stdio
  credential-error branch's `let _ = err` payload discard with a
  by-pattern drop. No runtime behavior change.
- internal: the REST `AuthenticatedUser` extractor and the MCP transport now
  share a single `Authorization: Bearer` parser (R-12), so the REST API
  accepts any capitalization of the scheme exactly as `/mcp` already did
  (RFC 9110 §11.1, L-1); the POST/SSE 401 block, the HTTP SSE token
  rechecks and the stdio token recheck were collapsed into shared helpers
  (R-1/R-3/R-4). No other behavior change.
- internal: removed plugin exports and helpers left with zero call sites
  after a re-grep: `IndexPersistence.saveIndex` (with its generation-guarded
  adapter in `SyncOrchestrator` — every index write already goes through
  `updateIndex`, and the removed path bypassed the generation guard),
  `pendingFiles()` in `sync/index-store.ts` (duplicated
  `SyncEngine.scanPendingFrom` while ignoring exclude/allowlist), the
  `ServerUrlError` export, the `DEFAULT_STATUS_LABELS` fallback (all three
  `statusText` call sites pass the localized bundle), the singular
  `PluginData.syncIndex` field, and the redundant `export` keywords on
  `i18n/index.ts`'s module-internal `Lang`/`FormatValue`/
  `languageReviewStatus` (ultrareview P-1..P-6). No behavior change.
- internal: removed `SyncEngine.isAborted()` — added during the R1 abort
  work with zero call sites — plus `HistoryApi.commitDetail()` and the
  `CommitDetail`/`CommitChange` types it alone referenced (zero callers
  since their introduction). The dead-export guard is now behavioral
  (R2-8): `tests/dead-exports.test.ts` enumerates every export and public
  class member through the TypeScript compiler API and fails naming any
  identifier nothing under src/ or tests/ consumes, instead of regexing
  source text for a hand-listed set of historical symbols. No behavior
  change.

### Security

- Resolved all 12 open Dependabot alerts (8 distinct advisories, published
  2026-07 through 2026-10, affecting 6 packages). Full per-advisory research
  with exploitability analysis and sources:
  `docs/audits/2026-10-10-dependabot-advisory-research.md`.
  - `rmcp` 1.7.0 → 2.2.0 (GHSA-33f5-2c5q-wgwj / CVE-2026-63127,
    GHSA-9pj6-vhgr-3mwh / CVE-2026-63128, GHSA-c9xm-49cp-xcr9,
    GHSA-9g45-5xwm-f3wc / CVE-2026-64684). No patched 1.x exists; 2.2.0 is the
    latest 2.x. pkv-sync only uses `rmcp::model::{object, Tool,
    ToolAnnotations, JsonObject}` (no transport/auth features), so none of the
    four vulnerable code paths were compiled in, and the model-only API
    compiles unchanged at 2.2.0.
  - `rustls` 0.23.40 → 0.23.45 (GHSA-2mjx-qc3c-rqvc, TLS 1.3 handshake
    messages accepted across encryption-level boundaries) — drop-in patch.
  - `quinn-proto` 0.11.14 → 0.11.19 (GHSA-4w2j-m93h-cj5j, unbounded
    out-of-order stream reassembly) — patch; the QUIC path is not exercised
    (reqwest runs without http3) but the alert is cleared regardless.
  - `source-map-js` 1.2.1 → 1.2.2 (GHSA-68fv-2mgg-jv7q / CVE-2026-93749,
    event-loop DoS via indexed source-map offsets) — dev-only transitive via
    postcss/magicast; patched by `npm audit fix`.
  - `moment` 2.29.4 → 2.31.0 (GHSA-4p3w-j4w9-5jqw / CVE-2026-17495, path
    traversal via crafted locale name) — dev-only transitive; fixed by moving
    the pinned `obsidian` typings package 1.12.3 → 1.14.4 (the first release
    pinning moment 2.31.0). The metadata test now pins 1.14.4 accordingly.
  - Verified end state: `cargo test` green (the one cli_upgrade permission
    test is root-environment-only; it passes when run as an unprivileged
    user), `cargo clippy`/`cargo fmt` clean, all 371 plugin tests pass,
    `npm audit --audit-level=moderate` reports 0 vulnerabilities.

### Fixed

- A third-party server sending `"merge_outcomes": null` no longer makes the
  plugin treat a push as auto-merged (the check now requires an array),
  avoiding a needless extra pull round.

- MCP token revalidation now distinguishes a transient database error from
  a revocation (R2-3): a failed lookup is no longer cached as "revoked"
  and the stdio drain keeps its listen subscriptions and retries instead of
  silently wiping them; a genuinely revoked session now receives one
  `notifications/resources/dropped` per subscription before the pushes
  stop, instead of silence.
- JSON-RPC batch requests (array bodies) are rejected on the HTTP MCP
  endpoint with `400` / `-32600 "batch requests are not supported"` (R2-4),
  matching the stdio transport — a batch previously received a bare `202`
  that accepted nothing and left batching clients waiting forever.
- The bearer-token parser accepts multiple spaces between the scheme and
  the credential (RFC 7235 `1*SP`), for both REST and MCP (R2-5).
- MCP SSE reconnects no longer force a `lagged` resync when the resume
  probe cannot answer (zero visible vaults, or an unreadable repository):
  only a commit that is definitely absent from every visible vault does
  (R2-6).
- Plugin: an engine abort that lands mid-way through applying a realtime
  (SSE) inline update is now silent (R2-7): cancelling a sync pass by
  switching vaults, changing settings or logging out no longer pops a
  false "failed to apply realtime update … sync pass aborted" Notice nor
  sets the status to error — the replacement engine owns the vault and
  the status element from the moment the generation is replaced.

- The shutdown signal now latches even when it is triggered before any
  subscriber exists (`watch::Sender::send` drops the value with zero
  receivers), so a SIGTERM arriving before the SSE handlers subscribe can
  no longer be missed.

- The plugin UI strings that still bypassed the i18n bundles now come from
  the five language files (ultrareview I-1..I-4): the conflict Notice
  (`conflictNotice`, `{path}`), `formatRelativeUnixSeconds`'s hardcoded
  `just now`/`min ago`/`hr ago`/`day ago` output — used for the last
  successful sync time, the sync status details, the expanded sync
  timestamp and the last update check — the settings header
  (`Self-hosted vault synchronization`, `Synced • …`, `Loading account...`
  and the username/invite-code/new-vault-name placeholders, plus the
  `(optional)` suffix), and the diff/history modals' `Loading...`
  placeholder and `Rollback to here` fallback (now a required label). The
  sync engine also receives the configured bundle instead of falling back
  to the browser locale for its notices.
- `pkvsyncd user add` and `user passwd` now enforce the documented strong
  password policy (at least 12 characters with uppercase, lowercase, and a
  digit) instead of the old 8-character minimum, and `user passwd` revokes
  every existing device token and bumps the user's auth epoch the way the
  HTTP password change does, so a stolen token no longer survives an
  operator password reset (ultrareview L-13).
- Legacy MCP `initialize` now echoes the requested version when the server
  knows it — including the modern `2026-07-28` it advertises — and falls
  back to the newest legacy version (`2025-11-25`) for an unknown one.
  Previously a client that asked for the advertised modern version got
  `2025-06-18` back, and unknown versions defaulted to that older legacy
  version (ultrareview L-3).
- Public docs now state that the MCP bearer-failure limiter budget is per
  transport instance rather than shared between stdio and HTTP, and that
  modern-era invalid params also map to HTTP `400` with code `-32602`
  (ultrareview L-2, L-10).
- Client IP resolution now walks `X-Forwarded-For` right-to-left and skips
  every address that falls inside `trusted_proxies` before taking the first
  untrusted one. With two or more trusted hops the previous rightmost-entry
  rule returned the last proxy's own address, so the login/auth-failure rate
  limiters, `request_key`, and audit records all saw one shared bucket for
  every client behind the chain (ultrareview M-13).
- Admin WebUI strings that bypassed the five-language i18n builders —
  `Invalid credentials`, `Device token created`, the `Binary`/`Text` file
  kinds, and the `N cores` dashboard value — are now translated in
  en/zh-CN/zh-Hant/ja/ko (ultrareview M-15).
- MCP tool errors that a client can correct no longer surface as
  `-32000 internal server error`: `write_files` size failures use the
  whitelisted wording, forwarded push codes (`wrong_file_kind`,
  `path_conflict`, `file_too_large`) are public, and git read failures map
  to `not_found:` / `invalid_commit:` (directory targets, unknown commits).
- MCP `link_graph` caps link extraction at 10000 links per file and 20000
  broken links in total, setting `truncated: true` instead of amplifying a
  link-spam file into unbounded output; the base64 fallback for non-UTF-8
  text now enforces the same response-size cap as blob reads.
- MCP `path_prefix` filters match the exact path or a child of it, so
  `notes` no longer matches `notes-old/`.
- An MCP write whose git commit succeeded but whose activity-log write
  failed now still reports success (the commit is durable; only the audit
  row is lost, logged as an error) instead of returning an error the client
  might "compensate" for.

- MCP `GET /mcp` now honors an unusable `Last-Event-ID` instead of
  silently treating it as "no resume requested": a value that is empty,
  contains `:`, or is not a 40-hex OID makes the stream's first event a
  `lagged` marker (full resync, the documented contract), and a
  well-formed OID that no vault the token can see contains — GC'd
  history, a rollback, or state imported from another server — gets the
  same marker instead of an empty replay that left single-vault clients
  believing they were caught up (ultrareview M-3).
- `POST /mcp` authenticates the bearer token before reading or parsing
  the request body: invalid credentials now get `401` without the server
  buffering up to ~100 MiB first, and the listen path reuses the already
  validated token instead of re-parsing the Authorization header
  (ultrareview M-4).
- The `/mcp` Authorization scheme is now case-insensitive per RFC 9110
  §11.1: `bearer`/`BEARER`/`BeArEr` prefixes authenticate like `Bearer`
  (exactly one space still separates scheme and token) (ultrareview L-1).
- `pkvsyncd mcp` over stdio answers a JSON-RPC batch line (a JSON array)
  with a `-32600 "batch requests are not supported"` error instead of
  silence — a batched client previously waited forever for responses
  that never came (ultrareview L-4).
- MCP `tools/call` with a non-object `arguments` value (e.g. `[1,2]`)
  now returns `-32602 invalid params: arguments must be an object` on
  both the legacy and modern eras instead of `-32000 internal server
  error` plus an error-level log (ultrareview L-5).
- Pushes now persist their metadata (activity, stats, and the `blob_refs`
  rows that authorize downloads) before broadcasting the commit event.
  Previously the event was published first, opening a window where other
  devices saw a freshly pushed blob pointer but `download_blob` returned
  404 until the metadata transaction landed (ultrareview M-8).
- Path normalization is now idempotent: percent-escapes are decoded to a
  fixed point (up to 4 rounds; still-unstable chains like `%252525…` are
  rejected with a new `percent-encoding nests too deeply` error) before
  validation, and the fully decoded form is the canonical stored path.
  Previously a single decode let a double-encoded wire path such as
  `%252E%252E/foo.md` pass push validation and land in git as the literal
  `%2E%2E/foo.md` — which every subsequent read/write decoded again into
  `../foo.md` and rejected, so the file could be written once but never
  read, updated, or deleted through any API (ultrareview M-6). Such wire
  forms are now rejected at push with `400 invalid_path` (the fully
  decoded traversal/git/absolute form is what gets validated), while
  single-encoded paths keep working and now roundtrip through reads
  byte-identically. Server-generated auto-merge conflict sidecars reuse
  the already-canonical stored path, so reads never re-decode them.
- Admin `POST /admin/vaults/:id/settings` now runs the full
  `EffectiveExcludes::compile` (the same limits every read enforces: 500
  patterns, 1024 bytes per pattern, 64 KiB total) on the submitted
  `extra_sync_globs` allowlist before saving, and rejects oversized
  submissions with `400 invalid_glob` naming the violated limit.
  Previously only glob syntax was validated, so an over-limit allowlist
  saved successfully and then failed to compile on every sync read —
  silently degrading to an empty allowlist that hid all previously
  allowlisted hidden files and rejected their pushes with `path_excluded`
  (ultrareview M-7). The read side now also fails closed: a stored glob
  set that cannot compile (corrupt data or a pre-fix save) surfaces as
  `500 server_excludes_invalid` / `500 vault_settings_invalid` with the
  violated limit, instead of being silently replaced by an empty set.

- Server: the MCP `search` and `link_graph` tools no longer materialize
  file contents beyond their byte budgets (H-3, ultrareview 2026-10-11
  §2.2). Both tools used to collect read-chunks by count (64 entries) and
  only accumulated the 256 MiB text budget after the contents were already
  in memory, so a vault holding 64 ~100 MiB text files made a single
  request peak at ~6.4 GiB RSS before the budget check fired. Tree entry
  sizes now gate the chunk before `read_files` runs: an entry that does
  not fit in the remaining budget never enters the batch, bounding
  worst-case read memory to the budget itself. Error/truncation contracts
  are unchanged (`search` still fails with `search content budget
  exceeded`; `link_graph` still returns `truncated: true`).
- Server: the 10 MiB cap on `git-upload-pack` request bodies is now
  actually enforced as documented (M-14). The handler took `body: Bytes`,
  which goes through axum's default 2 MiB `DefaultBodyLimit` — so larger
  negotiation bodies were rejected with a bare `413` before the handler
  ran, and the in-handler 10 MiB check returning
  `400 upload_pack_body_too_large` was unreachable dead code. The handler
  now reads the raw body with `to_bytes(body, 10 MiB)`: 2-10 MiB bodies
  flow into the negotiation (legitimate for very large repos), and bodies
  over 10 MiB get the documented `400` error envelope.
- Server: concurrent blob uploads now share a global in-flight byte
  budget (1 GiB by default). Each upload still buffers up to
  `min(max_file_size, 512 MiB)` in memory — that per-request behavior is
  unchanged — but while the budget is exhausted by other in-flight
  uploads, new uploads get `429 blob_in_flight_limit` instead of pinning
  unbounded concurrent memory (a few parallel uploads could previously
  allocate gigabytes).
- Server: admin POSTs no longer fail with `403 csrf validation failed` out
  of the box with no way forward (H-5, ultrareview 2026-10-11 §2.2). The
  example config described `public_host` as an optional URL-printing knob,
  but every CSRF-protected admin POST (users, invites, tokens, settings,
  upgrade requests) compares `Origin` against it — so deployments that
  copied the example could log in and then do nothing. `public_host` is
  still the secure path (now documented as required for admin write
  actions); the new `[admin].allow_insecure_admin` hatch covers the
  plain-HTTP loopback cases.
- Server: `GET /api/health` is now exempt from the deployment-key gate
  (Critical, 2-month-old P0). Health probes cannot carry the key — Docker
  `HEALTHCHECK`, `deploy/updater/pkv-sync-update.sh`, and
  `deploy/updater/docker-updater.sh` all poll `/api/health` bare — so
  gating it made containers report permanently unhealthy and made every
  self-upgrade roll back (the updater's `curl -fsS` saw 404, restored the
  old binary, and cleared the marker, while the admin UI showed "upgrade
  successful"). Health is unauthenticated by design and returns only a
  status string and uptime; `/metrics` and every other route keep the
  deployment-key gate.
- Plugin: a push that the server auto-merged (response carries
  `merge_outcomes`) no longer advances the local head when every outcome is
  `clean`. The field's presence itself proves the server head had moved past
  our base with commits we never pulled; advancing to the merge commit made
  the subsequent `pull(since=new_head)` return an empty diff, so the missed
  remote changes stayed missed forever (a silent, persistent fork with no
  conflict copies and a "connected" status). The head now stays at the old
  base so the pull covers `(base, new_commit]` and the merge result plus the
  missed remote commits actually arrive; per-file hashes of the pushed
  content are still recorded so nothing is pushed twice.
- Plugin: realtime (`text_inline`) applies no longer silently overwrite or
  resurrect local files whose sync state is unknown. A local file with no
  index entry (created locally, first push not yet landed) was overwritten
  by a same-path remote create with no conflict copy — permanent data loss
  for content that existed nowhere else; an indexed-but-locally-deleted
  file was silently resurrected. Both cases now refuse the inline apply
  (`InlineApplyDirtyError`) and fall back to the full pull, which pushes
  the local content first and surfaces the collision as `.conflict-*`
  copies. A remote delete aimed at an un-indexed local path is likewise
  refused instead of trashing content the sync layer never recorded.
- Plugin: a delete the server rejected during auto-merge (outcome
  `conflict` because the remote had modified the file) no longer removes
  the index entry. The entry previously vanished, so the backflow pull saw
  a path that was neither locally deleted nor dirty and silently wrote the
  remote content back — the user's delete was undone with no trace. The
  entry now survives, the pull treats the file as locally deleted, and the
  remote content arrives as a `.conflict-*` copy instead of a silent
  resurrection.
- Plugin: switching vaults, logging out, or changing settings mid-sync no
  longer lets the discarded engine keep writing into the current vault.
  `rebuild()`/`invalidate()` only dropped the engine reference, so an
  in-flight sync pass kept applying pulls and trashing files from the OLD
  vault/server while its index writes were swallowed by the generation
  guard — unrecorded mutations the new engine then misread as fresh local
  edits and pushed to a different vault. Each engine generation now owns an
  `AbortController` that the orchestrator aborts; the engine checks it
  before every vault write/trash and at each phase boundary, unwinding with
  a silently-handled `SyncAbortedError` (no error status, no Notice). The
  check also runs immediately before each individual mutating vault call —
  after the download/hash/dirty-check awaits that precede it in
  `applyInlineText`, `applyDelete`, and `applyPull`'s per-file loop — and
  before the final index advance on both the empty-diff fast path and the
  applied-pull completion, so an abort landing inside those await windows
  can no longer let the very next write, trash, or head advance through.
- Plugin: SSE event handling and `syncNow` now share one serialization
  chain. The event chain never awaited an in-flight sync pass, so an event
  could apply newer content while a pull was parked mid-apply; releasing
  the pull then wrote its stale diff back over the newer content and the
  head ended up claiming a commit whose content had just been destroyed —
  `pull(since=head)` never repaired it. Sync passes queue on the same chain
  as event handlers, eliminating the interleave. The queue-vs-inline
  decision is keyed on explicit entry points, not engine-global state: an
  external `syncNow` (poll timer, rebuild kick) is always enqueued as a
  chain task, so it waits out any event handler that is mid-apply even
  when no pass is in flight to coalesce onto, while an SSE fallback
  `syncNow` runs inline within the event's own task slot (queueing there
  would wait for a task that cannot start until the fallback returns: a
  self-deadlock, and so would coalescing onto an external pass queued
  behind that same task).
- `pkvsyncd mcp` over stdio now exits with an error when stdout writes
  fail (broken pipe, closed terminal) instead of silently returning
  success: the dedicated writer task that decouples stdout from the run
  loop was swallowing write/flush errors, so a session whose stdout died
  kept processing requests and ended with exit code 0 even though no
  response was ever delivered. The writer now reports its final outcome to
  the run loop, which surfaces the I/O error and terminates the session.
- The MCP stdio transport no longer deadlocks when a listen drain produces
  more lines than the outbound channel holds (a `resources/dropped` marker
  plus every event retained in the 64-slot broadcast ring — 65 lines vs a
  capacity of 64). The channel's only consumer was the same `select!` loop
  that awaited `drain_listens`, so the 65th `send` waited forever on a slot
  nothing could free and the session hung permanently (no stdin reads, no
  responses, only SIGKILL). A dedicated writer task now owns the channel's
  receive half and the stdout writer; the main loop keeps only the stdin
  and drain-tick arms, and stdin EOF drops the send half and awaits the
  writer so every queued line is flushed before the session returns.
- MCP `subscriptions/listen` SSE streams on `POST /mcp` now end when the
  server shuts down: the listen loop selects on the shutdown watch like
  the `GET /mcp` stream already did, so an open listen no longer pins
  axum's graceful shutdown (and the cleanup/abort handles behind it)
  until the supervisor's kill timeout.
- All MCP notifications (`notifications/subscriptions/acknowledged`,
  `notifications/resources/updated`, `notifications/resources/dropped`,
  and the legacy `notifications/vault_changed`) now carry
  `"jsonrpc": "2.0"` as their first field. Strict JSON-RPC 2.0 / MCP
  clients (rmcp, the TypeScript SDK) fail deserialization on messages
  without the version field and silently dropped every push; clients that
  ignored the missing field are unaffected.
- The MCP stdio transport now rechecks token revocation inside the listen
  drain loop (through the 5s validity cache), matching the HTTP stream's
  per-frame recheck: a revoked session's registered listens are cleared
  and stop pushing updates, instead of continuing until stdin EOF.
- The MCP stdio transport no longer drops a response that raced with stdin
  EOF: the run loop now drains every line already queued on the outbound
  channel before exiting, instead of letting a ready response lose the
  random-fair `select!` arm race against EOF and vanish.
- HTTP `notifications/cancelled` now returns `405 Method Not Allowed` with a
  JSON-RPC error body explaining that cancellation on Streamable HTTP is
  performed by closing the SSE response stream. It previously returned a
  no-op `202 Accepted`, pretending a cancellation had happened when nothing
  could be cancelled server-side. All other notifications (e.g.
  `notifications/initialized`) keep the `202` with an empty body.
- MCP SSE replay suppression is now keyed by `(vault, commit)` instead of the
  commit id alone: the commit id is a git OID, and two vaults initialized
  from the same template in the same second produce identical root OIDs, so
  one vault's replayed event could suppress another vault's live event with
  the same id.
- Zero-vault users no longer get an instantly-closing SSE stream on
  `GET /mcp`: an empty `StreamMap` made the stream end on its first poll,
  so clients without any vault fell into a reconnect storm. The stream now
  stays open (keep-alive every 15s) until the client disconnects.
- MCP subscriptions on both `/mcp` (SSE) and stdio now emit a
  non-standard `notifications/resources/dropped` notification (params:
  `uri` `pkv://vault/<id>` plus `_meta.subscriptionId`) when the event
  ring overflows, instead of silently skipping missed vault changes;
  clients should treat it as "re-read state". Neither transport replays
  the skipped range, so this is the only signal a gap happened.

- Repaired CI on the Rust 1.99.0 toolchain (GitHub's stable runner moved
  past the toolchain the last green run used, surfacing new lints — not a
  regression from the dependency bumps):
  - `async-trait` 0.1.89 → 0.1.92: 0.1.92 resolves the new clippy
    `double_must_use` lint that fires on `#[async_trait]`-generated code
    (it placed a message-less `#[must_use]` on methods returning
    `Result`, itself already `must_use`); this silenced 12 build errors
    without any source changes.
  - `server/src/service/state.rs`: kept `fetch_update` (renamed
    `try_update` in 1.99.0, but that spelling needs Rust 1.95 and the
    MSRV is 1.85) behind `#[allow(deprecated)]` with an explanatory
    comment, so `-D warnings` passes on both old and new toolchains.
  - `server/tests/mcp_sse_replay.rs`: `wait_for_file` now takes `&Path`
    instead of `&PathBuf` (new-enforcement `clippy::ptr_arg`).

- Server: both `/mcp` SSE streams — `GET /mcp` and `subscriptions/listen`
  — now end when the shutdown signal was already set *before* the request
  subscribed to the watch. Both handlers authenticate, list vaults and
  claim an SSE subscriber slot before they call `subscribe()`, so a SIGTERM
  landing in that window left the new receiver with `true` already marked
  as seen; the select arms used `changed()`, which only fires on a later
  transition, so the bodies never ended and `with_graceful_shutdown` still
  waited for `TimeoutStopSec`/SIGKILL — the exact symptom the shutdown arms
  exist to remove (ultrareview R2-2). Both arms now await a `wait_for`
  helper that resolves on the current value as well as on a change.

## [1.5.1] - 2026-09-11

### Changed

- Complete frontend visual redesign and beautification for both Admin Web UI and Obsidian Plugin:
  - Admin Web UI: Modern slate-and-terracotta design system, upgraded open-source / system typography with crisp rendering, glassmorphic sticky headers with blur backdrop, elevated cards with subtle layered shadows and hover lift micro-interactions, polished data tables with status pills and avatar initial badges, GitHub-style split diff viewer, refined confirmation modal dialogs, and responsive mobile drawer navigation.
  - Obsidian Plugin UI: Refined visual theme blending seamlessly with Obsidian native CSS variables across light and dark modes, polished settings cards and device lists, high-contrast GitHub split diff rendering, word-level diff highlights, and clean commit history list rows without violating Obsidian Store bot linter rules.
  - Iconography & Assets: Enhanced Lucide Icons SVG sprite library with 100% free and open-source icons (ISC License) and zero copyrighted fonts or assets.
- Aligned every public doc with shipped behavior after a code-vs-doc audit:
  - `cli-reference`: `pkvsyncd` exposes **ten** subcommands, not nine; `verify`
    walks the bare repo via the `git2` crate (it never shelled out to
    `git fsck --strict`); MCP `search` **aborts** with `too many files to
    search` when a vault has more than 5000 visible files and errors past the
    256 MiB text budget, while `link_graph` reports `truncated` instead of
    failing (all 5 languages).
  - `mcp-howto`: SSE event ids are the **bare commit SHA**, not
    `<vault-id>:<commit-sha>` — a value containing `:` is rejected as a resume
    position, and a multi-vault token also gets `lagged` for the vaults whose
    position is unknowable. Documented that read tools (`list_files`,
    `read_file`, `read_file_at_commit`, `search`) honor `SyncPathFilter` and may
    expose allowlisted hidden paths plus generated `.conflict-*` sidecars, while
    `link_graph`/`changes_since`/write tools reject hidden paths outright;
    binary reads return `encoding: "base64"`.
  - `user-manual`: corrected the conflict-resolver, theme, and history
    descriptions against the plugin source. The theme control is a **cycling
    button** (not a dropdown) that only affects the settings page — modals
    follow the app theme; the vault-history view is a 50-commit read-only
    panel with no per-commit drill-down; the `.obsidian` control is labeled
    **.obsidian sync allowlist**. Added the previously undocumented conflict
    resolver ("Keep local" / "Accept remote" / "Mark resolved" with the
    merge-marker guard), the version view/restore and vault-rollback flows, the
    10-zone timezone dropdown, language and device-name settings, and the
    status-bar item. Removed the "conditional pull avoids an extra request"
    claim (no longer true) and the non-existent index "adoption" mechanism.
  - `dot-obsidian-sync-howto`: named the real **Apply recommended starter
    list** button and dropped invented rationale for why the plugin only seeds
    two globs.
  - `openapi.yaml`: added the always-serialized `expired_uploads` field to
    `GcReport`; dropped the `maximum: 65536` on
    `Config.inline_content_max_bytes` (that ceiling is an Admin Web form
    constraint, not enforced by the runtime loader); corrected
    `PluginManifest.styles_css_sha256` to non-nullable.
- Version bookkeeping aligned across the repo: bumped the workspace, plugin, and
  OpenAPI versions to `1.5.1`, added the `1.4.4`/`1.4.5`/`1.5.0`/`1.5.1` entries
  to `plugin/versions.json`, and corrected the compose default image tags
  (`docker-compose.yml`, `deploy/traefik/…`) from the stale `1.4.1` to `1.5.1`,
  updating the `ops_cli.rs` assertions that pinned them.

### Fixed

- Restored all non-English public docs (zh-CN/zh-Hant/ja/ko) that had been
  double-encoded into unreadable mojibake since the 1.4.4 release bump;
  content is recovered losslessly from the last clean revision and version
  headers realigned to v1.5.1.
- Repaired the English public docs and `public-docs/openapi.yaml`, which the
  same double-encoding had corrupted: every language switcher row on the 12
  English `public-docs/*.md` files rendered as mojibake (now real
  `简体中文 / 繁體中文 / 日本語 / 한국어` labels), 16 em dashes had lost their
  trailing space, and 5 characters in `openapi.yaml` were unrecoverable
  replacement characters (restored to `—` and `≤`).
- Fixed the CI failures that the frontend redesign and a stale advisory
  exposed:
  - `server/src/admin/templates.rs`: the Askama CSS-regression tests still
    pinned pre-redesign rules (`.page-bar` as a bare `display: grid`, `width:
    30px` metric-icon, `--pkv-font-body` on headings, `44px` touch targets)
    that the redesign intentionally changed. Updated the assertions to the
    shipped slate-and-terracotta values (sticky grid `.page-bar`, 32px/40px
    touch targets, `--pkv-font-display` headings, `--pkv-tracking-*`
    letter-spacing) so the tests keep guarding the same layout intents.
  - Optimized the plugin to satisfy the CI `npm audit --audit-level=moderate`
    gate after it found a vitest advisory: bumped the vitest family from
    `4.1.5` to `4.1.11` (exact pins in `plugin/package.json`, with matching
    versions, `resolved` tarball URLs, and official-registry integrity hashes
    in `plugin/package-lock.json`). The `resolved` fields had to move with the
    version too: npm downloads the tarball named in `resolved`, so a version
    bump that left `resolved` pointing at the old `.tgz` made every `npm ci`
    (local, Plugin checks, and the Docker build) fail with `EINTEGRITY`. Closes
    GHSA-82fw-gwwq-j7x9 (path traversal via `@vitest/mocker` redirect mock).
    Verified with the official 4.1.11 artifact: all 371 plugin tests pass,
    `npm ci` installs `vitest@4.1.11`, and `npm audit --audit-level=moderate`
    exits 0 with 0 vulnerabilities.

### Added

- `scripts/docs_check.py`, wired into CI next to the existing i18n check, so the
  docs corruption cannot silently recur. It fails the build when any public doc
  contains double-encoded mojibake, when an English language-switcher link is
  missing or malformed, when a translation is absent, when a
  `Document version` header or `openapi.yaml info.version` drifts from the
  workspace version in `Cargo.toml`, or when a relative doc link is broken.
## [1.5.0] - 2026-08-16

### Removed

- Removed confirmed dead code: the unused `EMPTY_INDEX` constant, the
  test-only `SyncPathFilter::compile` constructor, and several unused test
  imports; the `normalizeSyncPath` export is now module-private. No
  behavior change (DC-PLUGIN-001 / DC-SERVER-API-001 / DC-TEST-001-003).

### Security

- Idempotency request hashing uses byte-string literals instead of
  one-element char arrays, satisfying the newer stable clippy's
  `byte_char_slices` lint so `cargo clippy -D warnings` stays green on
  current toolchains (behavior unchanged).
- Build-only devDependency advisories cleared: `nanoid` pinned to a patched
  version and `postcss` bumped to a patched release (both transitive via the
  vitest/vite toolchain; no runtime impact, no lockfile regeneration).

- Docker self-upgrade overlay hardening: the `updater` network is now
  `internal` (the socket proxy is unreachable from outside and has no
  egress path), the updater container drops all Linux capabilities and
  sets `no-new-privileges`, and `ALLOW_START` is granted explicitly —
  without it the proxy rejected the `POST /containers/{id}/start` call
  `docker compose up` makes, so the profile could never complete. The
  overlay now documents the residual scope of the global `POST` switch
  inherent to docker-socket-proxy (SEC-R3-03). Runtime validation on a
  Linux + Docker host is still required before relying on the profile.
- Privileged updaters (systemd `pkv-sync-update.sh` and Docker
  `docker-updater.sh`) now refuse downgrades and same-version reinstalls:
  the upgrade marker lives in a directory the unprivileged server user
  can write, so a compromised app could previously have root install /
  pin a known-vulnerable old release (SEC-R3-04). The Docker updater also
  moved its previous-tag bookkeeping out of the read-only data mount
  (which made every run abort with EROFS before `compose pull`, i.e. the
  Docker self-upgrade never worked) and validates the recorded tag
  strictly (BUG-R3-10).
- `POST /api/auth/register` now carries its own per-IP request rate limit
  (10/min). The login failure limiter only spends budget on failures, so
  open-registration deployments previously allowed unlimited successful
  account creation - each costing an Argon2 hash and DB writes - from a
  single IP (SEC-R3-05).
- Vault path normalization and `pkvsyncd materialize` tree validation now
  reject Windows-unsafe path components: drive-letter/colon components
  (`C:`, `C:evil.md`), DOS reserved device names (`CON`, `NUL`,
  `COM1`-`COM9`, `LPT1`-`LPT9`, with or without extension), and components
  with trailing dots or spaces. Previously a crafted vault could make
  `materialize` on a Windows host write files outside the output directory
  (SEC-R3-02); materialize also gained a 256-level tree-depth cap matching
  `pkvsyncd verify` (SEC-R3-25).
- Obsidian plugin: the "Migrate from Obsidian Sync" flow now defaults to
  denying hidden paths instead of uploading everything. Other plugins'
  `data.json` files (which commonly hold plaintext API tokens) and `.env*`
  files are excluded; only a safe `.obsidian` core allowlist (app,
  appearance, core-plugins, hotkeys, graph, bookmarks, community-plugins)
  plus non-hidden files sync (SEC-R3-06). The connection fields no longer
  trigger network requests carrying the deployment key over unvalidated
  URLs — `http` to a non-loopback host is refused before any request is
  sent (SEC-R3-08), and every API request now has a 120s timeout so a
  stalled server cannot hang the sync engine forever (BUG-R3-16).
- Admin vault file previews are now capped at 1 MiB (truncated on a UTF-8
  boundary, with a notice in all five admin languages). Previously a vault
  owner could push a near-`max_file_size` text file and have the admin
  "View" page allocate several hundred MB per request (SEC-R3-09).

- `pkvsyncd` now prunes unreachable git objects with a two-week grace
  instead of `--prune=now`, matching git's own recommendation so a
  concurrently-written object is never deleted out from under a ref
  (SEC-R3-07). The deployment hardening guide now documents the
  single-process-per-`data_dir` requirement.

### Fixed

- Obsidian plugin: the vault scan now also walks the `.obsidian` folder
  subtree, so allowlisted `.obsidian` paths (themes, CSS snippets, plugin
  configs) actually sync. Obsidian's `vault.getFiles()` reads the file
  cache, which does not index `.obsidian`, so those files were never
  discovered even when the allowlist matched (issue #1).
- Obsidian plugin: the vault scan no longer retains payloads for the whole
  initial sync. Pending files are re-read only for the current bounded push
  batch, and more than 1000 changes are split across sequential commits
  instead of being rejected. This bounds memory on large mobile vaults
  while preserving the issue #2 fix for unchanged files.
- MCP Streamable HTTP SSE reconnect now subscribes to live events BEFORE
  replaying history (previously a commit landing between the history
  snapshot and the live subscription was lost), and deduplicates commits
  seen by both the replay and the live stream. Reconnecting with a
  `Last-Event-ID` for a multi-vault user now also emits a `lagged` signal
  so the client resyncs vaults whose position a single commit id cannot
  identify (BUG-R3-12/13).
- Graceful shutdown now reaches long-lived SSE connections: the server
  broadcasts a shutdown signal that vault and embedded-MCP SSE streams
  select on, so `axum::serve(...).with_graceful_shutdown(...)` completes
  instead of hanging forever on live EventSource connections (previously
  the process could only be killed with SIGKILL while any client held an
  SSE stream open) (BUG-R3-11).
- Obsidian plugin: conflict-file deletion and server-deletion propagation
  now move files to the system trash instead of deleting them permanently;
  the bulk "Delete conflicts" action (settings tab and command palette)
  requires an explicit confirmation dialog showing the file count
  (BUG-R3-15/17).
- Blob upload bookkeeping now expires: `blob_uploads` rows older than the GC
  grace period (7 days by default) are dropped during the scheduled blob GC,
  so blobs that were uploaded but never referenced by a push become
  reclaimable instead of being protected forever (disk could previously be
  filled without bound by abandoned uploads) (BUG-R3-14). The GC report now
  includes an `expired_uploads` count.
- Vault metadata reconcile no longer deletes `blob_refs` rows for blobs
  that are still referenced by ancestor commits: blob retention now
  follows git object retention, so per-file history restore and vault
  rollback keep working after the scheduled blob GC (previously the
  attachment content was permanently lost once the blob left the HEAD
  tree and the 7-day GC grace elapsed) (BUG-R3-01).

### Performance

- Hot handlers read individual runtime-config scalars (`max_file_size`,
  `enable_history_ui`, `enable_diff_endpoint`, `enable_metrics`, `timezone`)
  via field-level getters instead of cloning the whole `RuntimeConfig` with
  its text classifier and glob vectors (PERF-SERVER-RUNTIME-CONFIG-SNAPSHOT).
- The push preflight collects blob-change candidates in a single pass instead
  of an `any` scan plus a `filter_map` pass (PERF-SERVER-BLOB-CANDIDATES-SINGLE-PASS).
- Conflict resolution for a file now reads kinds only for that file's matched
  conflict pairs and queries once instead of scanning the vault twice
  (PERF-PLUGIN-CONFLICT-SCAN-DUPLICATE).
- The sync engine compiles the exclude/allowlist path matcher once per
  settings value (exact-key cache, no TTL) instead of recompiling globs on
  every pass, folds the scan-pending diff into a single traversal, and defers
  copying the pull path map until the first write (PERF-PLUGIN-MATCHER-CACHE,
  PERF-PLUGIN-SCAN-PENDING-PASSES, PERF-PLUGIN-APPLY-PULL-MAP-COPY).
- The Obsidian Sync migration now snapshots, uploads and pushes per batch,
  releasing each batch's payloads before reading the next, so peak memory is
  one batch instead of the whole vault (previously all file contents and blob
  bytes were held in RAM for the entire migration). Progress stages/counts,
  batch error reporting and the final index are preserved; blob totals are
  derived from path classification before any content is read
  (PERF-PLUGIN-MIGRATION-STREAM).
- MCP `search` and `link_graph` read candidate files in batches of 64
  through a single repo open per batch instead of opening the bare repo and
  spawning a blocking task once per file (N opens -> ceil(N/64)). Budget,
  limit, UTF-8-skip and error decision points are unchanged. Benchmark on a
  200-file repo: 18.7ms batch vs 441ms per-file loop, 23.6x
  (PERF-SERVER-MCP-BATCH-READ).
- Push stats now resolve the parent-commit sizes of all changed paths in one
  repo open (`file_sizes_at`) instead of one open per unique path
  (PERF-SERVER-PUSH-STATS-BATCH).
- Text snapshot hashing now uses `sha256TextWithLength`, producing the SHA-256
  and the UTF-8 byte length from a single `TextEncoder.encode` instead of two
  encodings; identical hash/size/payload semantics (PERF-PLUGIN-HASH-WITH-LENGTH).
- Push batch index updates now apply file upserts and deletions in a single
  index copy instead of two (`markBatch`), halving the per-batch O(N) files
  map copy that a large initial sync (issue #2) hits hardest. Benchmark on a
  20,000-file index: 11.98ms per batch -> 5.93ms (2.0x) (PERF-PLUGIN-INDEX-DOUBLE-COPY).

## [1.4.5] - 2026-06-16

### Security

- Vault restore endpoint now scopes the ownership lookup by user for
  non-admin callers (`find_for_user`), so "vault not found" and
  "someone else's vault" are indistinguishable — closing a timing-based
  IDOR that could enumerate vault ownership (SEC-2024-001).
- Server startup now warns prominently when binding a non-loopback
  address without `[server].public_host` configured, since that state
  silently issues admin cookies without the `Secure` flag and rejects
  CSRF-protected admin POSTs — an operational footgun behind TLS (SEC-R2-005).

### Fixed

- Storage lock no longer panics on mutex poisoning: the four
  `.expect("storage lock mutex poisoned")` calls now recover the guard
  via `PoisonError::into_inner()`, so a prior panic no longer cascades
  into permanent process death (BUG-2024-001).
- Auth rate limiters (`LoginRateLimiter`, `McpAuthRateLimiter`,
  `McpWriteRateLimiter`) no longer panic on config-lock poisoning: the
  eleven `.expect("... lock poisoned")` sites now recover the inner
  value, mirroring the storage-lock fix, so a panicking task can't
  cascade into a process-wide auth rate-limiting outage on the login
  path (BUG-R2-OMIT).
- Inline text apply now closes the TOCTOU window between the dirty
  check and `writeText`: a second read+hash re-check refuses the write
  if the local file changed on disk in the gap, preventing a remote
  push from clobbering an in-flight user edit (BUG-2024-003).
- Idempotency cache writes use `INSERT OR IGNORE`, so a concurrent retry
  re-entering the push idempotency path with the same key no longer hits a
  PRIMARY KEY violation that surfaced as a 500 — the duplicate write is a
  no-op that retains the first response (BUG-R2-002).
- Live push SSE events fall back to the current wall-clock time instead of
  epoch 0 when the git commit timestamp cannot be read, so subscribers no
  longer record or sort 1970 timestamps (BUG-R2-003).

### Performance

- Push event collection passes the text-change path by borrow (`&p`)
  instead of cloning it for the SSE inline event, eliminating one
  `String` allocation per text change (PERF-2024-006).

## [1.4.4] - 2026-06-16

### Changed

- Shared `sharded_blob_path` helper replaces three copy-pasted
  implementations across blob store, materialize, and verify CLIs.
- Vault-ID validation consolidated: `is_valid_vault_id` shared between
  storage and CLI; git-HTTP keeps its stricter UUID-only check renamed
  to `is_uuid_vault_id`.
- `set_login_rate_limit` and `set_history_flags` delegate to the
  existing `write_kv_batch` helper instead of inlining SQL loops.
- Blob-pointer JSON parsing unified into a single `BlobPointerJson`
  struct shared by pull, events, and materialize (also eliminates
  per-blob `serde_json::Value` allocations — PERF-4).
- Plugin migration exclusion reuses `HARD_EXCLUDE_GLOBS` from the
  exclude module; `isTextPath` extracted to shared util.
- `RuntimeConfigCache` inner field narrowed from `pub` to `pub(crate)`.
- Eight single-field `RuntimeConfigRepo` trait setters removed; callers
  migrated to the batch `set_admin_settings` writer.
- `format.test.ts` moved from `plugin/src/` to `plugin/tests/`.

### Performance

- Hard-exclude glob matcher hoisted to a module-level singleton,
  avoiding recompilation on every scan cycle.
- `wordDiff` tokenizer regex hoisted to module scope with `lastIndex`
  reset, removing per-call `new RegExp` overhead.
- `applyPull` short-circuits when the pull response carries no file
  changes, skipping the vault scan and Map clone.
- `toHex` uses pre-allocated array with `join` instead of `+=`
  concatenation.
- `path::normalize` skips backslash replacement when the input contains
  none, avoiding an allocation on the common (non-Windows) path.
- `tree_entries_recursive` pre-sizes its output vector with the
  top-level tree entry count.
- Push skips blob-candidate collection when the changeset has no blob
  entries.
- Pull fetches the current and base tree maps in a single blocking task
  instead of two separate `open_bare` + full-tree walks.
- Plugin `sha256TextWithLength` computes hash and byte length from a
  single UTF-8 encode, avoiding a redundant re-encode of pulled and
  inline-applied text content.
- MCP search matcher uses `memchr` to fast-locate the needle's first
  byte before verifying the full case-insensitive match.
- `RuntimeConfig::set_text_extensions` centralizes extension updates so
  the derived text classifier can never diverge from the source list.
- Settings tab caches the conflict-file count with a short TTL instead
  of re-scanning the whole vault on every panel render.

## [1.4.3] - 2026-06-15

### Fixed

- Supervised background tasks (update checker, metrics refresh) are now
  aborted on graceful shutdown instead of leaking indefinitely.
- Stale DashMap entries (push locks, SSE counters, vault-path filter
  cache) are periodically pruned alongside rate-limiter cleanup.
- Auto-merge correctly distinguishes missing Git objects (unmergeable)
  from transient Git errors (500) instead of swallowing all failures.
- `pkv verify` reports corrupt database blob refs as warnings instead of
  aborting, and caps recursive tree walks at depth 256 to prevent stack
  overflow on malformed repos.
- Idempotency cache is now always written after a failed metadata
  transaction, closing a narrow window where a retry could double-apply
  a push.
- MCP token validity cache entries are bounded by expiry so stale tokens
  cannot persist beyond their lifetime.
- Backup snapshots are serialized with storage writes to prevent
  interleaved I/O from producing corrupt snapshot files.
- SSE event timestamps are aligned to server wall-clock at emit time,
  fixing drift when events queued behind slow subscribers.
- Plugin SSE commit events are validated before processing; malformed
  payloads are dropped instead of crashing the sync loop.
- Binary files are rejected from text auto-merge instead of producing
  garbled content.
- Plugin rehashes scanned files against the local index on startup so
  edits made while the plugin was unloaded are detected.
- Requested upgrade versions are normalized before comparison so
  `v1.4.3` and `1.4.3` are treated identically.
- Rollback history is protected from concurrent overwrites during rapid
  push retries.
- CLI materialize writes through a staging directory and renames
  atomically, preventing partial file trees on interrupt.
- Concurrent text file creates on different devices are preserved via
  conflict-file promotion instead of last-write-wins.

### Removed

- Dead helper `format_share_url` and unused `default_server_name` field
  removed from server.
- Eight unused i18n keys removed from all five plugin locales.
- Unused `export` modifiers removed from internal plugin types.
- Dead `COPY` layers for plugin assets removed from Dockerfiles.

## [1.4.2] - 2026-06-15

### Security

- Obsidian plugin credentials are removed from synced plugin data, legacy
  secret-bearing sync indexes are discarded, and desktop builds seal the
  local auth envelope with Electron safeStorage when available while migrating
  older plaintext localStorage entries.
- Git smart HTTP now advertises only the main vault ref, times out
  upload-pack processes, expires stale reflogs, and prunes unreachable objects
  after vault pushes so hidden history is not retained indefinitely.
- Vault path handling now uses a shared storage guard at service-level sinks,
  and blob hashes are rejected before reaching storage paths.
- Admin and auth edges are tightened: setup requires the CSRF cookie, trusted
  proxy proto parsing is constrained, generated token pages are not cached,
  limiter state survives successful logins, and admin-role changes invalidate
  older token epochs.
- Plugin update assets must remain on the trusted server origin or carry
  verified GitHub release checksums before the plugin writes them locally.

### Fixed

- Restoring from backup runs pending metadata migrations after copying the
  database into place.
- SSE replay now reports unreachable `Last-Event-ID` commits as lagged instead
  of silently treating the stream as current.
- Plugin package metadata keeps `package-lock.json` aligned with the package
  version and pins the Obsidian API package to `1.12.3`.

## [1.4.1] - 2026-06-14

### Security

- Container images (`Dockerfile`, `Dockerfile.release`) now ship a runtime
  `HEALTHCHECK` against `/api/health`, so orchestrators detect an unhealthy
  server instead of silently routing to it.
- The bundled Caddy reverse proxy now sets HSTS, a content-security-policy,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and
  `Permissions-Policy`, and caps request bodies at 110 MB (matching the nginx
  example).
- Docker Compose and Traefik examples no longer float on `:latest`; the app
  image defaults to a pinned release tag and `caddy`, `traefik`,
  `docker-socket-proxy`, and `docker` CLI images are pinned to exact versions.
- MCP tool and SSE transport errors no longer leak raw internal messages
  (closed database pool, connection strings); intended public tool errors pass
  through, everything else returns a generic message.
- Vault file reads in the admin UI sanitize Git errors before display, and
  the admin language-switch routes require an authenticated session.
- `change_password` returns the same error whether the user is missing or the
  current password is wrong, preventing user enumeration.
- The `move_file` MCP tool now consumes a write rate-limit token before
  validating binary/UTF-8 content, so rejected moves cannot bypass the limit.
- Backup artifacts are written with owner-only permissions, release asset URLs
  are validated before download, and verify blob hashes are validated before
  path construction.

### Fixed

- Resolving a conflict from the file menu or the conflicts list now triggers
  the push debouncer immediately instead of waiting for the next debounce
  window.
- Async diff, history, and conflict-resolve modals no longer render into a
  detached DOM after the modal is closed (race guard via load generation).
- Restore-confirmation text is now formatted with the shared i18n formatter,
  so filenames or timestamps containing `$&`, `$'`, or `$$` no longer
  corrupt the rendered text.
- The Chinese (`zh`) translation bundle now ends with `satisfies typeof en`,
  restoring compile-time type checking like the other locales.

### Changed

- Server-side rate limiting, idle event-subscriber pruning, bounded
  auto-merge diff inputs, bounded inline pull payloads, supervised background
  loops, and preservation of server-declared text extensions harden the
  plugin/server against resource exhaustion and config drift.

## [1.4.0] - 2026-06-13

### Added

- Non-overlapping concurrent edits within the same line now merge automatically
  at the character level, further reducing conflict files.
- Opt-in, notify + one-click self-upgrade for systemd and Docker deployments,
  with automatic rollback if the upgraded server fails its health check. The
  server itself stays unprivileged — a separate updater (a root systemd path
  unit, or a default-off Docker `updater` compose profile reaching the daemon
  only through a scoped socket proxy) applies the change. Clicking **Upgrade
  now** in the admin panel only records the request; nothing upgrades until an
  updater is enabled.

## [1.3.2] - 2026-06-13

### Fixed

- Login and device identity no longer reset when you manually replace the
  plugin folder — auth state (device ID, token, server URL, deployment key,
  user ID) now lives in Obsidian's device-local storage instead of
  `data.json`. A one-time, crash-safe migration moves existing installs over
  automatically on first load.

### Changed

- Minimum Obsidian version is now 1.8.7 (required for the device-local storage
  API).

## [1.3.1] - 2026-06-12

### Changed

- Redesigned diff rendering (GitHub-style split view with word-level
  highlights) and file history layout (primary action + overflow menu).

## [1.3.0] - 2026-06-12

### Added

- True auto-merge via push-first sync protocol: concurrent edits to different
  lines of the same file now merge automatically on both devices with zero
  conflict files.
- Per-file `merge_outcomes` field in the push response, reporting `clean`,
  `merged`, or `conflict` for each file in a stale push.
- Delete-vs-modify merge: when one device deletes and another modifies the same
  file, the modification is kept and the delete is dropped (reported as a
  conflict).
- Blob merge: concurrent blob upserts follow the same three-way decision table
  as text files.

### Fixed

- Silent loss of remotely-merged lines after a server-side auto-merge. The
  client now never advances its head past a merge commit it has not yet pulled,
  ensuring merged content is always backflowed before the index catches up.

### Changed

- Modularized sync internals: server `service/sync.rs` split into focused
  modules (`push`, `pull`, `merge_apply`, `events`, `reconcile`, `paths`,
  `blobs`); plugin `main.ts` extracted into `commands`, `SyncStatusBar`, and
  `SyncOrchestrator`.
- Upgraded bundled libgit2 to 1.9.4 via git2 0.20.4, resolving two
  dependabot security alerts (GHSA for buffer dereference undefined behavior).

### Security

- Upgrade bundled libgit2 to 1.9.4 via git2 0.20.4 (fixes CVE in libgit2 <1.9).

## [1.2.3] - 2026-06-11

### Changed

- Detect the device platform with the Platform API instead of the user agent,
  and look up folders with APIs available on the declared minimum app version.
- Drop the redundant plugin-ID prefix from command IDs. Custom hotkeys bound to
  the old command IDs must be rebound once.
- Resolve lint warnings flagged by the community directory: floating promises,
  unused catch bindings, `globalThis` usage, and the `builtin-modules` build
  dependency.

## [1.2.2] - 2026-06-11

### Changed

- Drop the word "Obsidian" from the plugin manifest description to satisfy the
  community directory's metadata rules.
- Ship the plugin source tree in the store mirror repository alongside release
  artifacts, as required by the directory's open-source check, and accept issue
  reports on the mirror.
- Size plugin modals with dedicated modal classes instead of `:has()` selectors
  and replace `!important` paddings with higher-specificity rules.

## [1.2.1] - 2026-06-10

### Security

- Generalize Git HTTP Basic authentication failures and deduplicate MCP auth
  sanitization so credential states are not exposed through response text.
- Preserve hidden and excluded path boundaries in MCP write/move flows, reject
  conflicting normalized write/delete paths, and harden blob symlink probes.
- Clamp oversized MCP JSON request bodies and keep write rate-limit tokens from
  being consumed by invalid move sources.

### Fixed

- Record the actual moved text size in activity logs, show real vault counts
  and last-sync timestamps in admin user detail views, localize duration labels
  across all shipped languages, and store vault names after trimming.
- Replace unsafe plugin vault-settings access and gate production warning logs
  behind debug-only logging.

### Performance

- Mutate Git commit trees incrementally, update push metadata without full tree
  walks, cache vault filters/token checks/pointer detection, and avoid
  unnecessary full-tree scans in MCP and sync paths.
- Batch pull-side file reads, reconcile vaults concurrently with bounds, reuse
  plugin sync scans, use conditional pulls, parallelize plugin vault scans, and
  cache timestamp formatters.

## [1.2.0] - 2026-06-09

### Added

- Add the `write_files` MCP tool for atomic multi-file text writes and deletes
  in one optimistic-concurrency commit.
- Add the `move_file` MCP tool for history-preserving text file renames and
  moves in LLM-maintained wiki workflows.

## [1.1.1] - 2026-06-09

### Security

- Keep generated auto-merge conflict sidecars visible on read and MCP surfaces
  even when their filenames match user exclude globs.
- Harden authentication, authorization, path, Git, and database edge cases,
  including generic MCP auth errors, neutral rate-limit release on internal MCP
  auth failures, rightmost trusted-proxy `X-Forwarded-For` handling, atomic
  password changes, atomic invite registration, strict Git OID parsing, and
  private SQLite file permissions on Unix.
- Preserve filtered-path guarantees for read and diff surfaces while documenting
  the internal helper precondition.

### Fixed

- Return admin template render failures as internal errors instead of panicking.
- Log orphaned vault storage paths when vault deletion removes the database row
  but filesystem cleanup fails.
- Bound low-level Git change-list and tree-recursion work, clamp MCP JSON body
  limits, reject generated backslash paths, reject symlinked blob files, and
  normalize `link_graph` path prefixes.

## [1.1.0] - 2026-06-08

### Added

- Add `link_graph` and `changes_since` MCP tools for LLM-maintained wikis.

### Security

- Hide SyncPathFilter-rejected paths from MCP read tools (`read_file`,
  `read_file_at_commit`, `list_files`, `search`, plus the new `link_graph`
  and `changes_since` tools), closing the REST-only visibility gap from
  1.0.13.

## [1.0.14] - 2026-06-07

### Security

- Apply the real client IP (honoring `trusted_proxies`) to the standalone MCP
  HTTP transport so rate-limit and auth-failure buckets are no longer collapsed
  to the reverse-proxy IP, matching the embedded transport.
- Release unresolved authentication attempt reservations neutrally so cancelled
  or aborted requests no longer consume the per-IP failure budget; genuine
  authentication failures are still attributed explicitly.

### Fixed

- Preserve auto-merge conflict sidecars even when their generated name matches a
  configured `extra_exclude_globs` pattern or contains percent-escaped
  characters, so the losing edit is no longer silently dropped.
- Derive the MCP HTTP request body limit from `max_file_size` (plus JSON
  encoding overhead) and validate the request content type, so `write_file`
  payloads up to `max_file_size` are no longer rejected before reaching the
  tool's size check.

## [1.0.13] - 2026-06-05

### Security

- Bound rollback reachability checks so deep vault histories cannot monopolize
  blocking Git worker threads.
- Apply the setup-grade strong password policy to public registration and
  self-service password changes, matching Admin-created and Admin-reset
  passwords.
- Hide paths rejected by `SyncPathFilter` from file read, file history, diff,
  and commit-list API surfaces.
- Strip invisible/control-style Unicode from device names before using them in
  sync metadata and commit messages.
- Bound pull responses for very large vault trees and validate vault names
  after trimming whitespace.

### Performance

- Rebuild vault metadata and blob references from tree-provided blob pointer
  hashes without per-file Git reads.
- Batch blob reference repair and blob-upload cleanup work in push/reconcile
  paths.
- Use direct token ownership lookups for self-service and admin token revoke
  paths.
- Avoid extra filesystem stat calls in blob GC hash listing.
- Combine Admin system count queries and make strong password validation a
  single-pass scan.
- Deduplicate SSE-aware middleware rejection helpers and remove unused MCP auth
  limiter code.

## [1.0.12] - 2026-06-05

### Security

- Require the same strong password policy for Admin API and Admin WebUI user
  creation/reset flows as first-run setup: at least 12 characters with
  uppercase, lowercase, and a digit.
- Keep admin token-list responses to public token metadata only; user id,
  expiry, and revoked timestamps are no longer returned by that endpoint.
- Reject abnormal push metadata earlier, including `Idempotency-Key` values
  above 256 bytes and `device_name` values with control characters.
- Clamp blob upload request bodies to the hard blob storage cap even when
  runtime `max_file_size` is configured higher.
- Harden MCP reads and searches with binary response and total search-byte
  budgets while preserving the existing write limiter.
- Tighten SSE subscriber counter release and other reviewed edge cases around
  redirects, conflict fallback paths, and rate-limiter pruning.

### Performance

- Trim reviewed server hot-path overhead around admin/session queries,
  Git/SSE bookkeeping, blob access, merge handling, and MCP list/search tools.

## [1.0.11] - 2026-06-05

### Security

- Hide raw Git storage errors from push conflict responses and rollback errors
  so server filesystem paths and Git internals are not returned to clients.
- Add hard limits for normalized vault paths, blob storage reads/writes, glob
  filter compilation, and abnormal push `device_name` payloads.
- Make auto-merge conflict filenames unique even for same-second edits from the
  same device and path.
- Refresh rollback metadata and current blob references after moving HEAD so
  vault stats and blob garbage collection reflect the restored tree.
- Require configured `public_host` before serving absolute plugin manifest asset
  URLs, and stop writing deployment keys into startup logs.
- Return a generic blob-not-found error when a hash is not referenced by the
  requested vault.

## [1.0.10] - 2026-06-05

### Fixed

- Switch Rust coverage collection in CI to tarpaulin's LLVM engine and refresh
  the documented coverage baseline after the default ptrace engine segfaulted
  in otherwise passing Ubuntu admin integration tests.
- Align Admin WebUI settings section headers with the rest of the Working Paper
  panel style.
- Add Admin WebUI confirmation dialogs for vault deletion, user disable, and
  admin demotion; rejected self-disable and last-admin demotion attempts now
  return localized Admin HTML feedback instead of a bare JSON error page.
- Normalize vault/file detail headers across Admin file browsing, file preview,
  diff, and per-vault settings pages.

## [1.0.9] - 2026-06-04

### Fixed

- Harden findings from the v1.0.9 security audit, including reviewed rate-limit
  boundaries, account-state handling, and release metadata alignment.
- Keep package, OpenAPI, and public release metadata on version `1.0.10` for
  the patch line.

## [1.0.8] - 2026-06-03

### Fixed

- Reject file/directory path conflicts in Git tree construction so pushes
  cannot silently replace a file with a directory prefix, or the reverse.
- Check vault ownership before acquiring the per-vault push lock, and filter
  auto-merge conflict paths through the same push path policy as ordinary
  changes.
- Protect pending blob uploads from garbage collection and avoid reading whole
  blob files only to compute freed size.
- Hide disabled-account state from bearer authentication, rate-limit failed
  bearer/MCP/Git HTTP/admin/account attempts, and cap device token lifetime at
  365 days.
- Precheck MCP write content size and validate vault names, device names,
  invite expiry, and unique constraint handling more strictly.
- Secure expired session cookies and expire Admin sessions after password
  resets.

## [1.0.7] - 2026-06-02

### Fixed

- Revalidate main vault SSE streams while they are open so revoked tokens or
  disabled accounts stop receiving live commit events and inline text content.
- Preserve vault push-lock identity during deletion while other guards or
  waiters still hold the lock.
- Wake the runtime update-check loop immediately when Admin WebUI settings
  change.

## [1.0.6] - 2026-05-28

### Added

- Add opt-in embedded MCP HTTP transport for `pkvsyncd serve`; set
  `[mcp].embed_in_serve = true` to mount `/mcp` on the main server port while
  keeping the same deployment-key and bearer-token checks.

### Changed

- Make update-check enabled state and interval runtime-editable from the Admin
  WebUI. `config.toml` still seeds fresh databases, while `[update_check].repo`
  remains a static deployment setting.
- Omit `config.toml` from CLI backups by default; use `--include-config` only
  when the backup location protects deployment keys and local secrets.

### Fixed

- Preserve committed push metadata and blob references when post-commit
  metadata repair hits transient failures.
- Revalidate MCP SSE bearer tokens during long-lived streams.
- Cap inline SSE payloads, avoid SSE counter underflow, coordinate scheduled
  reconcile with vault push locks, and time out stuck vault push locks.
- Reduce setup/login metadata leakage, prune limiters off the async runtime,
  and hide disabled-account state from Git HTTP authentication.

## [1.0.5] - 2026-05-27

### Performance

- Trim low-risk server and plugin overhead from the v1.0.4 performance review:
  narrower token/user queries, batched cleanup deletes, hot-path SQLite indexes,
  cached plugin update/history helpers, reduced duplicate utility code, and
  leaner dependency feature sets.

## [1.0.4] - 2026-05-27

### Fixed

- Address second-pass Admin and plugin review findings: safer IPv6 activity IP
  masking, CSP-compatible user filtering, accurate invite statistics,
  self-demotion session cleanup, table scrolling without clipping panels, and
  stronger plugin update recovery.
- Tighten regression coverage for plugin watchers, unspecified IPv6 server
  URLs, plugin diff semantics, invite counters, and reviewed Admin behavior.

### Performance

- Reduce small blocking filesystem checks in blob storage, avoid repeated path
  lowercase allocations in text classification, and reuse already downloaded
  non-inline text content during plugin pulls.

## [1.0.3] - 2026-05-27

### Fixed

- Harden setup CSRF, admin rollback identity handling, activity metadata,
  resource pruning, user serialization, and CLI materialize vault ID
  validation.
- Restore Admin WebUI styling and usability details after the Working Paper
  refresh, including localized templates, warning panels, table scrolling,
  focus shapes, dashboard collection behavior, and activity IP masking.
- Improve Obsidian plugin behavior and review ergonomics: clear unload sync
  timeouts, debounce blur syncs, reject unsafe unspecified HTTP server URLs,
  and enlarge split diff modals for code-review-style reading.

## [1.0.2] - 2026-05-26

### Fixed

- Polish localized Admin WebUI surfaces across the five supported languages,
  including page headers, vault/user/detail views, settings forms, and token
  management copy.
- Show Admin footer version information instead of a live clock, and remove the
  unused footer clock updater.
- Keep device token secrets one-time only: existing token rows now show stable
  fingerprints instead of raw token material.
- Replace decorative placeholder marks in Admin user/device lists with useful
  vault count and last-sync metadata.

## [1.0.1] - 2026-05-26

### Fixed

- Restore clearer Admin WebUI control affordances in the Working Paper design,
  including buttons, icon actions, form controls, segmented choices, and danger
  actions.
- Improve Admin WebUI responsive controls and icon semantics for the sidebar,
  mobile menu, close action, rollback action, and user avatars.

## [1.0.0] - 2026-05-25

**PKV Sync 1.0** is the first stable release. It freezes the documented
public `/api/*` contract in `public-docs/openapi.yaml`, establishes semantic
versioning for the 1.x line, and consolidates the storage schema into a single
v1 SQLite baseline for fresh 1.x deployments.

### Added

- Stable public REST contract, published as OpenAPI 3.0 with experimental
  surfaces explicitly marked.
- Five-language public documentation set: English, Simplified Chinese,
  Traditional Chinese, Japanese, and Korean for README, security policy, and
  all public Markdown guides.
- 1.0 upgrade notes that document the supported 0.x to 1.0 path: back up,
  export or materialize vault data, start a fresh 1.0 data directory, then
  import or push content into the new server.

### Changed

- Server, plugin manifest, package metadata, lock files, Docker/release
  documentation, and public docs are aligned on version `1.0.0`.
- SQLite migrations are squashed into `0001_initial.sql` as the v1 baseline.
  Published 1.x migrations after this baseline are append-only.
- Admin Web UI and the Obsidian plugin now expose a single theme-mode button
  that cycles through automatic, light, and dark modes.
- Admin language selection uses a compact dropdown, and plugin language
  selection remains usable for longer localized language names.
- Activity rows now label the vault column as "Vault" instead of "Detail".
- Manual light/dark mode in the Obsidian plugin now wins over the current
  Obsidian app theme.
- Admin Web UI and Obsidian plugin adopt a unified "Working Paper" visual
  design: ink-on-vellum palette with a terracotta accent, monospaced
  metadata labels, a `[PKV/SYNC]` wordmark, page-load reveal animation,
  and a discreet colophon footer.
- README rewritten across all five languages to lead with what PKV Sync
  is in plain language; reference material (full CLI surface, HTTP API
  contract, operations runbook, configuration table, versioning policy)
  is now linked out to the existing `public-docs/*` manuals.
- Plugin and admin language strings are self-contained per locale:
  `zh-Hant` no longer inherits Simplified Chinese text, and `ja`/`ko` no
  longer fall back to English on a handful of strings.

### Fixed

- Per-vault push locking no longer serializes through a global mutex.
- SSE reconnect subscribes before replay, closing the window where commits
  created during reconnect could be missed.
- Pull and upload-check hot paths avoid avoidable blocking and repeated work
  for large vaults.
- Plugin self-update writes are post-write verified and recover from leftover
  temporary or backup files on startup.
- Background settings writes in the plugin partial-merge only their own fields,
  avoiding clobbering concurrent settings edits.
- Plugin vault scans skip rehashing unchanged files when file metadata proves
  the cached hash is still current.
- Vault name uniqueness is enforced by SQLite instead of a race-prone
  list-then-check path.
- MCP vault listing reads vault heads concurrently and no longer carries
  unused public-config code.
- Queued pushes re-check vault ownership after acquiring the per-vault push
  lock, so deleting a vault cannot be followed by a stale push that recreates
  orphaned git storage.

### Security

- Security policy now defines supported versions, disclosure channels, and
  response targets for the 1.x line.
- Release documentation now explicitly states that 0.x is unsupported after
  the 1.0 release.

### Breaking

- 1.0 uses a new v1 SQLite migration baseline. Existing 0.x `metadata.db`
  files are not supported for in-place upgrade by the 1.0 binary or container.
  Follow `public-docs/upgrade-notes-v1.0.md` before starting 1.0 against
  production data.

## [0.8.4] - 2026-05-24

### Fixed

- **Plugin no longer wipes user-configured `extraExcludeGlobs` on every
  config refresh**: the server config endpoint never emits
  `extra_exclude_globs`, but the plugin previously read it as `?? []` and
  silently reset the user setting. The field has been removed from the
  plugin/server contract; the per-vault `extra_sync_globs` allowlist remains
  the live path.
- **SSE reconnect with `Last-Event-Id` no longer misclassifies attachments
  as text**: the replay path now parses the `pkvsync_pointer` JSON marker
  and emits `kind: "blob"` with `blob_hash` + real `size` instead of
  reporting every replayed change as `text_ref` with the JSON pointer
  length. Clients reconnecting after a network blip will now fetch
  attachments through the right code path again.
- **Background update check no longer clears a known available-update
  banner on a transient GitHub failure**: only `Ok(Some(_))` overwrites
  the status; rate-limit / 5xx responses leave the previous banner intact
  until the next successful tick.
- **First-run setup wizard creates the first admin atomically**: rebuilt
  on top of a new `UserRepo::create_first_admin` that uses
  `INSERT ... WHERE NOT EXISTS (SELECT 1 FROM users WHERE is_admin = 1)`,
  so two concurrent `/setup` POSTs from different IPs can no longer both
  pass the `count_admins() == 0` check and create two admin rows.
- `/api/vaults/:id/files/:path` blob response avoids an extra `Vec<u8>`
  copy for large attachments; both arms now return `Bytes` directly.
- Plugin SSE reconnect backoff resets as soon as the response is OK,
  rather than waiting for the first commit event. An open-then-immediately-
  closed stream no longer leaves the next reconnect pinned at 30 s.
- Plugin no longer double-registers poll/fallback timers with Obsidian's
  `registerInterval` while still clearing them manually, so rebuilding the
  sync engine across settings edits no longer accumulates stale auto-clear
  entries.
- Admin dashboard now translates `extra_exclude_globs` and its hint into
  Japanese and Korean instead of falling back to English.

### Added

- **Admin dashboard "Sync Status" card now reflects live state**: total
  SSE subscribers across all vaults, the most recent `sync_activity`
  timestamp, and a three-state badge (live / idle / quiet) replacing the
  previous static "All systems healthy" placeholder.
- **Admin dashboard "Version" card** showing the running server version,
  "Up to date" or `v{latest} available` derived from the background
  update check, and the relative time of the last successful update-check
  HTTP roundtrip. The card is always visible, so operators can confirm
  the update-check pipeline is alive even when no newer release exists.
- New `VaultEventBus::total_subscribers()` aggregate used by the
  dashboard, plus a regression test that asserts the legacy
  "All systems healthy" placeholder is not rendered.

## [0.8.3] - 2026-05-24

### Fixed

- Relaxed the global `Referrer-Policy` from `no-referrer` to `same-origin`
  so first-run setup and admin form POSTs are no longer blocked by
  browsers serializing `Origin: null` per the Fetch spec under
  `no-referrer`. CSRF stays strict — `Origin: null` is rejected by a
  dedicated regression test.

## [0.8.2] - 2026-05-23

### Fixed

- Kept setup wizard CSRF aligned with the configured public HTTPS origin so
  `public_host = "sync.example.com"` works behind reverse proxies that forward
  the backend scheme as HTTP.
- Clarified `public_host` docs in README and deployment hardening guides.

## [0.8.1] - 2026-05-23

### Security

- Hardened the bundled plugin manifest endpoint so asset URLs use configured
  `public_host` when available and no longer trust unverified
  `X-Forwarded-Proto` request headers.
- Added the deployment key middleware to MCP Streamable HTTP transport, while
  keeping bearer-token authentication for MCP user authorization.
- Added default security response headers for clickjacking, MIME sniffing,
  referrer, CSP, and HSTS when `public_host` is configured.
- Normalized MCP file paths before read, write, and delete operations.
- Included MCP write limiter cleanup in the periodic limiter pruning task.

### Documentation

- Updated README, OpenAPI, CLI reference, MCP how-to, user manuals, and
  deployment hardening docs to match the current MCP write, deployment-key, and
  plugin self-update behavior.

## [0.8.0] - 2026-05-23

### Added

- **First-run setup wizard**: opening a fresh PKV Sync server in a browser now
  shows a setup page where the operator chooses a username and password for the
  first administrator account. No more random passwords printed to stderr or
  container logs.
- **Server update check**: the admin dashboard shows a banner when a newer PKV
  Sync release is available on GitHub. Checks run every 24 hours by default;
  air-gapped deployments can disable them with `[update_check] enabled = false`.
- **`pkvsyncd upgrade` CLI**: downloads the latest release binary side-by-side
  as `pkvsyncd.new`, verifies SHA-256 from `SHA256SUMS`, and prints
  systemd/manual swap instructions. Docker and Kubernetes deployments are
  detected and redirected to image-pull guidance.
- **Plugin update check and self-update**: the Obsidian plugin settings panel
  shows when a newer plugin version is available, preferring the connected PKV
  Sync server's bundled plugin assets and falling back to GitHub releases.
  "Update now" downloads, verifies, and writes plugin assets, then prompts for
  an Obsidian reload.
- **Server `/api/plugin-manifest` endpoint**: lets authenticated plugin clients
  discover the server's bundled plugin version, SHA-256 hashes, and download
  URLs for `main.js`, `manifest.json`, and `styles.css`.

### Changed

- **BREAKING for first-time deployments only**: on a fresh database, the server
  no longer auto-creates an `admin` user with a random password. The first
  browser request redirects the operator through the setup wizard. Existing
  deployments with at least one admin user seal setup immediately at boot and
  are not affected.
- **Setup-required API state**: when the server has no admin users, `/api/*`
  returns `503 Service Unavailable` with `error.code = "setup_required"`. The
  plugin surfaces this as a setup-required notice.

## [0.7.0] - 2026-05-23

### Added

- Vault-level rollback: `POST /api/vaults/:id/restore` moves a vault HEAD to
  a selected historical commit after typed vault-name confirmation. The
  Obsidian history modal exposes "Rollback to here", the Admin WebUI exposes
  rollback controls from vault history, and `vault_rollback` activity records
  `from_commit` / `to_commit` for audit.
- Rollback SSE events: subscribed clients receive `kind: "rollback"` with the
  old and new commit ids, then perform a full pull so every device aligns with
  the restored vault state.
- Obsidian Sync migration: the plugin command "Import current vault to PKV Sync"
  scans the current vault, skips Sync internals, workspace/cache/trash/git and
  PKV plugin files, creates a new PKV Sync vault, uploads text and binary files
  in batches, and records the migration as the first PKV Sync commit.
- Public migration guide for moving current files from Obsidian Sync to PKV
  Sync in English, Simplified Chinese, Traditional Chinese, Japanese, and
  Korean.
- Prometheus counter `pkv_vault_rollback_total`.

### Changed

- `VaultEvent` JSON now carries a `kind` field. Normal commit events continue
  to include the existing `changes` array, while rollback events carry
  `from_commit` and `to_commit`.
- Admin documentation no longer describes the Admin WebUI history surface as
  read-only for rollback, and now points operators to the available rollback
  controls.

## [0.6.0] - 2026-05-23

### Added

- Text three-way auto-merge for stale text pushes. When two devices edit the
  same text file from different baselines, PKV Sync now tries a git-style line
  merge before falling back to conflict files. Clean disjoint edits are merged
  automatically, while overlapping edits create `.conflict-*` files containing
  `<<<<<<< local`, `=======`, and `>>>>>>> remote` markers for manual
  resolution.
- Admin runtime setting `enable_auto_merge` defaults on and can disable the
  auto-merge path when operators need the previous conflict behavior.
- Obsidian conflict resolution now recognizes conflict files with merge markers,
  previews marker blocks, opens them in the editor, and lets users mark them
  resolved after the markers are removed.
- MCP write tools `write_file` and `delete_file` create, update, or delete vault
  files through the normal sync pipeline with optimistic `parent_commit` checks.
  Stale MCP writes return the current head instead of overwriting newer data.
- MCP writes are rate-limited per token and vault at 60 writes per minute and
  successful writes are recorded as `mcp_write` or `mcp_delete` activity.
- Traditional Chinese, Japanese, and Korean coverage for the Obsidian plugin,
  admin WebUI, and public documentation. Japanese and Korean are marked as
  review-needed community translations.
- CI now runs `scripts/i18n_check.py` to keep plugin language key coverage
  aligned, and the Grafana dashboard includes an auto-merge success-rate panel.

### Changed

- MCP documentation now describes write tools, optimistic concurrency, write
  rate limiting, audit logging, and the fact that AI-driven writes enter git
  history.
- Public documentation language switchers now include English, Simplified
  Chinese, Traditional Chinese, Japanese, and Korean variants.

## [0.5.3] - 2026-05-22

### Fixed

- Active device tokens no longer silently expire on the 90-day mark. Every
  authenticated request now extends token expiry by 90 days from the request
  time, while idle devices still expire after 90 days without use.
- SSE subscriber limits are now enforced per user, with a default cap of 16
  concurrent subscribers per user and a global ceiling of 1024. One
  authenticated client can no longer exhaust the shared SSE quota for every
  other user.

## [0.5.2] - 2026-05-22

### Changed

- Reduced redundant CI work by removing duplicate plugin verification steps
  already covered by the package and coverage jobs.
- Reused compiled plugin path matchers across scan and pull filtering passes,
  and reduced SHA-256 hex conversion allocation overhead.
- Shared plugin API path segment encoding between history and sync clients.
- Batched server blob reference and upload availability checks during sync
  pushes.
- Removed an unused vault settings repository lookup.

## [0.5.1] - 2026-05-21

### Fixed

- Added abuse protection for authenticated sync API routes and MCP Streamable
  HTTP requests.
- Scoped idempotency cache keys by user, vault, and route, with a migration for
  existing deployments.
- Cleaned up vault event subscriptions when a vault is deleted.
- Hardened plugin glob character-class handling so regex escapes are treated as
  literals.
- Rejected insecure non-loopback SSE URLs before sending credentials.
- Clamped server-provided sync debounce values and filtered server-provided text
  extensions against the plugin allowlist.
- Flushed pending plugin sync work during Obsidian unload.
- Required admin authentication for metrics, capped SSE subscribers and replay
  history, hid internal error details, preserved registration rate-limit budget,
  validated Git HTTP vault ids, and normalized admin session and language
  redirect behavior.

### Security

- Documented that the Obsidian plugin stores the active device token and
  deployment key in vault-local plugin data and that the file should be treated
  as sensitive.
- Added regression coverage confirming push JSON bodies remain protected by
  Axum's default body limit.

## [0.5.0] - 2026-05-21

### Added

- Prometheus `/metrics` endpoint gated by the `enable_metrics` runtime setting
  and deployment key, with counters and gauges for HTTP traffic, sync activity,
  SSE subscribers, token/vault totals, repository size, and blob GC activity.
- Grafana dashboard template for the PKV Sync metrics surface under
  `deploy/grafana/`.
- `pkvsyncd backup`, `pkvsyncd restore`, and `pkvsyncd verify` operator CLI
  subcommands for consistent snapshots, restore validation, blob hash checks,
  orphan blob reporting, and git repository verification.
- Rust and plugin coverage reporting in CI, with an Ubuntu-only tarpaulin run,
  Vitest V8 coverage, public coverage baselines, uploaded artifacts, and a
  no-regression gate that allows at most a 5 percentage point drop.

### Changed

- Documentation now recommends the operational backup, restore, and verify CLI
  flow instead of manual data-directory copies.
- Obsidian SSE handling now keeps Last-Event-ID state inside the fetch event
  client and reconnects automatically with exponential backoff.

## [0.4.1] - 2026-05-20

### Fixed

- Obsidian SSE subscriptions now reconnect automatically with exponential
  backoff after network changes, restoring realtime sync without restarting
  Obsidian or saving settings.
- Obsidian plugin settings layout is less cramped and uses more consistent
  control sizing.
- Server blob pushes now require blobs to be uploaded or already referenced by
  the same vault, preventing cross-vault blob grafting by known hash.
- Git smart HTTP `upload-pack` responses are streamed instead of buffered in
  memory.
- MCP search results are capped server-side, and MCP blob reads now require
  the blob to be referenced by the requested vault.
- Materialize rejects malformed blob pointer hashes instead of trusting pointer
  data.

## [0.4.0] - 2026-05-19

### Added

- `pkvsyncd mcp` starts a read-only MCP server for vault access through stdio
  or stateless Streamable HTTP. Tools include `list_vaults`, `list_files`,
  `read_file`, `read_file_at_commit`, and `search`.
- MCP Streamable HTTP supports `vault_changed` SSE notifications and
  `Last-Event-ID` replay using `<vault-id>:<commit-sha>` event ids.
- Per-vault sync settings store `extra_sync_globs` for selective hidden-path
  sync, including a starter `.obsidian` allowlist for new vaults.
- `GET /api/vaults/:id/settings` and `PUT /api/vaults/:id/settings` expose
  per-vault settings to authenticated clients.
- Admin WebUI vault settings page for editing per-vault sync allowlists and
  applying the recommended starter allowlist.
- Obsidian plugin settings editor for `.obsidian` sync rules, with i18n and
  sync-engine integration.
- Regression coverage for `.obsidian` and hidden-path sync edge cases,
  including nested paths, deletes, rename-style delete/upsert batches, and
  hard excludes.

### Changed

- Sync path filtering now applies hard excludes first, per-vault hidden-path
  allowlists second, and global exclude globs last.
- `/api/vaults/:id/events` now emits commit ids and replays missed commit
  events when clients reconnect with `Last-Event-ID`.
- New vaults automatically receive the starter `.obsidian` sync allowlist;
  existing vaults remain empty until users or admins opt in.

## [0.3.8] - 2026-05-19

### Added

- Conflict resolution is now available from the Obsidian file context menu
  for both the original file and its generated `.conflict-*` file.

### Changed

- Obsidian plugin settings now follow Obsidian light and dark themes with
  palettes aligned to the Admin WebUI.

## [0.3.7] - 2026-05-19

### Fixed

- SSE subscriptions from Obsidian now send `X-PKVSync-Plugin` in addition to
  `User-Agent`, and the server accepts that header only on `/events`. This
  fixes browsers that do not reliably apply a custom `User-Agent` on `fetch()`
  while keeping the normal plugin identity check for the SSE request.
- SSE CORS allow-headers now include `x-pkvsync-plugin` from the shared SSE
  header list, so preflight and middleware rejection responses stay in sync.
- Conflict resolution now recognizes generated conflict filenames that preserve
  the original extension, so the resolver can show both the local file and the
  conflict file instead of only one side.

## [0.3.6] - 2026-05-18

### Fixed

- SSE CORS error "No 'Access-Control-Allow-Origin' header is present" when
  the UA-filter or deployment-key middleware rejects the request. Both
  middlewares sit outside the SSE route's CorsLayer, so their 404 rejection
  responses carried no CORS headers, causing the browser to block the
  response. Now, when a request to `/events` carries a cross-origin `Origin`
  header, rejection responses include `Access-Control-Allow-Origin: *` and
  the full set of `Access-Control-Allow-Headers`, so the browser surfaces
  the actual error status instead of a generic CORS failure.

## [0.3.5] - 2026-05-18

### Fixed

- SSE CORS preflight now includes `User-Agent` in `Access-Control-Allow-Headers`.
  When the plugin sets a custom `User-Agent` header on the SSE `fetch()` call
  (added in v0.3.4), browsers include it in the CORS preflight
  `Access-Control-Request-Headers`. The server's SSE CorsLayer must whitelist
  it, or the preflight is rejected and the plugin falls back to polling.

## [0.3.4] - 2026-05-18

### Fixed

- SSE subscription `fetch()` now sends `User-Agent: PKVSync-Plugin/X.Y.Z`
  instead of the browser's default UA. Electron 32 (Chromium 128+) supports
  setting `User-Agent` in `fetch()`, so the server-side UA filter validates
  SSE requests normally — no special `/events` bypass needed.
- Removed the `/events` path bypass in the UA filter middleware. All
  non-OPTIONS requests must carry a valid plugin User-Agent; the previous
  workaround that let any UA through on SSE GET requests is no longer
  necessary.

## [0.3.3] - 2026-05-18

### Fixed

- SSE subscription failed with `TypeError: Failed to fetch` in the Obsidian
  plugin behind any reverse proxy. The browser sends a CORS preflight
  OPTIONS for the cross-origin `fetch` with `Authorization` and
  `X-PKVSync-Deployment-Key` headers; the previous build rejected the
  preflight at the deployment-key and UA-filter middlewares (both returned
  404 for any request lacking those values), and there was no CORS layer
  on the SSE route to answer the preflight. Result: every plugin client
  silently fell back to polling, and end-to-end sync took 20-30 s even on
  LAN instead of the sub-second target.
- Both middlewares now pass OPTIONS requests through; the SSE route gets
  a `tower_http::cors::CorsLayer` that whitelists `Authorization`,
  `Accept`, `Cache-Control`, `Last-Event-ID`, and the deployment-key
  custom header. Authentication for the actual request is unchanged —
  bearer token and deployment key are still required for the GET that
  follows the preflight.

## [0.3.2] - 2026-05-18

### Fixed

- Vault row in settings tab: the select button and delete button now sit on the same row inside an action group instead of the delete button wrapping to its own line.
- Vault delete button style now matches the select button (consistent border, radius, size).

## [0.3.1] - 2026-05-17

### Security

- **CSRF**: admin CSRF check now fails closed when `[server].public_host`
  is not configured, instead of falling back to the request `Host` header.
  Operators who have not set `public_host` see admin POSTs rejected with a
  log line pointing at the missing setting.
- **Login rate limit**: new atomic `try_acquire` reservation closes the
  race window where a burst of concurrent guesses could all pass the
  pre-check and consume CPU on argon2 before any of them recorded a
  failure. In-flight reservations now count toward the threshold so the
  `(threshold+1)`th request is rejected before reaching password verify.
- **Login enumeration**: a login attempt against a disabled account now
  returns 401 with the same "invalid credentials" message as a wrong
  password, removing the 401 / 403 side channel that previously leaked
  account state. The same change routes disabled-account attempts through
  the rate-limit budget.
- **Register rate limit**: register failures are now classified into abuse
  signals (invite probing, mode probing, username enumeration via
  CONFLICT) which consume budget, vs. honest validation typos
  (username too short, weak password) which do not. The handler
  previously consumed budget on UNAUTHORIZED only — a status the register
  flow never returned — so abuse was unlimited.

### Fixed

- SSE `source_device_id` carries the stable per-device id from the token
  instead of the token row id, so client-side echo filtering works and a
  device no longer receives its own pushes back as SSE events.
- The SSE broadcast for a push now fires immediately after `git commit`
  succeeds, before idempotency cache and activity log writes. This keeps
  the sub-second latency budget honest.
- Plugin `applyInlineText` refuses to silently overwrite a local file
  that has diverged from the sync index (unsynced local edits). The
  inline apply throws and the engine falls back to a full pull, which
  preserves local content as a `.conflict-*` file.
- Plugin `applyInlineText`, `applyDelete`, and `advanceIndexHead` now run
  inside an atomic `IndexPersistence.updateIndex` transaction backed by
  the serialized plugin data store. The SSE event handler additionally
  serialises events through a promise chain so two fast-succession
  events cannot interleave their reads and writes.
- `push_debounce_ms` is now exposed on `/api/config` and mirrored into
  plugin settings so admin tuning of the debounce window actually
  reaches connected clients.
- `/api/config` capabilities.git_smart_http now ANDs the runtime toggle
  with whether the `git` binary is available on the server, so clients
  do not advertise Git clone when the request would 503.
- Admin form rejects `inline_content_max_bytes` values above 64 KiB.
- `git-upload-pack` request body is capped at 10 MiB to bound memory use.
- Glob compile failures during sync now log a `tracing::warn` instead of
  silently falling back to "match nothing".

### Changed

- `AuthenticatedUser` now carries `device_id` alongside `token_id`; bearer
  and basic-auth extractors both populate it from the token row.
- `IndexPersistence` interface gains an `updateIndex(updater)` method for
  atomic read-modify-write on the sync index. The plugin data store's
  serialisation primitive is now the canonical path for index updates.

## [0.3.0] - 2026-05-17

### Added

- SSE push notifications: the server broadcasts vault change events to connected plugins in real time via `GET /api/vaults/:id/events`. Small text changes (≤8 KB) are delivered inline, eliminating the need for a separate pull round-trip.
- Plugin SSE subscription with inline apply: the Obsidian plugin opens an SSE stream on startup, writes inline text content and deletes directly to disk, and falls back to a full pull for blob or large-text changes. Self-originated events are filtered by device ID.
- Git smart HTTP (read-only): clone any PKV Sync vault using `git clone` over HTTP. Auth uses the standard `Authorization: Basic` header bridged to the PKV Sync token system. Disabled by default via the `enable_git_smart_http` runtime flag; returns 503 when git is not found on the server PATH.
- `pkvsyncd materialize` CLI subcommand: walks the bare git tree for a vault and writes a working copy to an output directory, resolving blob pointer JSONs by copying the actual binary data from the sharded blob store.
- Admin WebUI settings for SSE heartbeat interval, push debounce window, inline content size limit, and Git smart HTTP toggle.
- `ServerCapabilities.git_smart_http` field in the public config response so clients can discover whether Git clone is available.

### Changed

- Default push debounce reduced from 2000 ms to 250 ms for faster SSE event propagation.
- SSE heartbeat (default 30 s) keeps idle connections alive through proxies and load balancers.

## [0.2.1] - 2026-05-17

### Fixed

- Add CSS for `DeleteVaultModal`, `ConflictsListModal`, and `ConflictResolveModal`; previous v0.2.0 ship rendered these modals unstyled.
- Conflict resolution list now reopens automatically after each resolve so multiple conflicts can be cleared without re-invoking the command.
- Conflict resolve modal now renders an actual LCS-based line diff with add/del/modify highlighting instead of two raw side-by-side text columns.
- Binary file detection in the conflict resolve modal: extension-based check plus NUL-byte scan, fixing the prior reliance on `vault.read` throwing.
- Server now emits `tracing::warn` instead of silently falling back when `extra_exclude_globs` fails to compile (previously a malformed admin glob would disable all filtering with no log).
- Added end-to-end server tests for `extra_exclude_globs` push rejection (text + nested paths) and non-matching path acceptance.

## [0.2.0] - 2026-05-17

### Added

- Delete vault entry in the Obsidian plugin settings, with typed-confirm protection (closes #3).
- Runtime-configurable extra exclude globs (admin Sync &amp; Storage panel).
- Conflict file resolution UI: command palette "Resolve conflict files" lists `.conflict-*` files, shows diff vs the original, and offers "Keep local" / "Accept remote" / "Later".
- Obsidian community plugin store submission materials and `versions.json`.

## [0.1.12] - 2026-05-12

### Security

- Stop registration validation errors from consuming the login rate-limit budget.
- Rotate existing Admin WebUI sessions after a successful admin login.
- Use generic Admin WebUI login errors to reduce account-state disclosure.
- Reject non-loopback HTTP server URLs in the Obsidian plugin while preserving local development URLs.
- Add password, upload-check, and file-history scan limits to reduce avoidable resource abuse.
- Remove vault storage when an administrator deletes a user through the Admin API.
- Harden Admin WebUI language redirect targets to stay under the admin path boundary.

### Fixed

- Rebuilt the Obsidian plugin package with the latest sync safety changes.

## [0.1.11] - 2026-05-12

### Security

- Mask client IP addresses in the Admin WebUI activity log while retaining enough prefix/suffix detail for troubleshooting.
- Limit the Admin WebUI activity log to the latest 30 rows; deeper log inspection now stays server-side.

### Changed

- Add missing Admin WebUI action and settings icons across the admin templates.
- Default the Admin WebUI to light mode and keep the existing dark palette for browser dark-mode preference.
- Add top safe-area padding for the Obsidian plugin settings UI on mobile.

## [0.1.10] - 2026-05-12

### Security

- Harden Obsidian plugin sync paths so remote pull data cannot write `.obsidian`, `.trash`, `.git`, absolute paths, drive-letter paths, or traversal paths into a vault.
- Harden Admin WebUI CSRF origin checks by using the configured public host when present and only trusting `X-Forwarded-Proto` from configured trusted proxies.
- Prune stale login rate-limit entries so expired failures and locks do not accumulate indefinitely.

## [0.1.9] - 2026-05-11

### Added

- Per-file commit history endpoint `GET /api/vaults/:id/history?path=`.
- Unified diff endpoint `GET /api/vaults/:id/diff?from=&to=&path=`.
- Obsidian plugin file history and diff modals from the command palette and file menu.
- Obsidian plugin single-file restore from history/diff views. Historical content is written back to the local file and pushed by the existing sync engine; no new server write endpoint is added.
- Admin WebUI read-only vault file browser, per-file history timeline, and unified diff viewer. Admin still has no restore, revert, or rollback UI.
- Runtime config flags `enable_history_ui` and `enable_diff_endpoint`.

### Changed

- BREAKING: `GET /api/vaults/:id/commits/:commit` now returns parent-diff `changes[]` instead of the full commit tree listing. This remains within the pre-1.0 API compatibility window.

## [0.1.8] - 2026-05-09

### Changed

- Let the Obsidian plugin settings page fill the Obsidian settings pane, add a back path from login to server configuration, and add one-click conflict-file cleanup.
- Make Admin WebUI user filtering and invite creation interactive instead of decorative, and remove the inert dashboard search box.
- Refresh the public OpenAPI document to match the current API surface.

### Fixed

- Avoid creating full-vault conflict files when a user reconnects an existing local vault copy to an identical remote vault.
- Show newly created Admin WebUI invites after creation and validate human-readable invite expiry input.

## [0.1.7] - 2026-05-09

### Changed

- Redesign the Obsidian plugin settings UI to match the dark card-based design for connection, login/register, vault selection, manual sync, and device states.
- Show the Obsidian plugin's last successful sync as compact relative time with an expandable exact timestamp.

## [0.1.6] - 2026-05-08

### Security

- Validate admin token-revocation routes against the URL user while preserving administrator access to revoke tokens for any user.
- Reject oversized push change sets before server-side processing to reduce memory and CPU abuse risk.

### Changed

- Record pull operations in the sync activity log and make the Admin WebUI activity filters actually filter by user and action.
- Let the Obsidian plugin use the server-provided text extension list after connecting.

### Fixed

- Serialize plugin sync-index reads behind pending data writes so sync decisions do not use stale plugin state.
- Keep normal filenames such as `my.conflict-resolution-notes.md` eligible for sync while still excluding generated conflict files.
- Normalize corrupted numeric plugin settings back to safe defaults.
- Write login rate-limit runtime configuration keys in one transaction.
- Cleanly coordinate vault deletion with per-vault push locks.
- Avoid panic-prone JSON serialization unwraps in user and vault API responses.

## [0.1.5] - 2026-05-07

### Security

- Add a 90-day expiration time to API bearer device tokens, including a migration for existing active tokens.
- Keep the "last admin" protection atomic for Admin WebUI and admin API role changes.

### Changed

- Redesign the Admin WebUI user detail page so it uses the same responsive shell, panels, action cards, icons, and token table style as the rest of the admin interface.
- Make the plugin unload path cancel timers and invalidate the current sync engine instead of starting a new unload-time sync.

### Fixed

- Serialize Obsidian plugin data writes so settings and sync index updates cannot silently overwrite each other.
- Preserve partial pull progress after interrupted file writes, avoiding duplicate conflict files on the next retry.
- Delete the backing vault Git repository and clear its push lock when a vault is removed.
- Add invite foreign-key delete actions so users connected to invites can be deleted without breaking referential integrity.
- Keep the Admin WebUI user detail layout from overflowing on mobile and remove misleading timezone suffixes from its regression fixtures.

## [0.1.4] - 2026-05-06

### Changed

- Make the Admin WebUI shell fully fluid instead of constraining it to the design mockup canvas size.
- Replace hand-drawn Admin WebUI icons with a bundled Lucide icon sprite.
- Collapse the Admin WebUI sidebar into a hamburger drawer on mobile viewports.
- Reorder Admin WebUI settings sections as General, Security, Sync & Storage, and Network.
- Bump `sqlx` to 0.8.1.

### Fixed

- Report CPU cores from container cgroup CPU quota when available, avoiding misleading host-core counts in Docker deployments.

## [0.1.3] - 2026-05-06

### Changed

- Redesign the Admin WebUI around the new dark dashboard shell, sidebar navigation, metric cards, tables, forms, and login screen.
- Add a global Admin WebUI device-token page so admins can review, create, and revoke device tokens across users.
- Improve Admin WebUI dashboard, vault, invite, activity, user, device, and settings pages for deployment-time inspection.

## [0.1.2] - 2026-05-05

### Added

- Add timezone selectors to the admin WebUI and Obsidian plugin, defaulting to Asia/Shanghai.
- Show the last successful sync time in the Obsidian plugin using the plugin-selected timezone.
- Persist a stable plugin device ID and include it in login/register requests.

### Changed

- Render human-readable timestamps without appending the timezone suffix.
- Use desktop hostnames as default device names when available, with clearer mobile fallback names.
- Replace prior active tokens for the same user and device ID when a device logs in again.

### Fixed

- Prevent repeated logout/login cycles from leaving multiple active tokens for the same device.

## [0.1.1] - 2026-05-03

### Changed

- Admin pages now render stored Unix timestamps as timezone-aware human-readable times using the runtime-configured IANA timezone.

### Fixed

- Record client IP and User-Agent metadata for vault push activity so the admin activity table is no longer blank for new push rows.

## [0.1.0] - 2026-04-30

### Added

- Initial Rust sync server with token auth, admin sessions, SQLite metadata, Git-backed vault history, and content-addressed blob storage.
- Obsidian plugin with login, vault creation, manual sync, pull/push conflict handling, and English / Simplified Chinese UI text.
- Admin web panel for runtime settings, users, device tokens, vaults, activity, and cleanup visibility.
- Scheduled cleanup for expired admin sessions, revoked tokens, old activity, idempotency cache entries, and unreferenced blobs.
- Runtime-configurable maximum file size and text extension handling in server config responses.
- Docker, Docker Compose, Caddy deployment examples, public docs, OpenAPI docs, and GitHub Actions CI/release workflows.

### Changed

- Use port 6710 as the default service port.
- Apply upload and push size limits from runtime configuration instead of a hard-coded global body limit.
- Use the admin cookie Secure attribute only for deployments with a configured public host, keeping local HTTP admin login usable.
- Keep recent unreferenced blobs during garbage collection to avoid deleting in-flight uploads.
- Prevent generated conflict files from being re-synced by the Obsidian plugin.

### Fixed

- Hardened sync correctness around blob pointer detection, idempotency keys, path filtering, local delete conflicts, and blob size accounting.
- Keep push statistics, blob references, and sync activity updates in one database transaction.
- Convert blocking task panics in Git/history operations into internal errors instead of panicking the server.
- Keep cleanup tests portable across Linux and Windows by preserving temporary database directories for the full test lifetime.
