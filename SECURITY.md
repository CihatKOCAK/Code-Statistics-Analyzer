# Security policy

## Scope

Security fixes target the current v2 code on `main`, including the CLI,
GitHub Action and offline Profile Card Generator. The scripts in `legacy/`
are archived for reference.

Report unexpected access to files or repositories, execution of scanned
code, unsafe workflow permissions and exposure of credentials or private
data. Keep the details out of public issues, pull requests and CI logs.

## Report a vulnerability

1. Open the [repository Security tab](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/security).
   If **Report a vulnerability** is available, use that private form.
2. If the button is missing, [request a private contact](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/issues/new?title=Private%20contact%20request&body=How%20can%20I%20contact%20the%20maintainer%20privately%3F).
   This request is **public**. Send only the prefilled question. Wait for
   a private channel before describing the issue.
3. In private, include the affected commit or Action reference, the
   component, expected and observed behavior, impact and minimal steps
   using a disposable repository with synthetic data.

Never send live credentials, private repository names, proprietary source
or unredacted logs, even in a private report. If a credential was exposed,
[revoke or rotate it](https://docs.github.com/en/code-security/secret-scanning/working-with-secret-scanning-and-push-protection/remediating-a-leaked-secret)
and review where it was used. Removing a log or commit alone leaves a
leaked token usable.

For counting errors or display issues with no security impact, use the
[bug report form](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/issues/new?template=bug_report.yml).
