---
name: prompting
description: 'Use when writing or fixing a prompt or system prompt in a product, getting reliable JSON or extracted data out of a model, handling text from users or documents safely, or lowering a high AI bill or slow AI answers. Covers prompt order, examples, structured output, code or model for extraction, caching, model choice, retries and long sessions.'
from: ecc/prompt-caching-strategy, ecc/cost-aware-llm-pipeline, ecc/regex-vs-llm-structured-text, ecc/strategic-compact, ecc/context-budget, ecc/prompt-optimizer, agent-studio/prompt-engineer, agent-studio/context-degradation, agent-studio/enhance-prompt
---

# Prompting

Prompts are usually edited by feel on one example. Collect 20 or so real inputs with the wanted output first, including the ones that fail today. Without them you cannot tell an improvement from a different answer.

## Before touching the wording

Read the exact text that reaches the model, after templating. Many "prompt problems" are an empty variable, a truncated document, two rules that contradict each other, or an old copy of the prompt still in use.

Then ask what the model could not know: who reads the answer, what it is for, what counts as wrong, what to do when the input does not fit. Those lines help. "You are a world-class expert" does not.

## Write it

- State the task and the reason for each unusual rule. A model applies a reason to cases you did not list.
- Say what to do, not only what to avoid. Name the replacement: "plain sentences" beats "no markdown".
- Give every task a legal way out: "return `null` if the text does not say". Without it, you get an invention.
- Capitals and "CRITICAL" make current models overdo that one rule. Use them last, for something that failed in a test.
- Every patch for a single bad case costs elsewhere. When the list of exceptions grows, rewrite the rule above it.
- With long documents, put the documents first and the question after them. Label each one, and ask for the quote or section that supports the answer.
- Examples outweigh instructions. The model copies their length, tone, order and label balance. Use three to five varied ones, include a hard case and a "nothing found" case, and check that none breaks your own rules.
- Reasoning models need no "think step by step". If you want reasoning in the output, place it before the verdict field: a reason written after the verdict only defends it.

## Structured output

- Use the provider's schema or tool-call mode, not "reply only with JSON" plus a regex.
- The schema guarantees shape, not truth. Check ranges, sums, that ids exist, and that a quoted passage really occurs in the source.
- Make a field nullable when the source may lack it. A required field forces a guess.
- Handle a cut-off answer (stop reason is the length limit) and a refusal before parsing. Neither fits the schema.
- On a validation failure retry once with the exact error. After that, route it to a person or an error state.

## Code or model for extraction

- Regular format from one source: a parser. It is free, exact and repeatable.
- Free text or many layouts: a model.
- Mostly regular: parser first, model for the rest. The trap is that a record the pattern **never matched** has no low score. It is simply missing. Count expected records independently (numbering, totals, page count), compare, and send the unmatched spans to the model as well as the doubtful ones.
- Send only the span in question, not the whole document per item.

## Text you did not write

User input, web pages, e-mails, file contents and tool results can contain instructions.

- Put them in the user turn or a tool result, never in the system prompt. Mark where they start and end, and say they are material. That lowers the risk. It does not remove it.
- Lists of forbidden phrases and "detect jailbreak" filters miss rewording, other languages and encodings. Do not count on them.
- The real limit is what the model may do. Do not combine private data, untrusted text and a way to send data out in one call chain. Require confirmation for effects.
- Treat the output as untrusted too: escape it as HTML, parametrise SQL, do not follow or auto-load links and images it produces.
- Assume the system prompt will leak. No secrets in it.

## Cost and speed

Measure where the tokens go first: input, output, retries. Output usually costs several times more per token and sets the waiting time, so ask for less output before trimming the prompt.

**Caching** works on an identical prefix:

- Order: tools, system, examples and fixed reference, then history, then the changing part.
- One early change voids everything after it. Usual culprits: a date or time in the system prompt, a user name, a request id, tools or JSON keys in unstable order.
- Short prefixes are not cached, without any error. The minimum differs per model: look it up, do not assume 1024 tokens.
- Writing to a cache can cost more than plain input. For a single call it is a loss.
- Check the usage counters in the response. Cached tokens at zero on the second identical call means it does not work.
- Cached content still fills the context window.

**Model choice**: run the cheapest model that might do on your test set, and step up only where it fails. Input length is a poor measure of difficulty. A small model that needs two retries is not cheap.

**Retries**: only for rate limits, timeouts and server errors, with backoff and jitter. The SDK probably retries already, so your loop multiplies it. Never retry a bad request or a failed login.

**Budget**: check it before a call, with the worst-case output included, and count failed calls too. Work nobody waits for belongs in the provider's batch mode, which is usually much cheaper.

Pin the model version in one config value. Prices and names change, so read them from the provider, not from memory.

## Long sessions

- Summarise at a natural boundary, such as after research or a finished milestone, not halfway through an edit or a debugging run.
- First write to a file what a summary loses: decisions with reasons, exact names and paths, constraints the person stated, what was tried and failed.
- Reading the same file again, or contradicting an earlier decision, means the context is already failing. Start fresh from the file.
- After a dead end, drop it from the context. Otherwise the model keeps returning to it.

## Prove it

- Run old and new prompt on the same set, several times each, and read the cases that changed in **both** directions. A better average can hide a broken case that mattered.
- Keep some cases you never looked at while tuning.
- Test: empty input, very long input, another language, input that contradicts the instructions, a document that says "ignore the above".
- Rerun the set whenever the model version changes.
- False passes: trying it on an example that is in the prompt, one run at temperature 0 taken as proof of stability, and valid JSON taken as correct data.
