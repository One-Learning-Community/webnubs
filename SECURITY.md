# Security

Please report a vulnerability privately, not in a public issue.

Use GitHub's private vulnerability reporting: open the **Security** tab of this repository and choose
**Report a vulnerability**. Include what you found, how to reproduce it, and which package and version
it affects.

We will acknowledge a report, say whether we can reproduce it, and tell you when a fix is released.

Until 1.0, only the latest release of each package receives fixes.

The installers in this project (`@webnubs/installer`, and `webnubs/laravel`'s widget registry) are a
security boundary: they verify a widget's hash before installing it, and a way around that check is in
scope for a report.
