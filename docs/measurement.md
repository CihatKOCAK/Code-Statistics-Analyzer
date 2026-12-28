# What the counts mean

A snapshot counts all contributors' source in the selected repositories. It
does not estimate how much a particular person wrote. No GitHub language bytes,
historical README values or commit churn enter the calculation.

- GitHub discovery uses [List repositories for a user](https://docs.github.com/en/rest/repos/repos#list-repositories-for-a-user)
  with type owner, 100 results per page. Only public repositories owned by the
  requested **User** login qualify. Organizations and private or internal
  repositories are always rejected. Forks and archived projects require
  separate opt-ins. Exclusions use exact, case-insensitive repository names.
- Each public repository is fetched over anonymous HTTPS from github.com as a
  single-branch, depth-one bare clone without tags. The default branch is
  checked against discovery. A default branch change fails the repository.
  No branch history is counted. CLI JSON on stdout includes each revision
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
  total. Comments and blank lines are separate. Reports are sorted and contain
  no timestamp. Zero-code languages can have files or comments.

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
