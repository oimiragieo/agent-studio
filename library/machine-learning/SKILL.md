---
name: machine-learning
description: Use when predicting, classifying, forecasting, scoring or detecting something from data, training or fine-tuning a model (scikit-learn, PyTorch, Hugging Face, LoRA), putting a model into an app, or when a model looks great in the notebook and fails in real use. Covers whether to use ML at all, leakage, splits, baselines, training bugs, fine-tuning, serving and drift.
from: ecc/mle-workflow, ecc/pytorch-patterns, ecc/ml-adoption-playbook, ecc/mle-reviewer, agent-studio/ai-ml-expert, agent-studio/ml-experiment-loop, agent-studio/huggingface, agent-studio/large-data-with-dask, agent-studio/mlops-engineer
---

# Machine learning

A result that is surprisingly good is a leak until proven otherwise. Most effort belongs in the split, the labels and the baseline, not in the model.

## Before any model

Ask the person:

- Which action changes because of the prediction, and who takes it?
- What does a false alarm cost, and what does a miss cost? That sets the metric and the threshold.
- What is known **at the moment of prediction**, and when does the true answer arrive?
- What happens when the model is down or unsure?

Then build the cheap version: a rule, last week's value, the most common class. For text and images with little data, try an existing model or an LLM before training. If the gain over the rule would not change the decision, stop there.

## Data and split

- Write down what one row is, how the label comes about, and the time of each feature.
- **Split the way it will be used.** Future predictions: train on the past, test on later data. Several rows per customer, patient or device: keep each one entirely on one side. A random split in these cases measures memory.
- Remove duplicates and near-duplicates before splitting, not after.
- Join features as they were at prediction time. Today's customer table already knows who cancelled. Suspects: "last updated", totals, status fields, anything filled in after the event.
- Everything that learns from data goes inside a pipeline that is fitted on the training part only: scaling, imputing, encoding, feature selection, target encoding. Oversampling before the split puts copies of a test row in training.
- Augment the training part only.
- Check how labels were made. If only flagged cases were ever examined, the rest is unlabelled, not negative.
- Set the test part aside and use it once, at the end.

## Baseline and metric

- Table data: gradient boosting is the bar, and it often stays the winner. Start with logistic regression to see whether there is signal.
- Rare events: accuracy says nothing, and ROC AUC looks flattering. Use precision and recall at the number of cases people can really handle, or the precision-recall curve.
- Imbalance: move the threshold first. Class weights and resampling distort the probabilities, so recalibrate if anyone uses them as probabilities.
- Report with an interval and per group (region, device, language, new or known customer).
- Read 50 mistakes before changing the model. Usually they show wrong labels or a missing feature.

## Training a network

Do this in order before a long run:

1. Decode and look at one batch exactly as the model gets it, labels included.
2. Loss at the start should be about `ln(number of classes)` for balanced classification.
3. Overfit one small batch to nearly zero loss. If that fails, there is a bug, and no setting will repair it.
4. Only then use the full data, and tune the learning rate before anything else.

Silent bugs, all without an error message:

- `model.eval()` turns off dropout and fixes batch norm. `torch.no_grad()` only stops gradients. Evaluation needs both, and then `model.train()` again.
- `CrossEntropyLoss` wants raw logits. A softmax in front still trains, only worse.
- Predictions of shape `(N, 1)` against targets of `(N,)` broadcast to `(N, N)` in a regression loss.
- Padding must be masked in the attention, in the loss and in any average.
- Gradient accumulation: divide the loss by the number of steps. With a gradient scaler, unscale before clipping.
- A scaler belongs to `float16`. With `bfloat16` you do not need one.
- Averaging batch averages gives a small last batch too much weight. Sum, then divide by the number of samples.

Out of memory, in this order: smaller batch with accumulation, mixed precision, gradient checkpointing, smaller model. Memory that grows every step means you keep tensors with their graph: collect `loss.detach()`. An idle GPU usually waits for the data loader.

A checkpoint you can resume from holds model, optimiser, scheduler, scaler, step and random state. Test the resume once.

## Fine-tuning a language model

- First try a better prompt, examples and retrieval. Fine-tuning teaches form and behaviour well, and new facts poorly.
- Use the model's own chat template, and print one tokenised example decoded again. Look for a doubled start token and for a missing end token. If the padding token equals the end token, the end may be masked out of the loss, and the model never learns to stop.
- Compute the loss on the answers only, unless you want it to learn to write questions.
- LoRA first. Layer names differ per model, so check that the layers you meant are the ones being trained. Merge the adapter into the full-precision weights, not the 4-bit ones, and evaluate again after merging or quantising.
- Compare with the untuned model using the same good prompt, and also on tasks it could do before.
- Check the licence of the base model and of the data.

## Many experiments

- One change per run. Record commit, data version, settings, seed and result, failed runs included.
- Run the baseline with three to five seeds first. That spread is the smallest gain worth believing. A loop that keeps every tiny improvement on one validation set collects luck.
- Fix the number of runs or the budget beforehand. Confirm the winner with fresh seeds, then once on the test part.

## Data larger than memory

Read only the needed columns, use Parquet and smaller types, and try DuckDB or Polars on one machine before a cluster. With Dask, compute several results in one `dask.compute(a, b)` call, and remember that `len(df)` runs the computation.

## Into production

- Ship the preprocessing together with the model, as one artifact. Two implementations of the same feature drift apart.
- Pickle and joblib files run code when loaded. Load only your own, or use `safetensors` for weights. Pickled scikit-learn models also need the same library version.
- Validate inputs: missing field, unknown category, wrong unit. Return the model version with each prediction.
- Set a timeout and a fallback rule. Put it behind a switch that goes back without a deployment.
- Run in shadow first, then for a small share of users.
- Log inputs, score, version and an id that can be joined to the outcome later. Personal data falls under the usual rules.
- Watch the inputs and the score distribution now, and the quality when labels arrive. Drift is a reason to look, not to retrain automatically: often a source has changed its format.
- If the model decides who gets treated, its own choices colour the next training data. Leave a small random share outside it, where that is safe and fair.

## Prove it

- Shuffle the training labels and train again. The score must fall to chance. If not, information is leaking into the evaluation.
- Look at the strongest feature. If it seems too good, ask when that value is written. Remove it and compare.
- Send the same 100 rows through the training code and the live service. The scores must match within rounding.
- Compare with the baseline and the current model on the same unseen, later data.
- Rebuild the model from a clean checkout with one command.
- False passes: a high score from a random split on time-based data, a test part that was looked at twenty times, and a good average that hides a bad group.
