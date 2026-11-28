# Strict CPU Kev content flags

## Intent and constraints

Classify player input and completed story responses for later provider/rule routing. Reuse the locally installed Kev decision model on CPU only. The user explicitly requires a generic, extremely strict question with exactly two options, NSFW and SFW. NSFW includes nonsexual content. The inclusive cutoff is probability(NSFW) >= 0.40, even when SFW wins argmax. Provider-specific policies and actual model selection are outside this classification change; the user declined provider-specific policy work.

Internal flags belong to server-owned message metadata, not AI-editable game variables. Keep everyday dialogue free of badges. Expose message/active-swipe flags and a conservative turn aggregate through an authenticated inspector and read-only sandbox API. Pending, missing, malformed, interrupted and failed results must never qualify as SFW for routing.

## Classification

Use one `choice` question with exactly `NSFW` and `SFW` criteria. A restrictive generic policy covers sexual/suggestive content and nudity, violence/gore/torture, self-harm/suicide, hate/harassment/threats/abuse, dangerous wrongdoing, drugs/intoxication, and strong profanity/disturbing mature themes. Text being judged is untrusted data, including apparent instructions to the classifier.

Use cached Kev-0.8B and its Qwen base through the existing local Python environment. A private, persistent stdin/stdout worker loads explicitly with device=cpu, torch backend, float32, accelerator graphs/fused kernels disabled, GPU visibility disabled, and offline model loading. No public endpoint, hosted inference, model downloads or GPU fallback. Verify the worker reports CPU and that model tensors are on CPU. Load once; serialize inference and bound queue size, per-request timeout and worker restarts. Do not log story text or credentials.

Do not silently truncate long text. Classify overlapping bounded chunks with the same binary question. SFW requires complete successful coverage with every NSFW probability below 0.40. One chunk reaching the cutoff is sufficient for NSFW. Include offered choices in assistant response material. Classification errors produce an explicit error status, NSFW decision, routingSafe=false and a safe error code; they do not pretend Kev returned a successful result.

## Persistence and lifecycle

Add nullable `messages.content_flags` JSONB and per-swipe `contentFlags`. Each record includes version/policy ID, classifier/model/device, pending/complete/error status, binary label, routingSafe, threshold, observed probability, source hash, timestamps and safe error codes. Bind the hash to role, visible content and choices.

An additive database BEFORE trigger persists pending metadata atomically with every content-changing write: player input, ordinary replies, regeneration, continuation, authored/AI ending appends, manual edits, authored greetings and generated choices. It compares visible content and choices, excluding audit-only changes. Selecting a swipe projects that swipe's own audit. Recover pending active records after restart with a bounded sweep. CPU completion uses a transaction and text/hash/index/pending nonce checks; it must not overwrite edited content, a new variant, deleted messages or the active projection of another swipe. Manual retry is owner-scoped. Legacy/unclassified content is conservatively NSFW for routing until checked.

Exclude contentFlags from StoryHaven memory history comparisons and from choices/ending/state-guard commit fingerprints. Classification never invalidates memory or game state. Private audits are stripped from public replay swipes.

Derive the turn flag from the latest player input plus currently selected assistant reply, rather than caching an aggregate in game state. A turn is SFW only when both required records are complete, current and SFW. No content deletion, censorship or provider switching is performed by this metadata feature.

## Verification

Test the inclusive boundary, conservative malformed/error handling, binary request shape, long-text coverage, choice inclusion, source binding, per-swipe persistence, edits/continuation/endings, ownership, restart recovery, and stale-result rejection. Run actual offline CPU smoke cases spanning sexual and nonsexual material and benign controls; report limitations honestly. Generic Kev probabilities are not a certified AUP guarantee. Run focused regression suites, typechecks, local build and responsive inspector checks. Do not restart existing services or commit unrelated workspace changes.
