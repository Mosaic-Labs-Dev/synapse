# Security policy

## Supported versions

Synapse is in early development and has no releases yet. Security fixes go to `main`.

## Reporting a vulnerability

Please don't report security problems in a public issue.

Report them privately through GitHub instead: open the repository's **Security** tab and choose **Report a vulnerability** ([direct link](https://github.com/Mosaic-Labs-Dev/synapse/security/advisories/new)). Include what you found, how to reproduce it, and what it could affect.

You can expect an acknowledgement within a few days. We'll keep you updated while we work on a fix, and credit you when it's released unless you'd rather stay anonymous.

## Scope

Synapse stores students' learning data and handles users' own LLM API keys, so we especially want to hear about:

- ways to read or change another student's data;
- API keys being logged, stored or sent anywhere they shouldn't be;
- ways for uploaded course files or model output to run code or reach the server's environment.
