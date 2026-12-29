# First-time profile setup test

The goal is to save a working public profile workflow and README within
three minutes, without a personal access token or a local installation.
Separate user effort from runner time.

## Observe a first-time user

1. Use a disposable public profile repository only with the owner's approval.
   Start with a README, no previous card and a signed-in user who can edit
   the default branch. Use a fresh browser profile. Keep the test project free
   of personal data.
2. Start the timer as the [generator](https://cihatkocak.github.io/Code-Statistics-Analyzer/)
   opens. Ask the participant to add a card that updates weekly. Avoid hints.
   Record the first choice, any duplicate snippets and any request for help.
3. Stop the setup timer when both the marker pair in README.md and the public
   workflow at `.github/workflows/code-statistics.yml` are saved. Verify that
   there is exactly one marker pair and no separate static card link.
4. Only with permission to update that test profile, run the workflow once.
   Record queue time and execution time separately. Verify one rendered card.
   Run again with the same inputs on the same UTC day and check for no extra commit.

| Measurement | Result |
| --- | --- |
| Revision, language and viewport | Pending |
| Unassisted setup under 180 seconds | Pending |
| Queue time and execution time | Pending |
| One visible card and no duplicate commit | Pending |

## Local rehearsal

An automated first visit to the English desktop build at `a6f7869` took
8.217 seconds to save both files in a temporary directory. It copied the
static image first, then replaced it with the public workflow markers.
That prompted a direct setup shortcut after entering a valid username and
clearer English and Turkish instructions. [Browser tests](../e2e/generator.e2e.ts)
exercise that path on mobile and desktop without a GitHub lookup.

The [offline check](../scripts/check-setup.ts) exercised the saved pair with
the exact pinned Action, real Git and scc, and simulated GitHub responses.
The first run embedded the card, the next reported no changes, and an
incomplete scan preserved all three files. The rehearsal excludes human
decision time, GitHub edits, rendering on GitHub and runner delays.

After the change, the desktop English and mobile Turkish walkthroughs
both reached the public setup with one username entry, one setup click
and two copies. Both saved pairs passed the pinned Action test. The only
workflow difference was the translated default card title.

## Automated rehearsal on 2026-12-29

Playwright opened a fresh local Pages build of `2d7698a`, entered the
test login, selected automatic updates and saved the marker pair and
weekly YAML to disk. The English desktop run (1366 × 900) took 0.56 s.
The Turkish mobile run (360 × 780) took 0.45 s. Neither made a profile
lookup. Both file pairs passed `actionlint` and the offline setup check.
These times exclude GitHub edits, human decisions and runner time. The
first-time user measurements above remain open.

### GitHub profile checks

An owner-approved public test profile contained just a sample Python
file, workflows and profile files. The first workflow came from the
generator. The second changed the analyzer reference and the card title
to make the Marketplace update visible. Both used public mode. Times
below come from the GitHub Actions run and job timestamps in UTC.

| First run | Wait for scan | Scan | Wait for publish | Publish | Total elapsed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Source Action `626bf84` | 25 s | 9 s | 21 s | 6 s | 62 s |
| Marketplace v2.0.0 `a425e41` | 7 s | 7 s | 7 s | 6 s | 27 s |

Elapsed time includes workflow finalization. Both runs rendered one
card in the repository README and on the public profile. A successful
same-day repeat of each workflow skipped publication and left the branch
head unchanged. One earlier Marketplace repeat was still waiting for a
runner when the replacement finished.

A separate job with read-only permissions compared both Actions with the
local CLI using [GitHub's Spoon-Knife example](https://github.com/octocat/Spoon-Knife/tree/d0dd1f61b33d64e29d8bc1372a94ef6a2fee76a9).
The selected sample author last touched 37 lines, including 29 code
lines. The profile repository stayed at 196 code lines with or without
community attribution. The example author address did not appear in
the checked logs or cards. The community card was never published.

For each Action, a missing sample project produced `complete=false` and
`changed=false`. SHA-256 checks confirmed the saved README, SVG and
history were unchanged. The temporary author secret was removed and
both test workflows were disabled after the checks.
