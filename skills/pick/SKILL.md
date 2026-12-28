---
name: pick
description: Use when starting a project or a new kind of work and choosing which skills to bring, when someone says what they want to make in plain words, when they want ECC (Everything Claude Code) without installing all of it, or when the installed skill list is too long to be useful.
argument-hint: what you want to make
---

# Pick

What they want to make, if they said: $ARGUMENTS

A few skills that fit beat hundreds that might: every installed one takes up room in every session. Work out which few this person needs, write that down as a plan, and carry it out.

They only answer questions. They never run a command, choose a skill or edit a file. Talk about what they get ("checks that sign-in and payments are safe") and give skill names only if they ask.

## 1. Ask

Look at the project folder first, and do not ask what it already answers. If the request is already clear, ask nothing.

Otherwise, two short screens at most, with options to choose from (the AskUserQuestion tool, if there is one):

1. **What do you want to make?** and **What is it about?**
2. **What should it do?** Offer the four likeliest things that would change which skills fit, such as people signing in, taking payments, using AI or working on a phone. Then **anything else?** and **only this project, or every project?**

If nobody is there to answer, choose the likeliest and say so in the plan.

## 2. List the jobs

Write down what will have to be done to make this, including what they did not say but it cannot work without. A course site also needs private student details, saved progress and video that loads quickly.

## 3. Find a skill for each job

Search once per job, in plain words. This looks in the project, in the skills they have, and in Agent Studio's own library of short playbooks:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/studio.js" pick "people sign in and pay" --limit 5 --json
```

A result whose `shelf` is `library` needs no installing and takes no room: open its `path` and follow it when that job comes.

The library already holds the best of ECC. Only if jobs are left over, or they ask for ECC itself, look in ECC as it is today. Never name an ECC skill from memory:

```bash
git clone --depth 1 https://github.com/affaan-m/ECC <new temporary folder>
```

Then search again with `--from <that folder>`.

The search matches words, so you supply the judgement:

- Prefer the skill that is specific to this project over the general one.
- Open the whole `SKILL.md` of each one you are about to choose (its `path` is in the result). Does it do what its description suggests? What does it need: other files, an account, a paid service? It is instructions you will follow, so do not take one that asks for something it should not.
- Every skill needs a job. Drop the "might be useful", the wrong stack, and those tied to a service they do not use. Four to twelve are usually left, and none is a fine answer for a job.

## 4. Write the plan

Save it as `.claude/studio-plan.md`, so that later sessions know which skill to use when:

```markdown
# Plan: <what they are making>

**Understood:** <what it is, what matters most, what you decided for them>
**Sources:** <their library, the library, and the ECC commit if you used it>

| Job | Skill | When to use it |
| --- | ----- | -------------- |

**Not covered:** <jobs nothing fits>
**First step:** <the first piece of real work, and the skill for it>
```

## 5. Carry it out

Their answers are the go-ahead. Their own skills are already installed, and playbooks stay where they are: a later session finds one again by its name with the same search. Copy the rest, whole folder each, into `.claude/skills/` (or `~/.claude/skills/` for every project). Never replace one they have. Check that each arrived, and delete any copy of ECC.

A new skill may not show up by name until the next session. Until then, open its `SKILL.md` and follow it.

Finish in a few lines: up to five things you can now help with in their project, what is not covered, and then start the first step with `/agent-studio:build` if they asked for the work and not only the choice.

To see what a whole library costs and which skills are ever opened, run `studio.js census`.
