# What the counts mean

A snapshot counts all contributors' source in the selected repositories. It
does not estimate how much a particular person wrote. No GitHub language bytes,
historical README values or commit churn enter the calculation.

- GitHub discovery uses [List repositories for a user](https://docs.github.com/en/rest/repos/repos#list-repositories-for-a-user)
  with type owner, 100 results per page. Only public repositories owned by the
  requested **User** login qualify through this endpoint. The optional
  [private scope](#private-access) uses either exact names or token-based discovery.
  Organizations and internal repositories are always rejected. Forks and archived projects require
  separate opt-ins. Exclusions use exact, case-insensitive repository names.
- Each uncached public repository is fetched over anonymous HTTPS from github.com as a
  single-branch, depth-one bare clone without tags. The default branch is
  checked against discovery. A default branch change fails the repository.
  No branch history is counted. Public CLI JSON on stdout includes each revision
  because repositories can change during one run. JSON files written by the
  Action or --output omit revisions so a profile commit cannot trigger a loop.
- Local scans use a trusted local Git root with a real .git directory. Linked
  worktrees, bare roots, untracked files and uncommitted changes are outside
  this mode. A repository without commits counts as analyzed with revision
  null and zero lines. An empty selection cannot generate a profile.
- Only regular Git blobs enter an isolated temporary tree. Gitlinks, symlinks,
  LFS pointers, executable modes, repository scc configs and checkout filters
  are ignored. Git never checks out files or fetches LFS objects or submodules.
  There are no dependency installs, build steps or code execution in a target.
- [Path filters](../src/collect.ts) exclude dependency and output directories
  such as node_modules, vendor, .next, dist, build, target and coverage.
  Common locks, generator suffixes, wrapper scripts, minified names, maps,
  media, JSON, Markdown, CSV, SVG, license text and similar data are excluded.
  Tests are included. [Engine settings](../src/scc.ts) also exclude License,
  INI and Properties File classifications. Recognized markup, stylesheets,
  XML, YAML and scripts count. Identical sources in two projects count twice.
- [Artifact checks](../src/artifacts.ts) omit exact copies of known JavaScript
  distributions by SHA-256. The initial entry matches the published
  `vanilla-tilt@1.7.2` file `dist/vanilla-tilt.js`. A matching name or license
  header alone has no effect. Modified copies and other releases can still count.
- A stylesheet such as `layout.css` is omitted only when its final source map
  comment points to `layout.css.map`, that sibling Git blob identifies the CSS
  output and a single matching `.scss`, `.sass` or `.less` source, and scc counted
  code in that source. Missing or ambiguous evidence leaves the CSS in scope.
  Only version 3 maps up to 1 MiB each and 8 MiB per repository are inspected.
  No map paths or URLs are opened. Maps themselves never count as source.
- [scc v4.1.0](https://github.com/boyter/scc/tree/v4.1.0) applies .gitignore,
  .ignore and .sccignore rules to the staged snapshot, including tracked files.
  Its --no-min-gen heuristics look for generated markers and high average line
  length. Renamed vendor code and unmarked generated sources can slip through,
  and dense handwritten code can be omitted. Review these limits before
  comparing projects. Unknown extensions and binary files do not add lines.
- JSON uses scc Count, Code, Comment and Blank. Each row must reconcile with
  Lines. Language shares divide each language's source lines by the source
  total. Comments and blank lines are separate. Reports are sorted and only
  include dates when history is enabled. Zero-code languages can have files or comments.

## Community contributions

`csa contributions` runs only on explicitly listed, trusted local roots with
full Git history. Each root must contain a real `.git` directory and a commit.
Use one clone per project. Duplicate paths, shallow clones, partial clones
and grafts are rejected. Dirty files and staged changes are ignored. The
same source filters and pinned scc archive apply as for a local scan.

For each measured file, [git blame](https://git-scm.com/docs/git-blame)
reports the author of the last change to each line in that snapshot.
`CSA_AUTHOR_EMAILS` matches these email addresses case-insensitively.
Git applies the `.mailmap` from the selected commit. Use the canonical
addresses in that file. Changes in the working tree and external mailmaps
do not override the snapshot. An empty author email gets no credit and
does not affect other lines. Emails are self-reported.
Reformatting, squashing and later edits can change attribution. Deleted
lines and contributions on other branches are outside the snapshot.

The separate text or JSON result contains only aggregate counts.

- `repositories` counts roots reviewed. `files` counts files with at least one match.
- `attributedLines` counts matching physical lines, including blanks and comments.
  `nonblankLines` excludes whitespace-only lines and can still include comments.
- `code.minimum` and `code.maximum` bound the matching code lines. For a file
  with 10 lines, 8 code lines and 4 matches, at least 2 and at most 4 matches
  are code. Sum these bounds file by file. Equal bounds give an exact count.

The command runs one blame operation per nonempty measured file and can
take longer than a normal scan. If the history is incomplete, a line count
disagrees, or a resource limit is reached, the command fails without a
partial report. Keep the aggregate private if it could reveal sensitive activity.
The CLI command produces a standalone report. The
[optional Action inputs](action.md#community-contributions) apply the same
rules to explicitly selected public projects and include the aggregate
separately on cards. Neither path adds those lines to growth history.

## Growth history

`--history` in the CLI and `history` in the Action opt into recording source
line totals. Each complete scan records the UTC date at the end of the scan
and the aggregate `code`. A second scan on the same date replaces that point.
The series covers the last 366 UTC days including today. The analyzer reads
no old commits to fill gaps. The SVG spaces observations by elapsed days.

| Comparison | Target date |
| --- | --- |
| Weekly | Seven UTC days before the latest measurement |
| Monthly | Same day of the previous calendar month, clamped to the last day of a shorter month |

Both comparisons use the latest observation on or before the target, at most
six days earlier. This accommodates weekly schedules. For example, on March
31, 2025 the monthly target is February 28. A Monday scan from February 24
qualifies. A scan from March 3 is too recent. The displayed date is the one
actually used. The signed difference is the current total minus that earlier
total. Percentage change divides the difference by that earlier total,
multiplies by 100 and rounds to two decimal places.

With history enabled the JSON report adds `growth.points`, an ordered array
of `{date, code}` values. Each of `growth.weekly` and `growth.monthly` contains
`{date, lines, percent}` or is `null` when no baseline qualifies. A zero baseline
still yields a line difference, with `percent` set to `null`.

The history file stores a format version, a scope identifier and the points.
The scope distinguishes public, selected private, accessible private and local scans. It includes
a hash of the engine and measurement versions plus the login and discovery
filters or the resolved local roots. Changing these settings requires a new
file. The identifier guards against accidental mix-ups. It cannot authenticate
the file or protect guessable inputs. Use trusted storage.

Totals reflect the projects included at each scan. Adding, removing or
archiving repositories, changing token access or crossing the top 100
cutoff can move the chart even without editing the other projects. The
scope excludes the list of selected private projects. Start a new series when
changing that selection to avoid comparing unrelated totals. Private history
requires `allow-private-stats` and can reveal activity even without names.
Check permission to disclose the entire series before sharing it.

The analyzer rejects malformed or mismatched history, invalid UTF-8, files
over 64 KiB, future dates, duplicates and out-of-order observations. It also
rejects history paths inside the cache. A validation failure or incomplete
scan leaves existing profile files and history untouched. To restart,
choose an unused file path.

## Commit cache

`--cache-dir` and the corresponding Action input opt into disk storage.
Discovery, eligibility and size limits still run on every invocation. For
public repositories, Git checks the remote HEAD and its symbolic branch.
For local roots, Git resolves the committed HEAD. An unconfirmed revision
or a cache miss triggers normal collection. Counts are saved under the
revision actually collected if HEAD advanced after the check. An unborn
branch has no cache entry. A completely warm run needs no scc archive.

The cache keeps one file per repository identity. Its contents are per-language
counts and a checksum covering the counts, identity, full commit SHA, OS,
architecture, scc version and measurement version. No source files, raw paths,
credentials or plain repository names are stored. Entries over 128 KiB,
invalid totals and checksum mismatches are ignored. A storage failure can
reduce reuse without changing the analysis. Clear the dedicated cache directory
to discard old entries. Bump `measurementVersion` in [cache.ts](../src/cache.ts)
whenever file filters, artifact rules or counting settings change.

Checksums detect accidental changes. A malicious writer could recompute them.
Use a trusted workspace with no concurrent writers and restore only from trusted
workflows. Keep the cache separate from outputs and secrets. Local paths can
point at confidential projects. Never upload local scan caches.

## Private access

In `accessible` mode an absent or empty private token selects a public scan.
With a token, the analyzer checks the [authenticated user](https://docs.github.com/en/rest/users/users#get-the-authenticated-user)
against the requested personal login, then [lists repositories](https://docs.github.com/en/rest/repos/repos#list-repositories-for-the-authenticated-user)
with owner affiliation and private visibility. It checks the owner, type and
visibility again on each record. It skips forks, archived and disabled
repositories, organization projects and explicit exclusions. Public fork and
archive options cannot expand this private scope.

Every eligible public repository contributes to the total. All eligible
private candidates are measured using the same source filters. Order them by
counted code lines, highest first, then by case-insensitive full repository
name in ascending order to settle ties. Only the first 100 contribute to
code, comments, blanks, files, language totals and the `analyzed` count.
Candidates below the cutoff increment `excluded`. A failed candidate blocks
publication even if 100 others succeeded. Repository size in bytes and GitHub
page order never determine the ranking.

With [explicit selection](../README.md#private-repositories), the analyzer
uses [Get a repository](https://docs.github.com/en/rest/repos/repos#get-a-repository)
for each supplied name. The owner must be the requested personal login, the name
must match and both visibility fields must confirm a private repository.
Missing access, a redirect, a name change or an ambiguous public match aborts
discovery. Explicit exclusions apply before private lookup. The same fork
and archive rules apply to both sets in this mode. The explicit list accepts
1–100 names. The 500-repository discovery limit covers public and private
records together, including filtered records, before any ranking.

The analyzer uses only metadata GETs and read-only Git operations. The private
credential goes to private discovery requests and to a URL-specific HTTPS header
in [transient Git configuration](https://git-scm.com/docs/git-config#Documentation/git-config.txt-GITCONFIGCOUNT)
for the selected clone or empty-branch check. It stays out of command arguments,
Git remotes, persisted configuration and scc. Run on an isolated, trusted
machine since processes with sufficient access can inspect the environment.
Private mode refuses to run with `NODE_DEBUG` or `NODE_DEBUG_NATIVE` enabled.
Avoid shell tracing and diagnostic logs when injecting credentials.

Private GitHub snapshots bypass disk caching. A report including one or more
private projects sets `includesPrivate` to true and omits per-project details
by keeping `repositories` and `failures` empty. Its totals and language
distribution may still disclose private contributions. No private scan failure
prints partial counts in the CLI or produces profile files.

## Trust and resource limits

Discovery uses GitHub REST, optionally with a token only in the Authorization
header. Pagination keeps the API origin fixed. Redirects, malformed pages,
access errors, rate limits and more than 500 listed repositories abort the
scan. Rate-limit messages use retry or reset headers when available. Retry
later instead of forcing an early retry.

A scan has 20 minutes, including up to 15 seconds per API request. Repositories
are processed sequentially with two minutes each and 90 seconds per subprocess.
A GitHub size estimate above 256 MiB, more than 50,000 tree entries, more than
16 MiB per selected file or 256 MiB of selected blobs fails a repository.
GitHub's size estimate is not a hard network or disk quota. Use an isolated
runner with disk limits for untrusted workloads. Nonportable paths, collisions
and malformed Git output can also fail the scan. Temporary directories are
removed on completion and handled errors. An abrupt runner shutdown may
require cleanup.

Any failed repository sets complete to false. Incomplete numbers are diagnostics
only. Discovery failure or no selected repositories aborts without a report.
The CLI exits nonzero on failure. Use its output option for safe replacement
instead of shell redirection, which can truncate a file before a scan starts.

[Upstream scc](https://github.com/boyter/scc) is MIT licensed. It offers
prebuilt releases, Go builds and package manager installs, with text, JSON,
CSV and other formats. CSA uses the published release archive and machine-readable
JSON. The same SHA-256 check applies to a local CSA_SCC_ARCHIVE. Checksums
pin content, but cannot establish whether an upstream build was trustworthy.
Review upstream changes and all six digests before updating the version.
Git, system tar and the local runtime must be trusted. No source code is sent
to a service for analysis.
