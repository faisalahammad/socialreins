# Security policy

## Reporting a vulnerability

Please do not open a public issue, pull request or discussion for a security problem.

**Report it privately on GitHub:** open this repository's [Security tab](https://github.com/socialreins/socialreins/security), choose **Report a vulnerability** and fill in the form. Only the maintainers can read it. If you cannot use GitHub, email **security@socialreins.com**.

Include what you found, how to reproduce it, and what an attacker could do with it. We will acknowledge your report, keep you updated while we work on a fix, and credit you in the release notes if you want.

## Scope

This policy covers every repository in the [socialreins](https://github.com/socialreins) organization (this one, and [brain](https://github.com/socialreins/brain), the API) and the hosted service at socialreins.com.

Not in scope: a social network's own bugs (report those to the network), and a problem that needs the attacker to already hold the server's `ENCRYPTION_KEY`, its database or its admin account.

## Supported versions

Fixes go to the `main` branch and into the next release (see the [releases](https://github.com/socialreins/socialreins/releases)). Run the newest release; older ones do not get fixes on their own.
