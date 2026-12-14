# Branch ledger for pusher-channel SPEC (session B1)

Only the SPEC counts as a basis. IDs have gaps where a candidate row was merged or dropped.

| ID | clause(s) | element | guideword | shifted condition | class | basis or question |
|---|---|---|---|---|---|---|
| R01 | 2.3 | input | NO | The Core is constructed without an injected target | UNDEFINED | On which object does the Core dispatch when no target is injected? |
| R02 | 2.2, 4.8 | input | AS WELL AS | The element may hold no subscription state, yet must remember an explicit command override and a command given while out of the document | UNDEFINED | Where is the override / deferred command kept, and does it count as "subscription state of its own"? |
| R03 | 2.4, 5.2 | input | AS WELL AS | Two elements hold the same channel on the same identity with different event filters | UNDEFINED | Is the event filter and the `message` output per holder or per shared subscription? |
| R04 | 2.5 | trigger | REPEATED | `bootstrapPusherChannel` is called again with the same tag but other configuration values | UNDEFINED | Does a second non-throwing call replace, merge or ignore the configuration? |
| R05 | 2.5 | trigger | NO | The Core or element class is used and `bootstrapPusherChannel` is never called | UNDEFINED | What configuration applies when bootstrap never ran? |
| R06 | 2.5 | response | OTHER THAN | The call names a second tag or a tag held by another constructor | ERROR | 2.5: MUST throw, configuration unchanged |
| R07 | 2.5 | time | LATE | Bootstrap runs after elements of that tag, with attributes, are already in the document (upgrade) | UNDEFINED | Does an upgraded element start its subscription from the attributes present at upgrade, and in which microtask? |
| R08 | 2.5, 5.2 | trigger | MORE | Two copies of the library are loaded on one page | UNDEFINED | Must sockets be shared across copies of the library, and what must the second copy's bootstrap do? |
| R09 | 3.1 | input | OTHER THAN | The list of outputs, inputs and commands exists only in a source file, not in the SPEC | UNDEFINED | What is the normative list of outputs, inputs and commands? |
| R10 | 3.2 | time | EARLY | `authHeaders` or `authorizer` is set as a property before the element is upgraded | UNDEFINED | Must a property set before upgrade be picked up at upgrade? |
| R11 | 3.3, 7.4 | response | OTHER THAN | The authorization endpoint carries a secret in its query string and the request fails | UNDEFINED | May the endpoint URL, including its query string, appear in `error`? |
| R12 | 3.3, 6.1 | response | OTHER THAN | A custom `authorizer` fails with an error whose message contains a token or signature | UNDEFINED | Is the message of an authorizer failure copied into `error`? |
| R13 | 3.4 | response | REPEATED | The same failure occurs twice and produces an equal but new `error` object | UNDEFINED | Is "unchanged" decided by identity or by value for object-valued outputs (`error`, `members`, `me`)? |
| R14 | 3.4, 4.3 | response | REVERSE | A drop resets `message` | UNDEFINED | Does the reset of `message` dispatch a `message` event although no event was delivered? |
| R15 | 3.5 | input | OTHER THAN | An event named `pusher:*` or `pusher_internal:*` arrives | NORMAL | 3.5: not delivered as `message` |
| R16 | 3.5, 4.9 | input | AS WELL AS | The `events` filter names an event that starts with `pusher:` | UNDEFINED | Is a filter entry that can never be delivered an error or silently inert? |
| R17 | 3.5, 3.4 | input | OTHER THAN | A `client-` event of another client arrives, with a `user_id` on a presence channel | UNDEFINED | What is the shape of `message` (name, data, sender) and is a peer's client event delivered through it? |
| R18 | 3.6, 6.5 | input | OTHER THAN | `channel_data` is a JSON object whose `user_id` is missing, `null`, empty, a boolean or an object | UNDEFINED | Which `user_id` values are converted to a string and which are an authorization failure? |
| R19 | 3.6 | input | REPEATED | `member_added` arrives for an id already in `members`, or `member_removed` for an unknown id | UNDEFINED | How are a duplicate join and an unknown leave applied to `members`? |
| R20 | 3.6, 4.3, 4.4 | response | OTHER THAN | Outputs are "reset" or "cleared", or the channel is not a presence channel | UNDEFINED | What exactly are the reset values of `message`, `members`, `me` and `socketId` (null, empty array, undefined)? |
| R21 | 4.1, 5.1 | input | OTHER THAN | `authHeaders` is a new object with equal content, or `authorizer` a new function, on each call | UNDEFINED | Are `authHeaders` and `authorizer` compared by reference or by value for connection identity? |
| R22 | 4.1 | trigger | REPEATED | An equal `subscribe()` arrives while the request is pending and not failed | NORMAL | 4.1: only the event filter is updated |
| R23 | 4.1, 4.9 | input | LESS | `events` is omitted, or is an empty array | UNDEFINED | Does an omitted filter mean all events, and does an empty array mean none or all? |
| R24 | 4.1, 4.6, 6.3 | trigger | REPEATED | After a failure, an input is written again with the same value, possibly by a binding that reacts to `error` | UNDEFINED | Does an input write that changes nothing count as an equal `subscribe()` that retries, and is anything bounding the retry rate? |
| R25 | 4.2, 4.3 | input | OTHER THAN | The new `subscribe()` has invalid options | ERROR | 4.3: previous subscription dropped, `error` set to the causing error |
| R26 | 4.2, 5.4 | time | AS WELL AS | Dropping the previous subscription leaves the socket momentarily without subscriptions | KEEP | 5.4: the socket stays open when a subscription is requested within the linger |
| R27 | 4.3, 5.6 | response | PART OF | `connectionState` is not among the outputs reset by a drop | UNDEFINED | What value does `connectionState` have while idle, after a drop, while the client loads and after a load failure? |
| R28 | 4.3, 6.3 | response | PART OF | A request fails by rejection while the socket stays connected | UNDEFINED | Is a failed request a drop in the sense of 4.3 (outputs reset), and does the holder still hold the channel and the socket? |
| R29 | 4.4, 5.6 | time | ORDER | The connection leaves `connected`; several outputs change | UNDEFINED | In what order are `connectionState`, `subscribed`, `members`, `me` and `socketId` updated and dispatched when the connection leaves `connected`? |
| R31 | 4.4, 6.3 | time | LATE | The connection is `connecting` or `unavailable` for a long time | KEEP | 4.4 clears the outputs; 6.3 names only `disconnected` and `failed` as failure, so the request keeps waiting |
| R32 | 4.4, 6.3 | time | NO | (step 4 for R31) The connection stays `unavailable` indefinitely | UNDEFINED | Is a prolonged `unavailable` ever reported through `error`, and what ends the wait? |
| R33 | 6.3, 5.2 | trigger | NO | The shared connection reached `disconnected` or `failed`; no holder calls `subscribe()` again | UNDEFINED | What is the way out of a `disconnected` / `failed` connection: who reconnects, and does it need a new socket? |
| R34 | 4.5 | response | LATE | A client load or authorization completes after its request was superseded | NORMAL | 4.5: ignored |
| R35 | 4.5 | response | PART OF | An authorization fetch of a superseded request is still in flight | UNDEFINED | Must the in-flight authorization request be aborted, or only its result ignored? |
| R36 | 4.6 | time | ORDER | In one task, `unsubscribe()` is called and an input is changed (in either order) | UNDEFINED | How do an explicit command and an input change in the same microtask combine? |
| R37 | 4.6 | trigger | REPEATED | A listener of an event dispatched while the microtask applies changes an input | UNDEFINED | Is a change made during the apply step applied in the same pass or in a new microtask, and can this loop? |
| R38 | 4.6, 4.8 | trigger | OTHER THAN | The element is removed and not reinserted in the same task | UNDEFINED | Does removal drop the subscription, and when (same microtask, later)? |
| R40 | 4.6, 4.8 | input | OTHER THAN | The element's `subscribe()` command is called with or without arguments; the caller awaits a result | UNDEFINED | Does the element's `subscribe()` take options, and what do the commands return? |
| R41 | 4.6 | time | LATE | A framework sets inputs over several microtasks or tasks (attributes first, `authHeaders` later) | UNDEFINED | What must happen when related inputs arrive in different microtasks: is a request with partial inputs sent? |
| R42 | 4.7 | input | NO | `app-key` or `channel` is empty | KEEP | 4.7: idle, no error |
| R43 | 4.7, 4.8 | trigger | NO | (step 4 for R42) Both inputs become non-empty | UNDEFINED | What triggers leaving idle: does the element subscribe by itself when inputs are complete and `manual` is absent? |
| R44 | 4.7, 4.3 | input | LATE | `channel` becomes empty while subscribed, or while an `error` is shown | UNDEFINED | Does becoming empty drop the subscription and clear an existing `error`? |
| R45 | 4.7, 4.8 | trigger | AS WELL AS | An explicit `subscribe()` is given while `app-key` or `channel` is empty | UNDEFINED | Is the command remembered until the inputs are filled, ignored, or reported as an error? |
| R46 | 4.7, 6.3 | input | NO | The channel is private or presence and neither `authEndpoint` nor `authorizer` is given; or neither `host` nor `cluster` is given | UNDEFINED | Is a missing authorization source or server address an error, or is there a default? |
| R47 | 4.8 | time | LATE | A command is given while the element is out of the document | KEEP | 4.8: takes effect on insertion; way out is insertion; no loop |
| R48 | 4.8, 4.6 | time | ORDER | A command is given, the element is removed, and reinserted later; or is moved within one task | UNDEFINED | Is a move within one task a "removal" that ends the override, and what applies after a later reinsertion? |
| R49 | 4.8 | trigger | AS WELL AS | After an explicit `unsubscribe()` (or `subscribe()` under `manual`), `channel` changes | UNDEFINED | Does the override persist across input changes, and does the element follow the new inputs? |
| R50 | 4.8 | input | OTHER THAN | `manual` is added while subscribed, or removed while idle | UNDEFINED | What does toggling `manual` do to an existing subscription or to an idle element? |
| R51 | 4.9, 4.7 | input | OTHER THAN | The Core's `subscribe()` receives an empty or `undefined` application key or channel | UNDEFINED | For the Core, is an empty key or channel idle (as 4.7 for the element) or `PUSHER_CHANNEL_INVALID_OPTIONS`? |
| R52 | 4.9 | input | OTHER THAN | `events` is an array that holds non-strings or empty strings | UNDEFINED | Are the entries of `events` validated, and how? |
| R53 | 4.9 | input | OTHER THAN | Another option has the wrong type (`port` not numeric, `authHeaders` not a plain object of strings, `authorizer` not a function) | UNDEFINED | Which option type errors are `PUSHER_CHANNEL_INVALID_OPTIONS`? |
| R54 | 4.9, 5.5, 6.1 | input | NO | `options` is `null`, not an object, or has a getter that throws | UNDEFINED | What is reported when the options object itself is absent or reading it throws? |
| R55 | 4.1, 4.3, 4.9 | input | AS WELL AS | While subscribed, `subscribe()` arrives with the same identity and channel but an invalid `events` | UNDEFINED | Is the held subscription kept (4.1) or dropped (4.2, 4.3) when only the filter is invalid? |
| R56 | 4.10, 6.1 | trigger | REPEATED | An `error` listener calls the Core's `subscribe()` with options that fail synchronously again | UNDEFINED | Is synchronous re-entry from an `error` listener bounded, or may it recurse without limit? |
| R57 | 4.10, 4.1 | time | AS WELL AS | A listener calls an equal `subscribe()` (filter update) while the outputs of a success are still being applied | UNDEFINED | Does a filter-only call "supersede" the request, so that its remaining updates (`members`, `me`) are not applied? |
| R58 | 4.11 | input | OTHER THAN | `channel` is not a string or names an encrypted channel | ERROR | 4.11: `PUSHER_CHANNEL_INVALID_OPTIONS`, does not reach pusher-js |
| R59 | 4.11 | input | OTHER THAN | `channel` is a string with characters or a length the protocol does not allow | UNDEFINED | Is the channel name validated beyond type and the encrypted prefix? |
| R61 | 5.1 | input | OTHER THAN | Two requests differ only in defaults or spelling (omitted port vs the default port, host case, omitted vs empty `identity`) | UNDEFINED | Is the connection identity compared after normalisation and defaulting, or on the raw values? |
| R62 | 5.1 | input | MORE | A configuration value outside the listed identity (transport, timeouts) differs between requests | UNDEFINED | Which other settings can differ between requests, and whose value does a shared socket use? |
| R63 | 5.2, 5.6 | time | LATE | A second holder joins a channel that is already subscribed | UNDEFINED | What does a late joiner see (`subscribed`, `members`, `me`, `socketId`, last `message`) and when? |
| R64 | 5.2, 6.3 | trigger | AS WELL AS | A new holder joins a channel whose shared subscription has failed | UNDEFINED | Does joining a failed subscription retry it, or does the joiner receive the existing failure? |
| R65 | 5.3, 6.6 | time | LATE | The last holder leaves while the subscription is pending | NORMAL | 5.3 and 6.6 (third item): unsubscribed, late authorization discarded |
| R66 | 5.3, 5.2 | time | ORDER | The last holder leaves and a new holder of the same channel arrives in the same task | UNDEFINED | Is the unsubscribe sent at once, so that a presence channel shows a leave and a join to others? |
| R67 | 5.4, 6.3 | input | OTHER THAN | The socket is not `connected`, or all its requests have failed | UNDEFINED | Do failed or pending requests count as "subscriptions" that keep the socket open? |
| R68 | 5.4 | time | LATE | A socket has no subscriptions | KEEP | 5.4: closes after 1000 ms unless a subscription is requested; way out is the timer or a request; no loop |
| R70 | 5.5 | input | LATE | The `authHeaders` object is mutated after `subscribe()` | UNDEFINED | Is `authHeaders` copied at the call, or does a later mutation reach later authorization requests? |
| R71 | 5.5, 7.6 | input | LATE | A token in `authHeaders` has expired when a new socket must authorize again | UNDEFINED | How can a renewed token be supplied without changing the connection identity? |
| R72 | 5.6, 6.3 | response | OTHER THAN | The request is pending or failed while the socket is `connected` | UNDEFINED | Is `socketId` set for a holder whose subscription is pending or failed on a connected socket? |
| R73 | 5.6 | response | REPEATED | pusher-js reconnects with a new socket id | NORMAL | 5.6, 4.4: `null` on leaving `connected`, new id by the time `connected` is reported |
| R74 | 6.1 | response | OTHER THAN | A failure other than invalid options or authorization occurs (load, server rejection, connection) | UNDEFINED | What are the fields of `error` and the complete list of error codes? |
| R75 | 6.1 | trigger | REPEATED | `unsubscribe()` is called while idle or twice | NORMAL | 6.1: MUST NOT throw |
| R76 | 2.3, 6.1 | response | OTHER THAN | A listener throws during dispatch | UNREACHABLE | `EventTarget.dispatchEvent` does not propagate listener exceptions to the caller |
| R77 | 6.2, 4.4 | time | LATE | `send()` is called after the connection left `connected` | ERROR | 4.4 sets `subscribed` false; 6.2: throws when not subscribed |
| R78 | 6.2, 6.6 | response | OTHER THAN | The server rejects a client event with `pusher:error` 4301 or 4200 | UNDEFINED | Which holders see the error of a rejected client event, and how? |
| R79 | 6.2, 4.10 | time | EARLY | `send()` is called from inside the listener that reports `subscribed` | UNDEFINED | Is `send()` guaranteed to work from the first `subscribed` notification? |
| R80 | 6.2, 5.2 | response | LESS | One holder sends a client event; other holders share its socket and channel | UNDEFINED | Must other holders on the same socket receive a client event sent by one of them? |
| R82 | 6.3 | response | NO | The load of the client never settles | UNDEFINED | How is the client loaded, and is there a timeout? |
| R83 | 6.3 | trigger | REPEATED | The client load failed and an equal `subscribe()` retries | UNDEFINED | Must a retry start a fresh load, given that a failed dynamic import may be cached? |
| R84 | 6.3, 6.6 | response | NO | The subscribe frame was sent and the server never answers | UNDEFINED | Is there a timeout for a subscription without an answer, and what is reported? |
| R85 | 6.3, 7.3 | response | NO | The authorization endpoint never responds | UNDEFINED | Is there a timeout for the authorization request? |
| R86 | 6.3, 7.6 | trigger | AS WELL AS | A subscription failed by rejection; later pusher-js reconnects | UNDEFINED | Is a failed subscription that still has holders authorized and subscribed again on a reconnect? |
| R87 | 6.4, 6.6 | time | NO | A connection error is reported while the subscription is already held | UNDEFINED | When is an `error` cleared that was set while subscribed, since no new success follows? |
| R88 | 6.6, 6.3 | response | MORE | A `pusher:error` taken as a connection error arrives on a socket with several holders | UNDEFINED | Which holders receive a connection error, and does it make their requests failed? |
| R89 | 6.5 | input | OTHER THAN | Presence `channel_data` is missing, `null` or not a JSON object string | ERROR | 6.5: `PUSHER_CHANNEL_AUTH_FAILED` |
| R90 | 6.5, 6.3 | response | OTHER THAN | The endpoint answers 2xx without an `auth` string, with non-JSON, or with an HTML page | UNDEFINED | Which responses of the authorization endpoint count as a rejection? |
| R91 | 6.5, 7.2 | input | OTHER THAN | A custom `authorizer` is used | UNDEFINED | What is the contract of `authorizer` (arguments, result, sync or async), and do 6.5 and 3.6 apply to its result? |
| R92 | 6.5, 4.5 | response | REPEATED | The `authorizer` reports twice, or never | UNDEFINED | How are a second result and a missing result of the `authorizer` handled? |
| R94 | 6.6 | input | NO | A 4009 `pusher:error` arrives with no signed subscription waiting | ERROR | 6.6 (first item): connection error |
| R95 | 6.6, 5.3, 6.4 | time | LATE | A 4009 was taken as the rejection of channel A; A's success then arrives and the rejection passes to another | UNDEFINED | What becomes of A's holder: subscribed with `error` cleared, or left failed and unsubscribed per 5.3? |
| R96 | 6.6, 5.3 | time | AS WELL AS | A's late success arrives while a retry of A is authorizing | UNDEFINED | Does the late success subscribe the channel, or is it unsubscribed (5.3) while the retry's authorization is discarded (6.6)? |
| R97 | 6.6, 5.3 | input | AS WELL AS | The oldest signed subscription without an answer has no holders any more (cancelled after it was sent) | UNDEFINED | Does a cancelled but sent subscription still take the 4009 that answers it? |
| R98 | 6.6 | response | OTHER THAN | Reverb rejects a subscription with 4200 or 4301, which "does not count as an answer" | UNDEFINED | How does a subscription rejected with 4200 or 4301 leave the list of subscriptions without an answer? |
| R99 | 6.6, 1 | input | OTHER THAN | The server is not Reverb and uses 4009 with another meaning | UNDEFINED | Does the 4009 rule apply to every server, or only when the server is known to be Reverb? |
| R100 | 6.6, 6.3 | response | AS WELL AS | The socket closes with code 4009; the SPEC says it MAY be taken as a rejection | UNDEFINED | On a 4009 close, what do the rejected holder and the other holders of the socket report? |
| R101 | 6.6 | time | LATE | A rejection was "taken" for a channel; later the socket reconnects or the channel is retried | UNDEFINED | How long is a taken rejection remembered, and what clears the record? |
| R102 | 6.6, 5.3 | input | OTHER THAN | An answer names a channel that has no waiting subscription and no taken rejection | UNDEFINED | What is done with a success or error for a channel that is not waiting and had no rejection taken? |
| R104 | 7.2, 2.1, 7.6 | input | AS WELL AS | The Core is used without the element, or authorizes again after a reconnect | UNDEFINED | Which part reads the CSRF token for each request, given that the Core must not depend on the DOM? |
| R105 | 7.2, 6.1 | input | OTHER THAN | The `XSRF-TOKEN` cookie is empty, appears twice, or has invalid percent-encoding | UNDEFINED | What is sent when the cookie is present but unusable? |
| R107 | 7.2 | input | OTHER THAN | `authHeaders` contains `x-xsrf-token` or `x-csrf-token` in another letter case | UNDEFINED | Is "contains either" decided without regard to case? |
| R108 | 7.2, 5.1 | input | AS WELL AS | Both `authorizer` and `authEndpoint` are given | UNDEFINED | Which one authorizes when both are given? |
| R109 | 7.2 | input | OTHER THAN | The endpoint is on another origin | NORMAL | 7.2: no CSRF token is sent |
| R110 | 7.3, 6.3 | response | OTHER THAN | The endpoint answers with a redirect (for example to a login page) | UNDEFINED | How is a refused redirect reported? |
| R111 | 7.3 | input | OTHER THAN | The server expects a particular method, body encoding and `Accept` header | UNDEFINED | What are the method, body format and default headers of the authorization request? |
| R112 | 7.4 | response | PART OF | The endpoint answers 403, 419 or 500 | UNDEFINED | May the HTTP status appear in `error`? |
| R113 | 7.5, 7.6 | response | LATE | A signature arrives after the socket id changed | NORMAL | 7.5: discarded; 7.6: authorized again on the new socket |
| R114 | 7.5, 7.6 | trigger | REPEATED | The connection flaps; every new socket starts another authorization | UNDEFINED | Is the number of concurrent or repeated authorization requests bounded during repeated reconnects? |
| R115 | 7.6 | time | LATE | A permission is withdrawn on the server | KEEP | 7.6: no effect until a new socket; way out is a new socket; no loop |
| R117 | 7.7 | trigger | OTHER THAN | The user signs out without a page load; no new session follows | UNDEFINED | What must happen to held subscriptions on sign-out? |
| R118 | 7.7, 5.2 | input | PART OF | The application changes `identity` on some elements and not on others | UNDEFINED | Is there a way to change the identity of all subscriptions at once? |
| R120 | 7.8 | input | OTHER THAN | The endpoint is a valid URL of another scheme (`javascript:`, `data:`, `file:`) or an `http:` URL on an `https:` page | UNDEFINED | Which URL schemes of the endpoint are accepted? |
| R121 | 7.8, 4.9 | time | EARLY | An invalid `authEndpoint` is given with a public channel | UNDEFINED | Is the endpoint checked at `subscribe()` for every channel, or only when an authorization is needed? |
| R122 | 7.8 | input | OTHER THAN | The endpoint is invalid or holds credentials against an `http:` or `https:` page | ERROR | 7.8: `PUSHER_CHANNEL_AUTH_FAILED` before any request, not quoted |
| R124 | 7.8, 3.3 | input | OTHER THAN | `host` or `path` of the socket holds a user name, password or token | UNDEFINED | Are credentials in the socket address checked and kept out of `error`? |
