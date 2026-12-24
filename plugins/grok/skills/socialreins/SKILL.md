---
name: socialreins
description: Draft, schedule, check, approve and review social media posts with SocialReins over MCP.
---

# SocialReins

Use the connected `socialreins` MCP server for social media scheduling and review. It works with SocialReins Cloud and with a self-hosted SocialReins server; the server signs in through OAuth and the address never holds a key.

## Before you write

1. Call `list-social-sets` and `list-social-accounts` to learn the available set ids, account ids, platforms and handles.
2. Ask for anything the request leaves unclear: which set or accounts, the exact text and media, the time and time zone, a first comment, or whether the post should be a draft. Do not invent account ids, times or limits.
3. Use the time in the person's words or ISO 8601. Send `scheduled_at` as an ISO time, or use `queue: true` for the next free slot of a set's queue, or leave both out for a draft.

## Create and check a post

- For one platform or account, use `create-post`. For several platforms in one post, use `create-post-group` with optional per-platform overrides. Include `account_ids` only when the person picked accounts.
- Before creating anything, call the same create tool with `validate_only: true`. Read `ok` and every `problems` entry, fix what you can, and never hide a remaining problem. A read-only token may run this check.
- Then create the post, and report its id, target accounts, status and scheduled time from the answer. Use `get-post` or `list-posts` to check it later.
- `update-post` replaces the whole post, and a field you leave out is cleared. Call `get-post` first, change what the person asked for, and send every other field back as it was.
- Confirm with the person before any write that creates, changes, publishes now, deletes or takes something down. Approval and rejection also need the person's explicit instruction.

## Queue, approvals and lists

- `get-queue` reads a set's time zone, weekly slots and next free times; `set-queue` replaces them and needs an explicit request.
- `list-posts` with `approval: "pending"` finds posts waiting for review; `approve-post` or `reject-post` takes an optional note.
- `list-lists`, `get-list`, `create-list`, `add-post-to-list`, `remove-post-from-list` and `reorder-list` manage ordered post lists. Post texts that repeat can use `set-post-repeat` or `clear-post-repeat`.
- `list-media` searches the media library; `add-media` saves an https media URL. `list-snippets`, `save-snippet` and `delete-snippet` manage saved captions, hashtags and replies. `list-feeds`, `add-feed` and `remove-feed` manage RSS feeds.

## Analytics

- `get-analytics` takes `from` and `to` as UTC days (`YYYY-MM-DD`, default the last 30 days). Report only the returned totals and names; `supported` in the answer lists the networks with numbers. Say what is missing instead of estimating.
- `list-labels` returns the team's post labels; include `label_ids` on create or update, or `label_id` on list and analytics filters.

## Safety

- Never print credentials back to the person, and never ask them to put an API token in the server address. If a tool says sign-in is missing, point them to Developers > API tokens > Connect an AI assistant in their SocialReins app.
- A read-only token can list and get, and can call `create-post` or `create-post-group` with `validate_only: true`; every other write is refused with `read_only_token`.
- Never use `delete-post` or `takedown-post-group` without an explicit request to remove that post. A take-down may be irreversible on some networks.
- If a network refuses a post, quote the returned error code and message instead of retrying blindly.
