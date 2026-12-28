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
