# Quiet Helper synthetic STT fixtures

Generated offline with eSpeak NG 1.51 (Debian package 1.51+dfsg-10+deb12u2), voices ru+m3 and en-us+m3, speech rate 165, ffmpeg resample to 16 kHz signed 16-bit mono PCM. Language spans are concatenated with 60 ms pauses. A deterministic Gaussian noise copy is nominally 15 dB SNR against entire clip; silence control is 1.2 s. Original text is in manifest.json; no human voice or user recordings. Run generate.py with Python 3, eSpeak NG, ffmpeg to regenerate. The committed WAV gzip files avoid installing a synthesizer on the VPS.

## Benchmark (closed operator tool, no changes to application settings)

From the repo checkout on the VPS:

```bash
sudo /opt/node-v24.24.0-linux-x64/bin/node backend/benchmark-stt.mjs --run --budget-rub=5
```

Reads protected credentials from /etc/quiet-helper-cloud-test/providers.json. Only bundled synthetic clips leave the VPS. Uses the existing exact Helium adapter and fixed alternatives on the two operator-configured gateways. Runs sequentially with no retries, does not alter pilot state or SQLite. Direct tests incur real provider charges outside pilot DB. Accounted cap is an estimate when API usage.cost is absent and cannot guarantee provider charges; set a small hard provider-side key/balance cap. Without --run no calls are made. Default 40 max planned requests (ten routes × four clips); optionally --rounds=2, --only=alltokens-helium,polza-parakeet, or --language=ru. A second round omits the silence case.

Measures API upload-to-complete latency (excluding capture, VAD and app request queue), word error rate (normalized case/punctuation), exact Latin technical-term recall, false-positive words on silence, error counts and observed vs catalog-estimated costs. Word error rate may exceed 100% due to insertions. Failed routes are not comparable to successful ones. One pass only screens candidates; repeat with consensual natural sample speech in the client before choosing. API pricing snapshot from 2026-12-21: https://polza.ai/collections/stt and https://alltokens.ru/models/google/gemini-3.1-flash-lite, https://alltokens.ru/models/google/gemini-2.5-flash-lite. Provider charges/latency/availability vary. Check dashboards for actual debit, particularly dedicated ASR responses lacking usage.
