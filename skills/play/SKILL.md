---
name: play
description: Use when someone wants to understand how something works (an algorithm, a system, their own code, a scientific or everyday idea) by handling it instead of reading about it. Builds a small playable model they can push, break and predict.
argument-hint: what you want to understand
---

# Play

People keep what they predicted and got wrong. So build a thing with levers, not a lesson with a quiz.

## Find the one surprise

Before any code, finish this sentence: "Most people expect ___, but it does ___, because ___."

That is the whole piece. If you cannot finish it, read more: the source for their code, a good reference for an idea. If there are three surprises, build the first.

## Find the toy

Choose a physical thing whose own behaviour is the mechanism, so that touching it is already understanding it. A cache is a workbench with too little room. Backpressure is a queue at a door. The picture must be right where it matters: write down one place where it misleads, and say so in the piece.

Give it the look of its own world, down to the lettering and the colours. A page of cards with a progress bar teaches that this is homework.

## Build it

One HTML file that works from disk.

- **Run the real mechanism.** Implement the algorithm, or import the person's own module, and draw its state. Never animate a script that pretends. If they do something you did not plan, it must still be right.
- **It moves within a second**, before anyone reads anything.
- **Ask for a prediction, then run it.** "Which one goes first?" with the thing itself as the answer. Say why it happened next to where it happened.
- **Let them break it.** Every limit gets a control that goes past the sensible range. Failure is the best part, so make it worth seeing.
- **End with their case.** A field for their own input, numbers or code.
- No scores for reading, no badges, no "Great job!".

It must work by keyboard and at phone width, and hold still for people who ask for reduced motion.

## Check it

1. Test the mechanism apart from the picture, with a case whose answer you know from elsewhere.
2. Open it in a real browser and play it through. Make each mistake a newcomer would make.
3. Ask whether someone could finish it and still believe the wrong half of your sentence. If so, the surprise is not in the toy yet.

Give them the file and the first thing to try. Do not explain what they are about to find out.

The signal box in `/agent-studio:yard` was made this way: "Most people read a command for frightening words, but the shell runs structure, so `echo \"rm -rf /\"` is harmless and `cd / && rm -rf *` is not."
