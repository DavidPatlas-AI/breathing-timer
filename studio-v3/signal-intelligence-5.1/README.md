# BREATH OS 5.1 — Signal Intelligence
2026-12-04. Separate prototype derived from 5.0; no public deployment.

## Changes
- Validate timestamps and RMS samples, reject insufficient duration, sampling gaps, large amplitude and weak/nonperiodic envelopes.
- Compare autocorrelation estimates across 30-second and two overlapping 20-second windows; reject estimates disagreeing by more than 15%. Experimental thresholds, not clinically validated. Periodic non-breath sound can pass. No breath phase or classification from RMS.
- Apply the same estimator to Shazam listening and Guardian acoustic monitoring. Signal Lab presents synthetic examples only, without creating reports or starting guidance.
- Manual phase anchor expires after one estimated cycle. Guide phase uses the analytic integral of the linear 45-second rate ramp, rather than incrementing a capped frame delta. This is forecast/illustration, not live physiological synchrony.
- Preserve 5.0 modules, native iOS starter and unified stop. No new permissions, recording, cloud upload or automatic intervention from acoustic estimates.

## Reproduce
Run `node test_intelligence.js` then `python test_lab.py`, `python test.py`, `python test_connect.py`, `python test_unified.py` in this directory. Python requires Playwright and Chromium at /usr/bin/chromium. 23 synthetic unit checks + 12 new browser checks + 73 regression checks = 108 successful checks. Browser tests use mocked storage, permissions and Bluetooth as documented in result JSON. No real audio, headphones, physiological reference, physical sensors, WebXR, native iOS or clinical validation. No accuracy claim. Source intelligence.js is embedded verbatim in standalone index.html. Verify against reference airflow/respiratory belt before physiological guidance. Research context: https://pmc.ncbi.nlm.nih.gov/articles/PMC6413190/ and https://pmc.ncbi.nlm.nih.gov/articles/PMC10296589/ .
