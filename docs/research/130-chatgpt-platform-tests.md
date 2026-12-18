# ChatGPT platform checks for the MCP widget

**Preparation only. No ChatGPT session has been tested.** [#130](https://github.com/Mosaic-Labs-Dev/vanilla/issues/130) asks which parts of the proposed [burst cycle](../decisions/0037-runtime-model-bursts.md) work in ChatGPT. [ADR-0036](../decisions/0036-target-platforms.md) leaves compatibility open.

## Offline probe

From a checkout with the repository dependencies installed, run `node --test docs/research/130-host-probe.test.mjs` separately from `npm run check`. The [tests](130-host-probe.test.mjs) use paired in-memory MCP transports and a simulated parent window. They check the tool contracts and the script delivered by the resource. They cannot establish rendering, access, consent, sampling or any client behaviour.

The [probe](130-host-probe.mjs) exports `createProbe()`, an isolated MCP server factory for a future approved test harness. It has no listener or command-line entry point. Running the module alone cannot connect ChatGPT. Do not expose `npm run dev:mcp`, which opens the tutor store. A person must separately supply an approved connection to this fixture. Record whether the route is self-hosted HTTPS or a Secure MCP Tunnel and follow [ADR-0068](../decisions/0068-local-and-self-hosted-only-for-now.md).

1. Ask for `probe_open`. Record the random view ID and bridge status. A new ID indicates a new script instance. Count the views still visible separately.
2. Click **Read fresh state** before and after the model goes idle. Each `probe_fresh` call returns a new synthetic marker. Compare the previous and current markers in the same instance. A repeated marker or a pending request needs investigation.
3. Use the wake buttons separately. Each asks for the word “blue” without tool calls. Check which calls actually happened. Then explicitly request `probe_open` again. Try full screen before each kind of turn. Compare the last reported mode with the visible layout.
4. A disabled control can mean initialization is pending, the bridge version differs or a method was absent at load. Record the observed state. An unanswered call stays pending. Report how long you observed it without inferring lack of support.

Checks 5 and 6 require separate facilities. This fixture neither requests sampling nor handles keys. Use only an authorized, isolated sampling harness and record the negotiated form of the request ([legacy sampling](https://modelcontextprotocol.io/specification/2025-06-18/client/sampling) or [input requests](https://modelcontextprotocol.io/specification/2026-07-28/changelog)). Keep any static key out of chat, tool arguments and evidence. Leave each unavailable test unverified.

## Before a client run

A person with permission to add a custom MCP app must run these checks. Use a fresh conversation, synthetic data and an isolated test service. Keep the tutor server, learner files and real credentials out of the experiment. Record the connection route separately from widget behaviour. Check access first, then use only a route already approved for testing. If none is available, mark the dependent checks blocked and give the reason.

For each run record the date in UTC, ChatGPT surface (web, desktop or mobile), client version and model where shown, plan type, transport, negotiated protocol and probe revision. Copy the table for each setup. Link a cropped, redacted screenshot for every check. Omit account and workspace names, URLs, keys, identifiers from the host and unrelated chat. If evidence cannot be shared safely, leave the check open.

## Run sheet

| Check | What to do and record | Observation | Screenshot |
| --- | --- | --- | --- |
| 6. Static key | On an approved key-protected test service, check whether the client offers a static key and whether a protected request succeeds. Record unavailable setup, policy denial, authentication rejection and successful access separately. A tunnel or OAuth connection alone cannot establish static-key support. | Unverified | Pending |
| 1. Idle view | Open the widget. Record its instance ID and a fresh server response. After the model stops, repeat from the same view without a chat turn. Compare the responses and note any turn or consent prompt. | Unverified | Pending |
| 2a. MCP Apps wake | Trigger `ui/message` from the view. Record any gesture and consent, bridge result, whether a turn starts, and whether the message and reply are each visible behind the widget. A bridge acknowledgement alone cannot establish a wake. | Unverified | Pending |
| 2b. ChatGPT wake | Repeat separately using `window.openai.sendFollowUpMessage`. Record the same observations, including whether the method is available. A click does not test automatic wake. | Unverified | Pending |
| 3. Duplicate views | Compare a turn without a render call with a turn that requests the widget again. Record actual calls, visible instance IDs and whether the original view can still read fresh state. | Unverified | Pending |
| 4. Full screen | Request full screen with a click. Record the granted mode, the mode during and after each turn, and whether the original view remains usable. Distinguish rejection from losing a granted mode. | Unverified | Pending |
| 5. Sampling | Record negotiated capability and whether a synthetic `sampling/createMessage` request is answered. Separate missing capability, no request sent, refusal, transport error and a valid reply. Record the protocol variant. | Unverified | Pending |

## Interpretation and follow-up

Link findings and follow-up issues from [#131](https://github.com/Mosaic-Labs-Dev/vanilla/issues/131). Share checks 2 and 4 with #329, checks 2 and 5 with #352 and access evidence with #381. Tool chaining belongs to #265. No batch size or wake threshold follows from this protocol.

Starting points for the operator are the [connection guide](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt), [authentication guide](https://developers.openai.com/apps-sdk/build/auth), [Apps SDK reference](https://developers.openai.com/apps-sdk/reference) and [MCP Apps specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx). Record the revision or access date used for the run. These links supply background only.
