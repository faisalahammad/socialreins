---
description: Draft, check and schedule a SocialReins post
argument-hint: <what to post, networks and when>
---

Use the connected SocialReins MCP tools to prepare this request: $ARGUMENTS

1. Call `list-social-sets` and `list-social-accounts` first. Ask for any missing set, accounts, text, media, time or time zone.
2. Draft the post with `create-post` (one platform) or `create-post-group` (several platforms). Call it with `validate_only: true` first and fix every reported problem without hiding any that remain.
3. Show the person the final text, networks, accounts and scheduled time. Only after they confirm, create the post.
4. Report the created post id, status, scheduled time and targets. Never print a token or put one in the address.
