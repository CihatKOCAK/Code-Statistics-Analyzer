# GitHub Actions setup for your profile README

Use the [profile workflow](../examples/profile-workflow.yml) to update a
GitHub profile stats card with lines of code, language shares and growth.
The Action **only writes local files**. A separate job commits the results.
The example pins the analyzer to a full commit SHA that includes the built
runtime. Keep the `uses` path and SHA when copying it. To upgrade later,
review the new runtime and update the pin.

For a daily card that can include private projects, choose the
[optional-token workflow](../examples/accessible-profile-workflow.yml)
and follow the [daily setup](../README.md#daily-card-with-one-optional-token).
It commits only the SVG. The setup below covers the weekly public workflow.

## Setup

1. In your public profile repository (`YOUR_USERNAME/YOUR_USERNAME`), place
   one [marker pair](../README.md#github-actions) in `README.md` where the
   result should appear. Keep the markers outside fenced code.
2. Copy the template to `.github/workflows/code-statistics.yml` on the default
   branch. The expression `${{ github.repository_owner }}` selects your own
   personal account. No fork of the analyzer is needed.
3. For an initial dry run, remove the `publish` job. Run the workflow manually
   and inspect the one-day artifact. Add the job when automatic commits are
   intended and branch protections permit them.
4. The example schedules Mondays at 03:23 UTC and supports manual runs. A
   concurrency group serializes runs. Analysis times out after 30 minutes,
   publication after five. If the default branch moves, the non-forced push
   can be rejected. Rerun on the newer revision.

The scan job has `contents: read`. Checkout does not persist credentials.
The optional `token` is for public REST metadata only. The public-only
sample passes `github.token` and needs no personal token. An API error, rate limit,
invalid README or incomplete scan fails the job without uploading results.

Only the separate publication job has `contents: write`. It runs on a successful
changed result, checks out the original workflow SHA, downloads the same run's
artifact into a temporary directory, verifies the digest, copies only the
README, SVG and public history file and checks the staged diff. It never
executes downloaded code.
Keep the upload paths and the publish allowlist in sync when changing filenames
or switching to text-only output. Use the scan job alone if write access is
unavailable. Scheduled runs depend on GitHub Actions being enabled and subject
to the account's normal limits.

## Contract

See [action.yml](../action.yml) for all inputs. Boolean inputs accept true
and false. A personal `username` is required. `include-private`,
`include-forks` and `include-archived` default to false. `exclude`
is a comma-separated list of repository names. The [CLI display options](../README.md#cli)
also work as Action inputs, without the leading dashes.

| Format | Default destination | With update-readme enabled |
| --- | --- | --- |
| svg (default) | profile/code-stats.svg | Relative card image |
| badge | profile/code-stats.svg | Relative badge image |
| text | profile/code-stats.txt | Inline sentence, no file unless output is set |
| json | profile/code-stats.json | Unsupported |

Use `output` for a different workspace-relative path. `update-readme` defaults
to false and `readme` to README.md.

### Choose a card layout

Set `theme` and `template` in the analyzer step's `with` block. These settings
use the wide dashboard from the [preview gallery](../README.md#themes-and-templates)
with the same public file paths as the example workflow.

```yaml
with:
  username: ${{ github.repository_owner }}
  token: ${{ github.token }}
  format: svg
  template: dashboard
  theme: ocean
  width: 880
  output: profile/code-stats.svg
  history: profile/code-history.json
  update-readme: true
```

Choose `classic` (default), `compact` or `dashboard` for SVG cards. Omit
`template` for badges, text or JSON. Cards and badges accept `light` (default),
`dark`, `ocean`, `dusk`, `sand` and `forest` as themes. Optional `accent` and
`background` colors override their palette entries. Unknown names fail
before discovery. A style change can update the image without resetting
the measurement history.

### Step outputs

The step exposes `complete`, `changed`, `analyzed`, `excluded`, `failed`,
`files`, `code`, `comments`, `blanks` and `languages` through GITHUB_OUTPUT.
Read them as strings. On a public scan failure during collection or analysis,
only repository counts and false completion/change flags are written.
For a private scan failure, only the false flags are written. Earlier
errors can leave no outputs. Never commit files from a failed job.

## Community contributions

This feature is opt-in. Both examples pin a [tested revision](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/commit/f090ab144a212cd8e28514388c5b3f50abfae3ea)
that supports these inputs. In the profile repository, store the comma-separated Git author
addresses you use for commits in the Actions secret `CSA_AUTHOR_EMAILS`.
Add these two lines to the analyzer step's `with` block in the scan job.

```yaml
community-repositories: team/project,another-owner/library
community-author-emails: ${{ secrets.CSA_AUTHOR_EMAILS }}
```

Replace the example names with 1–10 distinct active, public, non-fork
repositories owned by others. Names in the YAML are public. Disable debug
logging and never put email addresses directly into a workflow. Leave both
inputs out to disable this feature. The normal schedule also runs attribution.

The Action requests metadata for only those projects, then reads the full
default branch history without a token or a checkout. Repository size
reported by GitHub must be at most 256 MiB per project. A missing email
secret, inaccessible project, partial history or failed attribution stops
the run before writing profile files. Allow extra time for large histories.

Cards and text display the [attributed code bounds](measurement.md#community-contributions).
JSON adds aggregate counts under `community`. Badges are unsupported. The step
adds `community-repositories`, `community-attributed-lines` (including comments
and blanks), `community-code-min` and `community-code-max`. No project names,
author emails or source text appear in these results. Personal totals, growth,
language shares and the private ranking remain independent.

## Keep history between runs

The optional `history` input takes a workspace-relative JSON path. The
public example uses `profile/code-history.json`. The first checkout can start
without this file. The scan writes it alongside the card and includes it in
the artifact. Once the publication job commits it, later checkouts have a
baseline. For dry runs, save and restore the file yourself if you need to
accumulate observations. To disable history, remove the input, the upload
path and its entry in the publish job's `files` array.

Each new UTC date adds a measurement, so `changed` becomes true even when
the count stays flat. Identical reruns that day leave files unchanged.
The card includes the chart automatically. If you supply `metrics`, include
`growth` to show the chart. Other formats can record history too.

| Step outputs | Meaning |
| --- | --- |
| `weekly-baseline`, `monthly-baseline` | Actual earlier UTC date in YYYY-MM-DD form |
| `weekly-change`, `monthly-change` | Signed difference in source lines |
| `weekly-percent`, `monthly-percent` | Numeric percentage change without a percent sign |

The step omits outputs for a period with no eligible baseline. A zero baseline
omits only the percentage. Check for an empty output before interpreting a
number. See [comparison dates and file format](measurement.md#growth-history).

The sample commits every recorded total publicly. Removing old points from
the current JSON file leaves prior Git commits intact. Keep histories outside
the reusable cache and use a separate file for each scope.

## Reuse public counts

Set `cache-dir: .csa-cache` on the analyzer step to enable the
[commit cache](measurement.md#commit-cache). The `cache-hits` step output
reports reuse separately from the profile. GitHub-hosted runners are temporary.
To carry public counts between runs, insert this optional step after checkout
and before the analyzer in the trusted default-branch scan job.

```yaml
- uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0
  with:
    path: .csa-cache
    key: csa-public-${{ runner.os }}-${{ runner.arch }}-${{ github.run_id }}-${{ github.run_attempt }}
    restore-keys: |
      csa-public-${{ runner.os }}-${{ runner.arch }}-
```

The unique key lets [actions/cache](https://github.com/actions/cache)
save a fresh version. The analyzer checks each restored entry against HEAD.
Reserve this directory for public counts. Never place secrets, profile
outputs, Git checkouts or caches from local scans inside it.
[GitHub cache access rules](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)
allow pull requests to read base-branch caches. Do not trust caches from
unreviewed workflows or store them in Git.

## Automatic private discovery

Use the [optional-token example](../examples/accessible-profile-workflow.yml)
for a profile that works with or without a private token. Keep these inputs
in the read-only scan job.

```yaml
username: ${{ github.repository_owner }}
token: ${{ github.token }}
include-private: true
private-scope: accessible
private-token: ${{ secrets.CSA_PRIVATE_TOKEN }}
allow-private-stats: true
```

| State of `CSA_PRIVATE_TOKEN` | Result |
| --- | --- |
| Missing or empty | Public scan. No private API requests. |
| Valid, with eligible projects | All eligible public projects and the [top 100 private projects by code](measurement.md#private-access). |
| Valid, with no eligible private projects | Only eligible public projects contribute. |
| Invalid, expired, wrong owner or failed scan | The workflow fails and leaves the last card in place. |

GitHub [resolves a missing secret to an empty string](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).
Only the optional private credential controls this fallback. The job's
`github.token` cannot enable private discovery. Do not pass
`private-repositories` in this mode. Restrict the token to repositories
whose aggregate results you approve for the profile. Changes to its grants
take effect on the next scan, including future private repositories if the
token covers all repositories.

Keep the two example workflows separate. The daily scan needs no history or
growth metric. It leaves any existing public series intact. If you maintain
history elsewhere, use separate files for public, selected and accessible
scans. A scope mismatch stops the update.

## Selected private repositories

For a fixed list of projects, first review a local preview and the
[token setup](../README.md#private-repositories). Pin the analyzer to a
reviewed SHA that supports these inputs. Supply two separate Actions secrets
to the analyzer step in the read-only job. Never give them to the publish
job or a workflow running untrusted code.

| Analyzer input | Value |
| --- | --- |
| `include-private` | `true` to select private sources |
| `private-scope` | `selected` (default) |
| `private-repositories` | `${{ secrets.CSA_PRIVATE_REPOSITORIES }}` with 1–100 exact, comma-separated names |
| `private-token` | `${{ secrets.CSA_PRIVATE_TOKEN }}` with read-only Contents and Metadata on those repositories |
| `allow-private-stats` | `true` only after approving disclosure of aggregate counts and language data |

Both flags default to false. Missing names or credentials in selected mode
fail before any network request.

### Protect private statistics in either mode

Keep the usual `token` separate. GitHub job permissions
do not restrict a personal token. Configure its repository selection and
permissions on GitHub. Only share these results when authorized to do so.
Artifacts, step outputs and logs may be visible even without the publish job.
Private sources always bypass the cache and are checked on every run.
Disable runner debug logging. Pass the private credential only to the
analyzer step on a trusted branch. Keep it out of the write job.
Before enabling private scans, remove the public example's history input
and its upload and commit paths. If you need a private series, use a separate
file in trusted storage and review the visibility of past totals and changes
as well as the current card.

## Building and reviewing a release candidate

Build the CLI and Action with [Node.js 26 LTS](https://nodejs.org/en/about/previous-releases).
GitHub runs the JavaScript Action with [`node24`](https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax#runsusing-for-javascript-actions).
Linux CI also exercises the pinned Action and the newly built candidate
under that runtime.
The runtime imports only Node built-ins and relative ES modules compiled by
TypeScript. No npm install runs in a consumer workflow. Use current GitHub-hosted
runners with Git and tar. Self-hosted runners must support Node 24 and the
pinned official Actions.

In a fresh checkout run `npm ci --ignore-scripts`, `npm run lint`,
`npm run typecheck`, `npm test`, `npm run package` and `npm run check:pages`. This regenerates
the JS and synthetic examples, creates a local tarball and smoke-tests both
entrypoints outside the checkout. Review and commit `dist/` with its source
and `action.yml`. CI compares the compiled runtime and previews to Git.
GitHub resolves action.yml, package.json and dist/ directly from the referenced
Git tree. A release asset alone cannot supply them. Packaging does not publish,
tag or push. The npm package is marked private.

For maintenance, review the full commit pins of
[checkout](https://github.com/actions/checkout/releases/tag/v7.0.1),
[setup-node](https://github.com/actions/setup-node/releases/tag/v7.2.0),
[upload-artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.2)
and [download-artifact](https://github.com/actions/download-artifact/releases/tag/v8.0.2).
Follow [GitHub's security guidance](https://docs.github.com/en/actions/reference/security/secure-use)
and revisit [scc integrity and limits](measurement.md) on each update.
