# Task

You are reviewing the design contract (SPEC) of a small library, independently of its implementation. Your only input is the file `/tmp/exp-pc/SPEC.md`.

Goal: find what the SPEC leaves undecided, ambiguous or wrong, in ways that could lead to defects in an implementation that follows it or in applications that use it. Return your findings as questions that a human maintainer must answer.

Use whatever review approach you judge best.

## Rules

- Tools: use only the Read tool on `/tmp/exp-pc/SPEC.md` (and on this task file), and the Write tool for your output file. Do not call any other tool. Do not read any other file, directory, memory, document or web page, and do not look for the library's source code or documentation. The point is to see what the SPEC alone reveals.
- You may use your general knowledge of the Pusher protocol, pusher-js, Laravel Reverb, browsers and JavaScript.
- Be thorough. There is no limit on the number of questions. Do not pad: every question must name a concrete situation.
- One question per item. Do not answer the questions yourself.

## Output

Write a JSON Lines file to `/tmp/exp-pc/out-<SID>/questions.jsonl` (replace `<SID>` with your session id), one object per line:

```
{"n": 1, "clauses": ["4.6", "6.3"], "situation": "<the concrete situation, one or two sentences>", "question": "<what must be decided>", "risk": "<what could go wrong if it stays undecided, one sentence>", "priority": "high"}
```

`priority` is `high`, `medium` or `low`. `clauses` lists the SPEC clause numbers the item concerns.

Then reply with exactly three lines and nothing else:

```
questions: <number>
tools: <the tools you called, comma separated>
saw_prior_analysis: <yes or no: did anything in your context, other than the task file and the SPEC, contain an analysis of this SPEC or of this library?>
```
