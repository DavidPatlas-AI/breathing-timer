# Living Lungs 3.5 — 2026-12-03

Original vision: listen, learn, visualize lungs in real 3D, synchronize with the user and only then explore gradual guidance. Long-term research includes predicting breath cycles and extending models to other organs. These are hypotheses, not implemented clinical capabilities.

Implemented: Three.js 0.187.0 and @types/three 0.187.0; procedural bilateral lung geometry, branching airways, lights, particles, interactive yaw, diaphragm illustration and expansion. Guided timing and separate optional live audio amplitude reaction. No verified inhalation/exhalation detection, biometric identity, automatic adaptation, or clinical claims. Natural mode is not forced pacing. No recordings or server transmission.

Verified: production typecheck clean, hosted browser WebGL canvas loaded, guided expansion varied (0.048, 0.057, 0.132, 0.236, 0.360), no horizontal overflow. Physical microphone and phone GPU untested. Restore custom files in seeded Floot project with Three.js packages installed. No private links or data.

Next: validate breath phase against reference sensors, tune quality gates and test microphone on actual phones, refine anatomically reviewed model, develop opt-in adaptive guidance with professional review.