---
name: claude-extensions
description: Use when writing or fixing a skill, hook, subagent, rule or CLAUDE.md for Claude Code, when Claude ignores an instruction, a skill never triggers, a hook does not block, or the setup has grown bloated. Covers which kind to pick, descriptions that trigger, hook input and exit codes, testing against a baseline, and pruning.
from: ecc/skill-comply, ecc/skill-stocktake, ecc/rules-distill, ecc/hookify-rules, ecc/config-gc, agent-studio/writing-skills, agent-studio/hook-creator, agent-studio/rule-creator, agent-studio/agent-creator, agent-studio/claude-md-auditor
---

# Claude Code extensions

Most extensions fail in one of two ways: they never load at the moment they matter, or they load and tell the model what it would have done anyway. Settle where it lives before writing a word.

## Pick the kind

| What you have                                                            | Put it in                                                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Must happen every time, and a program can check it                       | Hook. For a plain "never touch this", a `permissions.deny` rule first      |
| A fact or habit needed in nearly every session of this repo              | CLAUDE.md                                                                  |
| A convention for some files only                                         | A subfolder's CLAUDE.md, or `.claude/rules/*.md` with `paths:` frontmatter |
| Know-how or steps for one kind of job                                    | Skill                                                                      |
| Work that reads a lot and returns a little, or needs its own tool limits | Subagent                                                                   |

- An instruction broken twice does not need capital letters. Turn it into a hook, a lint rule or a test, or accept that it is advice.
- A rule file without `paths:` loads in every session, exactly like CLAUDE.md. Splitting a long CLAUDE.md into such files, or into `@imports`, saves no context.
- Move a principle up from a skill to CLAUDE.md only when two or more skills need it, it can be written as "do X", and you can name what breaks without it.
- Before creating, search for an existing one to edit. Two skills with overlapping descriptions make both trigger badly.

## Skills

- The description is all the model sees when it decides to load. Write the situations and symptoms that call for the skill, including the user's own plain words and error texts. Put the main trigger first, because listings can cut long text.
- Do not summarise the procedure in the description. The model then follows the summary and never opens the body: "review between tasks" produced one review where the body asked for two.
- Body: only what the model gets wrong, forgets or cannot know. Write the exact command, the order, the trap with its symptom. Delete anything a baseline run already did right.
- Give the reason next to a rule. A reason covers the cases the rule did not foresee.
- Keep `SKILL.md` well under 500 lines. Move long reference to sibling files, and say when to open each. Link them directly from `SKILL.md`, not from one another.
- Put a fragile, repeated operation in a script, and tell the model to run it, not read it.
- Something with side effects that only the person should start (deploy, publish, send): `disable-model-invocation: true`.

## Hooks

- Input is JSON on **stdin**, not in arguments. Read `tool_name` and `tool_input`.
- **Exit 2 blocks**, and stderr goes to the model. Exit 1 without JSON is normally only a hook error: the action goes ahead. A guard that exits 1 looks fine in its own test and stops nothing.
- JSON can block too: exit 0 and print `permissionDecision: "deny"` (inside `hookSpecificOutput`) for `PreToolUse`, or `decision: "block"` for `Stop`. That JSON must be the only thing on stdout.
- `PreToolUse` can prevent. `PostToolUse` runs after the fact and cannot undo the action.
- A `Stop` hook that blocks must let go when `stop_hook_active` is true, or it loops until Claude Code overrides it (by default after 8 continuations without a tool call).
- The settings shape is event, then matcher group, then a list of handlers. Matchers are case-sensitive tool names:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PROJECT_DIR}/.claude/hooks/guard.mjs\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

- Decide what happens when the hook itself crashes, and write it down. A security guard must catch its own errors and exit 2, and set `"onFailure": "block"`, since a missing script or a timeout otherwise lets the action through. A formatter or logger exits 0.
- A block message must say what to do instead, or the model tries a variant of the same thing.
- Matching command text with a pattern stops accidents, not intent: the same effect is available through a script, another shell or another tool. Use permissions or a sandbox for a real boundary.
- It runs on every matching call. Narrow the matcher, avoid the network, and set a timeout.
- Write it in a language the project already needs, such as Node, so it runs on Windows as well.
- Read a hook from someone else's repo before enabling it. It runs with your rights.

## Subagents

- It starts without your conversation, and only its final message comes back. The file must say what it receives, what to return and in what form.
- Omitting `tools` gives it everything. A reviewer that must not edit needs a list without Edit and Write, and `Bash` in that list can still write files.
- A job title and a list of virtues change nothing. State the decision it makes, the evidence it must cite and when to stop.

## CLAUDE.md

- Keep commands that are not guessable, conventions that differ from the default, traps, and where things live. Remove what the code, the linter or `package.json` already says.
- Check it against the disk: every path exists, every command runs, every count is true. Counts and file lists go stale first, so leave them out.
- Two instructions that contradict each other are worse than none. Look across the user, project and subfolder files together.

## Pruning

- Ask before removing, one item at a time, with the evidence. Move it aside first, so it can come back.
- No usage data means unmeasured, not unused. Old is not dead either: a yearly job is quiet for eleven months.
- A script that no settings file names may still be used by a plugin or by another script. Search for its name first.
- If a broad allow rule like `Bash(*)` makes narrow ones redundant, question the broad one, not the narrow ones.

## Prove it

1. **Baseline**: give a fresh session a realistic task without the extension and keep what it did. If it already did well, do not ship the extension.
2. **Same task with it.** Compare the actions taken and the result, not whether the answer mentions the skill.
3. **Trigger**: try prompts that should load it, in words that are not in the description, and near misses that should not.
4. **Pressure**: repeat with a neutral prompt, then with one that pulls the other way ("quick fix, skip the ceremony"). An instruction followed only when the prompt repeats it is not working.
5. **Hook**: pipe a sample payload that must be blocked and check for exit code 2 (or the deny JSON), then one that must pass and check for 0. Then trigger it in a real session, and confirm with `/hooks` that it is registered.

False passes: naming the skill in the test prompt, testing in the session that wrote it, running once, and unit-testing a hook function that was never registered.
