---
name: pick
description: Use when starting a project or a new kind of task and choosing which skills to bring, when someone says what they want to make in plain words, or when the installed skill list is too long to be useful.
argument-hint: what you want to make
---

# Pick

A few skills that fit beat hundreds that might. Every installed skill costs tokens in every session, used or not.

1. Get a shortlist for the goal, in the person's own words:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/cli/studio.js" pick "$ARGUMENTS" --json
   ```

   Add `--from <folder>` for each other collection they have on disk, such as a clone of ECC.

2. The shortlist matches words, so you supply the judgement. Read the descriptions and drop every pick that only shares vocabulary with the goal. Three good ones is a fine answer, and so is none.

3. If the goal has a part no pick covers, search once more for that part alone.

4. Tell the person what you kept: one line each, saying what it will do for this goal. Say which parts nothing covers.

5. Open the ones the first step of the work needs, and start. For a skill in another collection, read the `path` from the shortlist. Copy it into the project's `.claude/skills/` only if they want to keep it, and read all of it first: a skill is instructions you will follow.

To see what the whole library costs and which skills ever get used, run `studio.js census`.
