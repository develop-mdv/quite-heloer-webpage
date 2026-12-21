# Managed provider adapter (test/pilot staging)

No production keys or real customer traffic have been used in these tests. The
adapter only accepts the configured server-held keys. Do not send customer
audio/screenshots/document text until provider commercial-use and data-processing
terms are confirmed. Use a provider-side hard spend cap for each test key.

## Contract

```js
import { createProviderGateway } from './providers.mjs';
const gateway = createProviderGateway({
  alltokensKey, polzaKey, // from root-only config or protected environment
  primaryProvider: 'alltokens',
  embeddingProvider: 'alltokens',
  embeddingIndexVersion: 'v1', // operator increments when vector space changes
  timeoutMs: 60000,
});
```

- `chat(body,{signal})` accepts model `quiet-helper-chat` and only text/inline
  image messages; returns `{provider,model,response,attempts,usage}`. The
  OpenAI-compatible Response is sanitized JSON or streaming SSE; `usage` is a
  Promise resolving after consumption/cancellation. Cancel an unconsumed
  Response body when client disconnects. Streaming usage can be missing.
- `transcribe(wavBuffer,language,{signal})` converts validated 16 kHz mono PCM
  WAV (up to 30 s) into non-streaming Gemini audio input, returns
  `{provider,model,data:{text},usage,attempts}`.
- `embeddings(body,{signal})` accepts alias `quiet-helper-embedding` and texts;
  returns `{provider,model,data:{object:'list',model,data:[...]},usage,attempts}`.
  Only the configured embedding gateway/model is called. No fallback to a
  different embedding model: the desktop may use lexical retrieval instead.
  Expose `gateway.embeddingIndexVersion` to the client status endpoint. The
  namespace contains gateway, model and operator revision. Do not switch
  underlying model/space during indexing or search. Confirm the provider's
  vector-space stability and expected dimensions in pilot before accepting
  production data; increment revision and rebuild when the space changes.
- Usage fields: promptTokens, completionTokens, totalTokens, costRub (reported
  actual), estimatedCostRub (catalog estimate only; absent for STT). Null means
  unknown, not zero. Do not use catalog estimates as actual settlement.
- Each attempt records provider, HTTP status or null, category, latency to
  headers/error in ms. Errors are ProviderGatewayError (status, attempts),
  without upstream error body, credentials, or raw provider diagnostics.
  Reserve budget for **up to two** attempts. Explicit retryable HTTP responses
  (402/408/429/500/502/503/504) and explicit connection-establishment failures
  (DNS lookup, refused, Undici connect timeout) can fall back once. HTTP 2xx
  acceptance, generic transport timeouts/resets, partial stream, malformed
  response, and caller abort never replay. A rejected request may still incur
  upstream cost: check/account uncertain or missing usage conservatively.

## Synthetic probe (manual opt-in only)

By default the command prints help and sends nothing. Use a separate low-limit
provider key; the local stop-after-observed-cost threshold cannot guarantee a
pre-charge maximum. Set keys directly in the deployment environment/protected
config (0600/0640); never paste values into command history or commit them.

```bash
read -rsp 'AllTokens test key: ' QH_ALLTOKENS_KEY; echo
export QH_ALLTOKENS_KEY
node backend/probe-providers.mjs --run --provider=alltokens --kind=chat --budget-rub=2
unset QH_ALLTOKENS_KEY
```

Use provider `polza` and variable `QH_POLZA_KEY` for the other gateway. Optional
`--config=/absolute/path.json` or QH_PROVIDER_CONFIG reads only a regular protected file (0600/0640) with fields
`alltokensKey` / `polzaKey`. Kind may be chat, stream, vision, stt, embeddings,
all. At most five calls per explicit run; no fallback key is passed. The probe
reports latency, token counts, provider-reported cost and expected vector
dimension. No prompts, raw response, audio, transcript, or secrets are printed.
STT uses a fixed offline-generated eSpeak phrase if available, otherwise a
one-second silent WAV (transport test only). Compare the actual account
balance before and after the probe. Missing API cost stops the sequence;
catalog estimates are not a substitute. Start with one call per provider.

## Pricing snapshot, 2026-12-21 (not live billing)

| Model | AllTokens RUB / million tokens | Polza RUB / million tokens |
| --- | ---: | ---: |
| Gemini Helium input | 180 | 181.99 |
| Gemini Helium output | 897 | 909.95 |
| Gemini Embedding 2 / Preview text | 25 | 24.08 |

Sources: [AllTokens Helium](https://alltokens.ru/models/google/gemini-helium),
[AllTokens embedding](https://alltokens.ru/models/google/gemini-embedding-2),
[Polza Helium](https://polza.ai/models/google/gemini-helium),
[Polza embedding](https://polza.ai/models/google/gemini-embedding-2-preview).
Provider catalog prices vary by route and may change; discounts/cache,
reasoning, images/audio and provider billing granularity may differ. The
estimate uses these text token rates only. For example, 1000 input + 300 output
tokens costs about 0.4491 RUB (AllTokens) or 0.4550 RUB (Polza), excluding
any different modalities or billing. A request with 10,000 input + 1,600 output
tokens costs about 3.2352 / 3.2758 RUB respectively; limits must account for
context growth and maximum output, not merely request count. Audio must be
measured with representative short WAVs before promising quotas.

Official protocol documentation: [AllTokens chat](https://docs.alltokens.ru/api/chat-completions/),
[audio](https://docs.alltokens.ru/concepts/audio/), [embeddings](https://docs.alltokens.ru/api/embeddings/),
[generation metadata](https://docs.alltokens.ru/api/generation/);
[Polza chat](https://github.com/polza-ai/docs/blob/main/gaidy/chat-completions.mdx),
[Polza media input](https://github.com/polza-ai/docs/blob/main/gaidy/media-input.mdx).
Both document base64 `input_audio` WAV and support inline image input.
Actual Helium requests, billing, latency and transcription quality require
the opt-in probe; these are not verified by the mock tests.

### Measured Helium reasoning policy (2026-12-21)

Both gateways accepted a top-level `reasoning: { effort: 'minimal' }` with zero reported reasoning tokens on a short synthetic request. AllTokens reported 0.0095082 RUB in 3.491 s and Polza 0.01070768 RUB in 2.843 s; these are individual observations, not latency or price guarantees. The server fixes this policy for chat and transcription, including fallback, and discards caller-provided reasoning controls. Embeddings are unchanged. The probe now caps chat/vision/stream at 256 tokens and reports `firstTextMs` for streaming and reasoning token counts when present. Empty chat responses are errors and never replayed automatically; empty transcription of silence remains valid.
