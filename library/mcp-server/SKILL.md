---
name: mcp-server
description: Use when building, extending, debugging or installing an MCP server, or connecting Claude or another assistant to your own service, database or API, and when a connector does not start, its tools are not used, or a tool answer is too long. Covers whether you need one, choosing tools, local or remote, errors, login, safety and testing with a real client.
from: ecc/mcp-server-patterns, ecc/mcp-dependency-review, agent-studio/mcp-builder, agent-studio/mcp-catalog, agent-studio/mcp-developer, noca/controller-errors, noca/local-mcp
---

# MCP server

The usual mistake is to mirror the API: one tool per endpoint, raw JSON back. The user of this interface is a model with limited context, so design for its tasks, not for your routes.

## Is it the right thing

- A command-line program that already does the job, plus a short skill that explains it, is less work and costs no context until it is used.
- An MCP server pays off for login on behalf of a user, for clients without a shell, for state between calls, or for limits that must be enforced in code.
- Look for a server run by the service itself first. Old lists of "official" reference servers include several that are archived, so check the repository's state and last release before installing one.

## Choose the tools

- Write down five to ten things people will really ask. Build the tools those need and nothing else. Every tool definition can take context in every session.
- Combine calls that always go together: `schedule_meeting`, not `list_users` + `list_slots` + `create_event`.
- Do not go to the other extreme with one `do(action, params)`. The client can then neither describe it, validate it nor ask permission for it.
- Keep reading and writing in separate tools, so a person can allow one and not the other.
- Description: what it does, when to use it, when to use the neighbour instead, and what it returns. This text decides whether the tool gets picked.
- Parameters: names that explain themselves (`customer_id`, not `id`), an `enum` for fixed choices, the format and an example for dates and ids. Accept what the model has at hand. If it only knows a name, take a name or offer a search.
- Set the annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) truthfully. They are hints for the client. They enforce nothing.
- Not every client supports resources and prompts. Anything essential must also be reachable as a tool.

## Answers

- Return the fields the next step needs, with readable names next to ids. No raw API dump.
- Page every list, with a small default. Say how many there are in total and how to get the next page.
- Put a cap on size, and when you cut, say it in the text with a way to narrow down. Clients cut or reject long output at limits of their own.
- For structured output declare an `outputSchema` and return `structuredContent`, plus a text version for clients that only read text.

## Errors

- A failed operation is a normal result with `isError: true` and a text the model can act on: what was wrong, which values are allowed, whether to retry. Protocol errors are for unknown tools and malformed requests.
- "No results" is not an error. Say which filter was applied.
- Give each outgoing call a timeout shorter than the client's, and return an error yourself.
- Catch unexpected errors too. Log the detail, return a short message with a reference. Stack traces and upstream messages can contain tokens.
- The model will repeat a write after a timeout. Take an idempotency key or check whether it already happened.
- Put "can be retried" in every error, as a field. Rate limit, busy, unavailable: yes. A timeout or a crash halfway: unknown, so say whether the work had started. Everything else: no. Make the code that builds an error demand the field.

## Local or remote

**stdio**, for one user on one machine:

- stdout belongs to the protocol. One `console.log`, a banner or a library that prints breaks the connection, often with a vague parse error. Send all logs to stderr.
- The client starts the process with a different working directory and a smaller environment than your terminal. Use absolute paths and pass variables in the config.
- On Windows `npx` is a `.cmd` file, and some clients cannot start it directly: use `cmd` with the arguments `/c npx ...`.

**Streamable HTTP**, for several users or a hosted service:

- The older HTTP+SSE transport is deprecated. Add it only for a client that you know needs it.
- The 2026-07-28 specification has no protocol sessions. Create a server instance per request, or per session for older clients. One shared instance can mix up the answers of different users.
- Validate the `Origin` header, and bind to `127.0.0.1` when it is only meant for this machine. Otherwise any web page can reach it.
- Use OAuth as the specification describes. Verify that a token was issued **for this server**, and never pass the client's token on to another API.
- A session id or state handle is not a login. Check authorisation on every call.

SDK method names have changed between versions. Read the types of the installed version or the current documentation, not an example from memory, and pin the version.

## Safety

- Treat arguments as input from a stranger. The model may be repeating text from a web page or an e-mail.
- Read-only SQL needs a database role that can only read. Putting `BEGIN READ ONLY;` in front of the query text is no protection: the query can contain `COMMIT;` and go on.
- File access: resolve symlinks, then compare path segments. A plain `startsWith("/data/app")` also accepts `/data/app-secret`.
- A tool that fetches any URL reaches your internal network and cloud metadata. Restrict hosts, and check again after redirects.
- Run commands with an argument list, never as a composed shell string.
- Require a second step for what cannot be undone: a preview that returns a token, then a call that needs it.
- Use the narrowest credentials that work. Keep secrets out of arguments, results and logs.

## Installing someone else's

- `npx -y package` runs whatever is newest at every start. Pin the exact version, or the digest for a container image, and read the changes before updating.
- Its tool descriptions go straight into the model's context. Read them as you would read code.
- Do not commit a config with keys in it. Refer to environment variables. Refuse a server address with a user name, a query or a fragment in it: that is where keys end up.

## Prove it

1. `npx @modelcontextprotocol/inspector node dist/index.js`: all tools appear, and each works with good, bad and missing arguments.
2. Connect the real client and ask for the five to ten tasks in ordinary words, without naming a tool. Read which tool was picked and with which arguments. A wrong choice is repaired in names and descriptions first.
3. Try the largest realistic answer, an expired login, the upstream service being down, and the same write twice.
4. Remote: two users at once must never see each other's data, and a call without a token must fail.
5. Run one test through a real client connection in CI, so that stray output on stdout is caught.

False passes: calling the handler functions directly, a test prompt that names the tool, and a green Inspector for a server that the real client cannot start.
