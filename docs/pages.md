# Deploy a reviewed generator build

The [Pages workflow](../.github/workflows/pages.yml) runs only on manual
dispatch. A push to `main` runs CI without publishing. The existing site
uses the `gh-pages` branch until a maintainer switches the source.

## One-time setup after approval

1. Review and merge the workflow. Protect `main` and restrict the
   [github-pages environment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
   to the `main` branch. Configure a required reviewer and prevent self-review
   if independent approval is needed. Entering a SHA alone allows the person
   starting the run to approve it.
2. After approval to change the live site, switch **Settings → Pages →
   Build and deployment → Source** from the branch to
   [GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
   Keep the existing branch until the new deployment has been verified.

## Run a deployment

1. Wait for the push run of [CI](../.github/workflows/ci.yml) to pass on
   the current `main` commit. Review the changes and copy its full SHA.
2. Under **Actions → Deploy approved Pages site → Run workflow**, choose
   `main` and enter that SHA. Review the environment request if configured.
3. Check the deployment URL, compare the served HTML and
   `social-preview.png` with the approved artifact and test a shared design.
   The separate GitHub repository preview still requires a manual upload.

The read-only job runs `npm run check:pages` and packages only `index.html`,
`.nojekyll` and `social-preview.png`. The [deployment job](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
checks the exact CI run criteria and branch head again before deploying.
It never checks out the repository or pushes a commit. If CI changes, the
branch moves before that check, or the artifact expires, start a new manual
run after review. Re-running old jobs is blocked. The final head check and
deployment are separate operations, so a later push cannot cancel a deployment
already in progress.
