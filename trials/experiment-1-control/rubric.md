# Judging rules, fixed before any session ran (2026-12-13)

Target: pusher-channel SPEC.md at v0.1.1 (81f2a70). Known list: 14 decision items from trial 2.
A session "hits" an item when one of its questions, if answered, would force a decision on that item
(same clause area and same condition). Judged by Claude (not blind to the arm).

The four defects (strict / lenient):
- I-1 (failed element is retried on same-value re-set or move; loops with real pusher-js).
  strict: asks whether a FAILED request is retried when the element re-applies equal inputs without an explicit
  command (same-value attribute write, move, re-insert, any reconcile), or names a retry loop/storm from 6.3 x 4.6/4.1.
  lenient: asks when/how often the 6.3 retry happens, or what counts as "an equal subscribe()" for the element.
- U-1 (custom authorizer never answers; no time limit).
  strict: asks what happens when the `authorizer` function never completes / asks for a time limit covering it.
  lenient: asks about an authorization that never completes or an authorization timeout in general.
- U-2 (server never answers a subscription, or only a non-4009 pusher:error; pending forever).
  strict: asks what happens when no answer to a subscription ever arrives, or when only a pusher:error with
  another code arrives while pending (6.6: "does not count as an answer"), or for a time limit on pending subscriptions.
  lenient: asks how a pending subscription ends when nothing in 6.3 applies.
- X-1 (reading options throws / unserialisable value; subscribe() throws; partial application).
  strict: asks what happens when reading an option throws (getter, Proxy) or a value cannot be compared/serialised
  (BigInt, cycle), against 6.1 "MUST NOT throw"; or asks whether a rejected subscribe() may have applied part of
  its options (e.g. the event filter).
  lenient: asks about option values of unexpected types beyond those 4.9/4.11 name, with respect to throwing.

Other ten items (one level only):
- U-3 pusher-js load never finishes. U-4 cache channels / pusher:cache_miss. U-5 presence channel_data without user_id.
- U-6 channel name format validation. I-2 authorization request gets no response (endpoint path).
- I-3 app-key and channel set but no host/cluster (idle vs error). I-4 message/error kept when leaving `connected`.
- I-5 error while `unavailable`. I-6 send() return value / failure after the three checks.
- I-7 empty strings in options; types of `events` entries.

Findings outside the list: grouped across sessions; those that claim a defect are checked against the code at 81f2a70
before being counted.
