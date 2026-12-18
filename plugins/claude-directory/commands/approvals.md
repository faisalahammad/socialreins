---
description: Review posts waiting for approval in SocialReins
argument-hint: <optional set or note>
---

Use the connected SocialReins MCP tools to review approvals: $ARGUMENTS

1. Find the set with `list-social-sets` if one is named, then call `list-posts` with `approval: "pending"`.
2. Show each waiting post with its account, platform, scheduled time and text excerpt.
3. Only approve or reject posts the person explicitly chooses, using `approve-post` or `reject-post` with any note they give.
