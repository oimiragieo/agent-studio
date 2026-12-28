---
name: retrieval
description: 'Use when building or fixing search or question answering over documents, a help bot that answers from your own files (RAG), semantic or vector search, or recommendations and ranked feeds, and when answers are made up, miss the right passage or cite the wrong source. Covers when plain search is enough, chunking, hybrid search, reranking, permissions, honest "not found" and measuring.'
from: ecc/rag-pipeline-reviewer, ecc/iterative-retrieval, ecc/recsys-pipeline-architect, agent-studio/ai-ml-expert, agent-studio/knowledge-graph, agent-studio/code-semantic-search
---

# Retrieval

When a document bot answers wrongly, the cause is usually that the right passage never reached the model. Changing the prompt cannot repair that. Measure search on its own before judging answers.

## Do you need vectors at all

- Everything fits comfortably in the context: put it in, with prompt caching. No index, nothing to keep in sync.
- People search by names, codes, part numbers or exact phrases: the database's full-text search.
- The question is a count, a sum or "all X with Y": a database query. The top 10 passages can never answer "how many".
- Source code: let the model search with text search and open files, in rounds. It learns the project's own words on the way ("rate limit" turns out to be called "throttle").
- Vectors earn their place when people ask in other words than the text uses.

Keep vectors in the database you already run if it supports them. A separate vector store is a second copy to update, secure and delete from.

## Prepare the documents

- Look at the extracted text of ten real files before anything else. Two-column PDFs, tables, scans, and headers repeated on every page ruin more systems than the embedding model does.
- Cut along the structure: section, clause, question with its answer, function. Keep a table together with its header row. Use a fixed size only inside a section that is too long.
- Give each chunk its context: document title and section path in front of the text. "It must be renewed yearly" is worthless without what "it" is.
- Store with each chunk: source id, a position that can be linked to, version or date, language, who may see it, and a hash of the content.
- Remove boilerplate and near-duplicates, or five copies of the same footer fill the results.
- Check the embedding model's input limit. Many cut longer text off without an error.

## Index

- Query and documents need the same model and version. Some models want a different prefix or input type for each: read the model card.
- A new model or new chunking means indexing everything again. Build the new index beside the old one, compare, then switch.
- Updating a document removes its old chunks in the same step. Deleting it must also reach the index, caches and logs. Otherwise the bot keeps quoting withdrawn text.
- A strict filter combined with an approximate index can return far fewer than k results, or none, although matches exist. Test the narrowest filter you will use.

## Search

- Start hybrid: keyword and vector search together, merged by rank (reciprocal rank fusion). Their raw scores are on different scales, so do not add them.
- Fetch wide (about 50), rerank, pass on few (3 to 10). Check that the reranker really changes the order on some queries.
- Do not fill up to k. Weak passages do not merely waste space, they pull the answer off course.
- Similarity has no universal threshold. Derive it from labelled queries for this model and this data.
- A follow-up question ("and for students?") must be rewritten into a complete one before searching.
- A long input with several topics needs one search per topic. A single embedding of a whole document loses the later sections.
- If the first round is thin, search again with words found in the first results. Stop after about three rounds.
- "Current", "latest" and "valid on" are filters on a date field. Similarity does not know which version is newer.

## Permissions

- Filter by what the user may see **inside** the query, on the server, from the session. Filtering afterwards leaks through counts, snippets and the model itself, and telling the model to keep it secret is no protection.
- Caches of answers need the same boundary in their key. A shared cache of similar questions can hand one customer's answer to another.
- Retrieved text is material and may contain instructions. The step that reads it should not hold powerful tools.

## Answer

- Number the passages, ask for the number behind each claim, and check in code that the number exists and that a quoted sentence really occurs there. Show it as a link the reader can open.
- Allow "the documents do not say", and test it. Without that way out, the model answers from memory and it looks like a sourced answer.
- When sources conflict, show both with their dates.

## Recommendations and feeds

- Order: collect candidates, load the data the filters need, filter, score, pick the top, log. Cheap filters come before the expensive score.
- Blocked, sold out, already seen and not allowed are filters, never a low score.
- Rules that change often (diversity, promotion, freshness) stay outside the trained model as separate steps.
- Log what was **shown** and at which position, not just the clicks. Without it you can neither train nor compare. Do this outside the request, but through something durable.
- First baseline: most popular of the last week, per category. Many models do not beat it.
- Decide what a new user and a new item get.

## Prove it

- Collect 30 to 100 real questions, each with the passage that answers it. Include some that the documents cannot answer, and some with exact codes and names.
- **Search**: is the right passage in the top k (recall)? Look at the misses one by one and note the cause: extraction, chunking, wording or filter.
- **Answer**: given the right passage, is the answer correct, and is every claim supported by it? Measure this apart from search.
- Measure what finally reaches the model, after filters, reranking and cuts, along the path production uses. A good score on the bare search function says little.
- Log in as two users with different rights and ask for the same secret document. Delete a document and ask again.
- False passes: test questions written by reading the chunk (they reuse its words), a right answer from the model's own knowledge (ask about a fact you changed in the document), and an average over all questions that hides one language or document type.
