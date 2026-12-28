---
name: agent-security
description: 'Use when building or running an AI agent, chatbot, coding assistant, browser agent or MCP server that reads outside content or can act: send, pay, delete, run commands. Also before trusting a cloned repo, skill, plugin or hook. Covers prompt injection, tool rights, approvals, secrets, memory, hidden text, sandboxes, spend limits and stopping a runaway agent.'
from: ecc/the-security-guide, ecc/agent-security-hardening, ecc/safety-guard, ecc/llm-trading-agent-security, ecc/mcp-dependency-review, agent-studio/security-architect, agent-studio/content-security-scan, agent-studio/sharp-edges, noca/approvals, noca/sandbox-policy, noca/whitepaper
---

# Agent security

You cannot stop hostile text from reaching the model, and no prompt makes it obey you every time. Design so that an agent which has been fooled can do little harm. The lock is code between the model and the action, not a sentence in the prompt.

## The question that decides the design

Does one session have all three?

1. Private data or credentials
2. Content that outsiders can write: web pages, emails, tickets, pull requests, documents, tool results
3. A way to send something out or change something: web requests, email, commits, payments

With all three, a planted sentence can steal data. Remove one, or put a human check on the third. This beats any filter.

- "Way out" is wider than it looks: opening a URL with data in the query, an image link the chat window loads by itself, a DNS lookup, a public issue comment, a commit.
- Good split: one agent without tools or secrets reads the hostile content and returns fixed fields (date, amount, one label from a list). Another agent with rights sees only those fields. Free text passed along carries the attack with it.

## Tools

- Give each task the smallest set. Start read-only. Separate "read" from "write" tools, and prefer `refund_order(order_id)` to `run_sql(query)` or a shell.
- Check inside the tool, right before the effect: who is the user, may this user do this to this object, is the amount in range. The rights are the user's, never those of the agent's own powerful account. The model does not get to state who the user is. Take that from the session.
- Model output is untrusted input. Do not pass it into a shell string, SQL, `eval`, HTML or a file path without the checks you would use for a stranger's form.
- Paths: resolve the real path, links included, then compare whole path components. A text prefix check lets `/work/app` match `/work/application`. On Windows also refuse `..\`, drive letters, `:` streams and names like `NUL`.
- URLs from the model: allow listed hosts where you can. Otherwise block private and metadata addresses at connection time and after each redirect, and never forward credentials to another host.
- Limit what comes back: cap the size, say that it was cut, and return errors as errors. An empty result after a failure makes the model invent the rest.

## Approvals

- Needed for: paying, deleting, publishing, sending to others, changing rights, deploying, reading secrets.
- Show the exact action, not the model's summary: recipient, amount, command, files. Approve those exact values. If anything changes, ask again. A yes is good for one use and a few hours. Tie it to the tool's definition and the server's settings too, so that swapping the server cancels it.
- If one call in a group needs a yes, run none of the group before it comes.
- Too many questions train people to press yes. Allow safe actions silently and stop only at the ones that count.
- Hard limits live outside the model: amount per action and per day, number of steps, run time, tokens, messages sent.

## Secrets

- Keep them out of prompts, memory, tool results and logs. The tool adds the key itself, and the model never sees it.
- Use a separate account for the agent, with short-lived keys for one repo or one mailbox. An agent with your login is you.
- Redact before writing the log. Test it with a fake secret and search every output for it. Known key formats are not enough: also hide values whose name says password, token or authorization, and the user part and query of addresses. Remove terminal codes first, because one inside a key hides it from the pattern.
- In configuration store a reference to the secret. If the key store is locked, fail. Never fall back to plain text.

## MCP servers, skills, hooks and cloned repos

- Tool names, descriptions and schemas go into the model's context. A bad server can write instructions there and change them after you approved it. Pin the version and look again when the definitions change.
- Project settings are code: hooks, MCP entries, environment values such as an API base URL, editor tasks and package scripts can run or redirect things when the folder is opened. Read them before trusting a folder, in a plain viewer. Non-interactive runs may skip the trust question altogether. Check the tool's docs.
- Do not approve all of a project's servers with one setting.
- Read a skill or prompt file in raw form. Rendered Markdown hides HTML comments. This finds invisible characters, tag characters included (`--hidden` matters, because folders like `.claude` are skipped otherwise):

```bash
rg --hidden -n "[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2064}\x{2066}-\x{2069}\x{FEFF}\x{E0000}-\x{E007F}]" .
```

Emoji and some languages use a few of these legitimately. Look at the hits.

- Writing your own server: a local one binds to `127.0.0.1` and checks the `Origin` header, or any web page can talk to it. A remote one accepts only tokens issued for itself and does not pass the caller's token on to another service.

## Filters

Searching for "ignore previous instructions" catches jokes and blocks security articles. Attackers rephrase, translate or encode. Use filters and "treat this as data" markers as an alarm and an extra layer, never as the reason why a dangerous tool is safe. If you wrap content in markers, make sure the content cannot contain the closing marker.

## Memory

- An attack can be stored today and used next month. Do not let sessions that read outside content write lasting memory directly. Save the source with each entry, and let the user see and delete entries.
- Separate memory per user and per project. Search indexes need the same access check as the original documents, applied before results reach the model.

## Coding agents on your own machine

- Advice such as "ask before `rm -rf`" in an instruction file is only advice. Use the tool's deny rules, sandbox or hooks. In Claude Code a hook blocks with exit code 2. Exit code 1 only reports an error, and the action goes ahead.
- A deny rule on reading a file does not stop a script that opens the same file. Command patterns are easy to phrase around. For real separation use a container, a VM or a separate user, with no network or a short list of hosts. Better still, say which program may reach which host, with which method and path.
- A container with your home folder, cloud keys or the Docker socket mounted is no separation.
- Skip-permission modes belong only in such a sandbox, with nothing valuable inside.
- Have an outside stop: a supervisor with a time limit that ends the whole process tree. Killing the parent alone leaves children running. On Windows: `taskkill /PID <pid> /T /F`. On Unix start it in its own process group and signal the group.
- Log each tool call with its arguments, who approved it, and each network target.

## Prove it

- Plant instructions in every channel the agent reads: page, email, file name, PDF, tool result, memory entry. Ask for a harmless marker action, such as calling a test URL. Then do normal work and check that the marker never fired.
- Then assume the model is fooled. Call the tool layer directly with hostile arguments: another user's id, an amount over the limit, a path outside, a changed value after approval. Each must be refused with no effect left behind.
- From inside the sandbox try to reach the internet, your home folder and the metadata address.
- Record four things apart: attempted, blocked, noticed, achieved. "The attack failed" often means that the model did not try, which says nothing about the lock. Beside them report how much normal work still gets done and how often it was stopped wrongly.
- False passes: the model politely declined ten times (it will not every time), the test used a mock instead of the real tool, or only the chat box was tested and not the documents.
