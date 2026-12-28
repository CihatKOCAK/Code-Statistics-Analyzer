# GitHub Marketplace preparation

This is a draft for a future release. The Action runs from the Git tree
at a reviewed commit. Building an npm archive or the Pages site has no
effect on the Marketplace listing.

## Listing draft

**Code Statistics Analyzer** generates README statistics from committed
source files. Choose an SVG card, badge, text or JSON. Schedule your own
workflow on GitHub without hosting a stats server.

Start with the [weekly public workflow](../examples/profile-workflow.yml).
It uses the profile owner and needs no personal credential. The
[optional-token workflow](../examples/accessible-profile-workflow.yml)
can include private aggregates. Read the [privacy settings](action.md#automatic-private-discovery)
before granting access. Review [security reports](../SECURITY.md) privately.

Developer tools is the suggested category.

## Candidate review

1. Review [GitHub's Marketplace requirements](https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace).
   Verify name availability and category in GitHub before release.
   The repository owner handles any terms of service.
2. Confirm that one root [action.yml](../action.yml) declares the Node 24
   entry point and supported branding. Inspect the full candidate tree,
   including the rights to historical material in `legacy/`. Keep unverified
   material out of redistribution. Resolve whether the Action needs its own
   distribution repository before selecting the release source.
3. Follow the [clean checkout instructions](action.md#building-and-reviewing-a-release-candidate).
   Verify Linux, Windows and macOS checks for the exact candidate and
   compare rebuilt `dist/` and sample cards to the committed files.
4. Exercise the pinned public example in a disposable profile with the
   write job removed. Check that a second run is unchanged and a failed
   scan keeps the last good output. Use synthetic fixtures for private data.
5. Review [release notes](../CHANGELOG.md), migration guidance, third-party
   licenses and the scc checksums. Prepare a version and corresponding
   commit pin. Do not point examples at an unpublished tag.

Publishing requires a separate decision. No local command in this guide
creates a release, accepts terms, pushes a tag or uploads an npm package.
