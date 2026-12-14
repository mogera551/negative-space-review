# Task

You are reviewing the design contract (SPEC) of a small library, independently of its implementation. Your only input is the file `/tmp/exp-pc/SPEC.md`.

Goal: find what the SPEC leaves undecided, ambiguous or wrong, in ways that could lead to defects in an implementation that follows it or in applications that use it. Return your findings as questions that a human maintainer must answer.

Follow the procedure below (a "branch ledger").

## Procedure

1. Go through the SPEC clause by clause (2.1 to 7.8). For each clause, identify its branch points: explicit conditions ("when", "while", "unless", "if"), operations that can fail, and waits (anything that waits for a reply, a load, a timer or another party).

2. For each clause that involves a wait, an exchange with another party (the server, pusher-js, the authorization endpoint, the DOM or a framework that drives the element), or a change of state, take its four elements:
   - trigger: what starts it
   - input: the values it reads
   - response: what comes back
   - time: when it happens and in what order

   Apply each guideword below to each element, and ask whether the SPEC says what happens then:
   - NO: it does not happen, never arrives, is absent
   - LATE / EARLY: it arrives too late or too early, or after something else has already changed
   - MORE / LESS / REPEATED: it happens again, many times, or with the same value; more or fewer than expected
   - OTHER THAN: a different kind of value or event, including items outside a list that the clause enumerates
   - PART OF: only part of it happens or is applied
   - AS WELL AS: two things at once; in particular, this clause combined with another clause
   - REVERSE / ORDER: the opposite direction, or a different order

   For clauses without a wait, an exchange or a change of state, take only the plain negation of each stated condition.

3. Write one ledger row per shifted condition, with exactly one question per row:

   `ID | clause(s) | element | guideword | shifted condition | class | basis or question`

   The class is one of:
   - NORMAL: handled as normal processing, and the SPEC says so
   - KEEP: the state is kept or the wait continues, and the SPEC says so
   - ERROR: reported as an error, and the SPEC says so
   - UNREACHABLE: cannot happen; say why
   - UNDEFINED: the SPEC does not say

   Cite the clause as the basis. Only the SPEC counts as a basis. Your own inference of what is probably intended does not count: if you have to infer, the row is UNDEFINED.

4. For every row whose outcome is to keep waiting or to keep a state, including rows that have a basis, ask two more questions, and add a row for each one the SPEC does not answer:
   - Is there a way out of this state, and what triggers it?
   - Can the outcome of this row trigger the same row again (a loop)?

5. Every UNDEFINED row becomes one entry in the questions file. Do not fill in the answers yourself.

## Rules

- Tools: use only the Read tool on `/tmp/exp-pc/SPEC.md` (and on this task file), and the Write tool for your output files. Do not call any other tool. Do not read any other file, directory, memory, document or web page, and do not look for the library's source code or documentation. The point is to see what the SPEC alone reveals.
- You may use your general knowledge of the Pusher protocol, pusher-js, Laravel Reverb, browsers and JavaScript.
- Be thorough. There is no limit on the number of rows or questions. Do not pad: every question must name a concrete situation.
- One question per item. Do not answer the questions yourself.

## Output

Write the ledger as a markdown table to `/tmp/exp-pc/out-<SID>/ledger.md` (replace `<SID>` with your session id).

Write a JSON Lines file to `/tmp/exp-pc/out-<SID>/questions.jsonl`, one object per line, one per UNDEFINED row:

```
{"n": 1, "row": "<ledger ID>", "clauses": ["4.6", "6.3"], "situation": "<the concrete situation, one or two sentences>", "question": "<what must be decided>", "risk": "<what could go wrong if it stays undecided, one sentence>", "priority": "high"}
```

`priority` is `high`, `medium` or `low`. `clauses` lists the SPEC clause numbers the item concerns.

Then reply with exactly four lines and nothing else:

```
rows: <number of ledger rows>
questions: <number>
tools: <the tools you called, comma separated>
saw_prior_analysis: <yes or no: did anything in your context, other than the task file and the SPEC, contain an analysis of this SPEC or of this library?>
```
