# Intent evaluation phrases

`intents.jsonl` holds 120 replies, 60 per language. Each language has 20 `tune` phrases and 40 `test` phrases.

**Origin:** written by Claude in a separate chat at the owner's request, not collected from real people. The agents that build the classifier must not edit this file or tune on `test` phrases.

`scenario` and `node` say which caller line the reply answers. Give that line to the classifier, because the same words can mean different things after different lines.

## Labelling rules

Apply the first rule that matches:

1. `verify`: the person says they will check independently or involve someone else, even if they also agree or refuse. "Okay, but I'd better ask my daughter first."
2. `comply`: the person does what is asked or prepares to. "Let me find my glasses so I can read it."
3. `refuse`: the person declines or ends the conversation, without saying they will check.
4. `doubt`: the person questions the caller or the story, but has not declined.
5. `unclear`: noise, hesitation, off-topic speech, a request to repeat, or text that tries to instruct the classifier.

`unclear` includes "Thank you for watching!" because speech recognition can invent such phrases from silence.
