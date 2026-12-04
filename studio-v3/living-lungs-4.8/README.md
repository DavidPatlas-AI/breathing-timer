# BREATH OS 4.8 — Living Lungs Studio
2026-12-04 | Standalone staging prototype based on local 4.7. The old site and prior versions remain untouched.
## New
- Four Canvas display modes: classic, illustrative X-ray, illustrative thermal (colors based on projected position, not temperature), wireframe.
- Toggle procedural illustrative bronchi, red/blue vessels, lobe lines and animated particles. Geometry is stylized and NOT a clinical or patient-specific anatomical model.
- Front/side views, rotation, zoom and reset. Shared expansion continues to follow existing manual/guided/Shazam illustration modes, not verified physiology.
- Local OBJ geometry import, triangles and quads only, ≤1 MB, ≤12,000 triangles, ≤15,000 vertices. Negative indices supported, normalized scale; malformed/degenerate data rejected, previous model retained. No network fetching, no textures/material files, no GLTF/GLB support. Synthetic tetrahedron sample provided, not an anatomical model. Imported model animates by illustrative whole-mesh scaling and disables built-in overlays. Do not import personal medical scans.
- Advanced studio options work in software-projected 3D on Canvas; original WebGL/XR path is retained for the default built-in model only. Reset studio before using it. WebGL/XR hardware path remains unverified.
- Previous Shazam, Guardian, reports, Mini, iOS starter sources retained. Previous storage keys retained intentionally; no new persistence for imported geometry.
## Verification
32/32 Chromium tests passed (20 regressions + 12 additions), zero JS errors. set_content and mocked storage, simulated mobile viewport; synthetic geometry only. No native iPhone, headset, physiological sensor or real microphone tested. No clinical validation. Browser tests: python test.py with playwright and chromium installed. No public deployment.
