# Running the GitHub Action

The Action **only writes local files**. It never commits or pushes. Use the
[profile workflow](../examples/profile-workflow.yml) as a starting point.
The example's `@v2` is a placeholder for an unpublished release. Replace it
with a reviewed, reachable full commit SHA containing the built runtime before
enabling the workflow. GitHub cannot fetch a local branch.

## Setup

1. In your public profile repository, place one [marker pair](../README.md#update-a-readme)
   where the result should appear. Keep the markers outside fenced code.
2. Copy the template to `.github/workflows/code-statistics.yml`. Set the
   analyzer ref. Keep the profile repository's own default branch selected.
3. For an initial dry run, remove the `publish` job. Run the workflow manually
   and inspect the one-day artifact. Add the job when automatic commits are
   intended and branch protections permit them.
4. The example schedules Mondays at 03:23 UTC and supports manual runs. A
   concurrency group serializes runs. Analysis times out after 30 minutes,
   publication after five. If the default branch moves, the non-forced push
   can be rejected. Rerun on the newer revision.

The scan job has `contents: read`. Checkout does not persist credentials.
The optional GitHub token is for public REST metadata only. No personal token
is necessary. The sample passes `github.token`. An API error, rate limit,
invalid README or incomplete scan fails the job without uploading results.

Only the separate publication job has `contents: write`. It runs on a successful
changed result, checks out the original workflow SHA, downloads the same run's
artifact into a temporary directory, verifies the digest, copies only the two
declared files and checks the staged diff. It never executes downloaded code.
Keep the upload paths and the publish allowlist in sync when changing filenames
or switching to text-only output. Use the scan job alone if write access is
unavailable. Scheduled runs depend on GitHub Actions being enabled and subject
to the account's normal limits.

## Contract

See [action.yml](../action.yml) for all inputs. Boolean inputs accept true
and false. A personal `username` is required. `include-private` must stay
false. `include-forks` and `include-archived` default to false. `exclude`
is a comma-separated list of repository names. The [CLI display options](../README.md#cli)
also work as Action inputs, without the leading dashes.

| Format | Default destination | With update-readme enabled |
| --- | --- | --- |
| svg (default) | profile/code-stats.svg | Relative card image |
| badge | profile/code-stats.svg | Relative badge image |
| text | profile/code-stats.txt | Inline sentence, no file unless output is set |
| json | profile/code-stats.json | Unsupported |

Use `output` for a different workspace-relative path. `update-readme` defaults
to false and `readme` to README.md. `theme` defaults to light.

The step exposes `complete`, `changed`, `analyzed`, `excluded`, `failed`,
`files`, `code`, `comments`, `blanks` and `languages` through GITHUB_OUTPUT.
Read them as strings. On a per-repository failure, only repository counts
and false completion/change flags are written before the step fails. Earlier
errors can leave no outputs. Never commit files from a failed job.

## Building and reviewing a release candidate

[Node.js 24 LTS](https://nodejs.org/en/about/previous-releases) matches
[GitHub's node24 JavaScript runtime](https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax#runs-for-javascript-actions).
The runtime imports only Node built-ins and relative ES modules compiled by
TypeScript. No npm install runs in a consumer workflow. Use current GitHub-hosted
runners with Git and tar. Self-hosted runners must support Node 24 and the
pinned official Actions.

In a fresh checkout run `npm ci --ignore-scripts`, `npm run lint`,
`npm run typecheck`, `npm test` and `npm run package`. This regenerates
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
