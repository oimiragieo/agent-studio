---
name: evaluation
description: Use when you need to know whether an AI feature, prompt, model or agent is good enough, whether a change made it better or worse, which model or tool to choose, or whether an AI judge can be trusted. Covers building a test set, choosing graders, checking a model that grades, how many runs a claim needs, and the ways a score lies.
from: ecc/eval-harness, ecc/agent-eval, ecc/agent-evaluator, agent-studio/agent-evaluation, agent-studio/judge-verification, agent-studio/model-benchmark, noca/failure-analysis, noca/whitepaper
---

# Evaluation

The usual failure is not a missing score but a score that cannot be wrong: a judge that likes everything, a set the prompt was tuned on, or a difference smaller than the noise. Before running anything, write down which decision the number settles and which result would change your mind.

## The test set

- Take real inputs, weighted like real use, plus every failure ever reported. Invented examples are easier than reality, above all when the model that is tested also wrote them.
- 20 to 50 cases are enough to start and to find large faults. They are not enough to prove a small gain.
- Include cases where the right answer is "not in the text", "no", or a refusal. Without them, a system that always answers wins.
- Tag cases by kind (language, length, customer type, difficulty) and report per tag. An average hides a group that is broken.
- Split it: one part to work on, one part you look at only for the decision. Once you have tuned on a case it is a regression test, not evidence.
- Have two people label some of the hard ones. If they disagree in one case out of five, a claimed 95 percent on it means little. Fix the definition first.
- Store with each result: set version, model id, prompt version, settings, raw output. Without raw outputs you cannot regrade when the grader turns out to be wrong.

## The grader

Use the first one that can decide the matter:

1. **Code**: the test passes, the number matches, the row exists in the database. Check the end state, not what the text claims. `grep` for a function name proves only that the word occurs.
2. **A model** as judge, for what code cannot see: tone, whether a summary is faithful, whether the question was answered.
3. **A person**, to settle doubtful cases and to calibrate the judge.

For agents grade the outcome, not the route. A required order of tool calls fails valid solutions. Check the route only for what must never happen.

Look at how a case fails. "Grader rejected a right answer" is common, and it is a bug in the eval. Give each failure one label from a fixed list: the agent was wrong, the grader was wrong, the task was unclear, the environment broke, it ran out of steps, it gave up. Add what was expected and what came. One that nobody analysed is listed as such, with the reason.

## A model as judge

- One question per call, with a yes or no answer and a described boundary. "Rate the quality from 1 to 5" gives a row of fours.
- Ask for the evidence first (a quote, a line), then the verdict.
- Give it the reference answer or the source text where one exists. Do not give it the author's reasoning or claims of success: it will believe them.
- For "which is better" show the pair in both orders and count only verdicts that hold. Judges favour a fixed position, longer answers, and text from their own model family.
- Let it answer "cannot tell", and count those apart.
- **Calibrate before trusting it**: 50 or more cases labelled by people, about half of them bad. Report separately how many good ones it accepts and how many bad ones it catches. With 90 percent good cases, a judge that always says yes is "90 percent accurate".
- Plant known faults now and then: a wrong number, a missing requirement, an invented source. A judge that misses them is out, whatever its average.
- Recalibrate after changing the judge model or its prompt. Scores from before and after cannot be compared.

## The number

- Do not merge accuracy, style and cost into one weighted score. With usual weights a completely wrong but well-written answer still comes out as "good". Set a floor for what must hold, and compare the rest separately.
- **Repeat runs.** Models vary, also at temperature 0. One run per case mixes luck with ability.
- Know which rate you quote. "Passes at least once in 3 tries" at 90 percent is only about 54 percent per single try. "Passes 3 times out of 3" from a 90 percent system happens 73 percent of the time. If the user gets one attempt, report the single try. If it runs unattended, report all-of-k.
- **Size of the noise**: 80 percent on 50 cases means roughly 67 to 89. Zero failures in 50 still allows a failure rate of about 6 percent (3 divided by n).
- To compare A and B, run both on the same cases and look only at those where they differ. 9 to 1 is convincing, 8 to 2 could be chance. 3 of 3 against 2 of 3 says nothing.
- Repeated runs of one case are not extra cases. More cases beat more repeats.
- Testing ten variants and reporting the winner's score overstates it. Rerun the winner on the unseen part.
- Report failures next to the rate: timeouts, refusals, unparseable output. Dropping them is the easiest way to look good. Put them in the denominator.

## Choosing a model or tool

- Use your own tasks. Public benchmark tasks may have been in the training data.
- Same prompt for all is not neutral, since it was tuned for one of them. Give each a short, equal amount of tuning.
- Fix the start state per run (commit, database, empty cache) and see that no answer key is within reach: a later commit in the git history, the test file, a results folder.
- Compare cost and time per **solved** task, retries included, and the slowest 5 percent beside the median.
- Read ten transcripts of each before believing the table.
- Look for made-up evidence: a screenshot that does not show what it is said to show, one picture used for two claims, tool output typed by hand. In one published run this caused most of the zero scores, some of them for work that was otherwise nearly perfect.

## Keep it in use

- Small, fast and deterministic checks run on every change. The larger set runs before a release and when the provider changes the model.
- A gate that fails at random is ignored within a week. Run every case the same number of times and set the bar on the rate. Repeating only the failed ones pushes the score up.
- Every production failure becomes a case before it is fixed.
- When everything passes for weeks, the set has stopped measuring. Add harder cases.

## Prove it

- Feed the pipeline a deliberately bad system: an empty answer, a fixed answer, the input copied back. If that scores well, the eval is broken.
- Feed it the reference answers. Anything under 100 percent is a grader fault.
- Run the same system twice as A and B. The difference you see is your noise. Smaller gains are not gains.
- Check that the number of graded cases equals the number of cases sent.
