---
name: learning-experience
description: Use when teaching children or adults something, or making a course, tutorial, lesson, workshop, interactive explainer, training, onboarding or educational game, or when learners finish but cannot do the thing. Covers starting from what they must be able to do, prediction before explanation, worked examples that fade out, retrieval and spacing, good questions and feedback, and checking that people learned.
from: ecc/code-tour, ecc/product-lens, ecc/manim-video, agent-studio/user-research
---

# Learning experience

The default result is cards of text, a progress bar and a quiz that asks for a word from the last paragraph. It feels clear and teaches little. People learn by trying, being wrong, finding out why, and trying again later.

## Ask first

- What will they do afterwards, in what situation, with what at hand? "Understand X" is not usable. "Spot a phishing mail in a full inbox" is.
- What can they do now, and what do they wrongly believe? Ask someone who teaches it or answers support. Wrong beliefs are the best raw material you can get.
- When will they need it: today, or in three months? Only the second needs spacing.
- How long, on what device, alone or in a group, by choice or by order?

If they need it once and can look it up, make a checklist or fix the product, not a course.

## Design backwards

1. Write the final task: a realistic, whole problem on material they have not seen.
2. Do it yourself and list each decision you make. The decisions are the content. The rest is reference.
3. Put them in order so that every lesson ends with something that works, however small. The first success comes within minutes.
4. Only then write explanations, each at the moment it is needed.

Keep one problem running through the course. Every new toy example makes the learner read a new setting before the idea.

## The core loop

For each idea, in this order:

1. **Situation.** A concrete case with a question that matters in it.
2. **Prediction.** The learner commits: moves a slider, draws the line, picks, types a number. No explanation yet. A wrong guess prepares them for the answer, provided that the answer follows.
3. **Reveal.** Show what really happens, next to their guess. Let them see the gap.
4. **Explanation.** Short, about that gap.
5. **Use.** The same idea in a case that looks different.

A "continue" button is not a commitment. If the learner can get through without deciding anything, it is a slideshow.

## From example to independence

- Beginners learn more from studying a worked solution than from being thrown at a problem. Show the reasoning at each step, not only the step.
- Then fade. Next example: the last step is missing. Then the last two. Then only the problem.
- Ask "why this step?" at one or two places in each worked example.
- For people who already know the basics this turns round: full examples slow them down. Open with a problem and let them skip what they solve.
- Once two methods are known, mix their exercises. Blocks of the same type train the hand, not the choice of method. Mixing feels worse and works better. Tell them so.

## Remembering

- Recall beats rereading. Start a lesson with two or three questions from earlier ones, without notes.
- Bring things back after a gap. To remember for a week, repeat after about a day. To remember for many months, after about three weeks. A quiz right after the text measures short-term memory.
- Someone must cause the return visit: a mail, a calendar entry, the next lesson. A review page that nobody is sent to does nothing.

## Questions and feedback

- Ask for a decision in a situation, not a definition.
- Each wrong option is a mistake that real people make. If you cannot say who would choose it, delete it. Two good ones beat three with a joke.
- Watch your own habit: generated questions tend to have the correct answer longest, most precise and in the second or third place. Make lengths equal and shuffle.
- Feedback says why the chosen answer looks right and where it breaks. "Not quite, try again" teaches guessing.
- Give a hint first, then a stronger one, then the solution. Never lock someone out of the next part.
- Prefer producing (write, build, sort, draw, fix) to choosing. Check free answers by result, such as running the code or comparing a value. If a model grades, show the criteria and allow an appeal.

## Form

- Build the thing itself as the lesson: a circuit to wire, a budget to break, a map to misread, a log to search. Let the state change visibly when they act. Text supports it.
- Put words on the picture where they belong, not in a legend. Do not show paragraphs while a voice reads them out.
- Cut the funny facts and decorative pictures. They are what people remember in place of the point.
- Points, streaks and badges reward visits. If you use them, reward the final task. A game teaches when winning requires the skill itself, not when questions interrupt the play.
- Do not sort people by "learning style". Matching lessons to styles does not improve learning. Choose the form by the content.
- Dragging, hover and colour need a keyboard, touch and non-colour alternative. Captions and transcript for sound.
- Save progress. Browser storage stays on one device and can be cleared, so say so or use an account. Collect no data about children without checking the law.

## Technical tutorials

- State the starting point: versions, accounts, cost, time.
- After every step show what they should now see, and the most likely error with its fix.
- Do not make them paste 60 lines. Have them type or change the few that carry the idea, and predict the output first.
- For a tour of existing code, follow one real request from entry to end. Check that every file and line exists. A list of folders is not a tour.
- Include one planned failure to diagnose. That is the skill they will need.

## Prove it

- Watch three people from the real audience do it in silence. Note where they stop, skip or guess. See the `user-research` playbook.
- Give a problem of the final kind before and after, on new material. The difference is the result.
- Give another one a week or more later. That number counts.
- Run every command and every code sample on a clean machine in the order given.
- Click through as fast as you can without reading. If you pass, the questions carry no information.

False pass: high completion, good ratings, a perfect quiz straight after the text. Smooth lessons feel better and are often remembered worse. Only the later, unfamiliar task tells you.
