# Mahabub Hasan Kawsar — Interactive 3D Portfolio (Three.js)

Interactive 3D software engineering portfolio built with **Three.js** (`EffectComposer`, `UnrealBloomPass`, custom GLSL vertex/fragment shaders, `OrbitControls`, and 3D raycasting), layered modern CSS, and accessible native HTML dialogs.

## Features
- **3D Neural & Systems Astrolabe Core**: Custom GLSL plasma displacement shader, geodesic wireframe cage, counter-rotating gimbal rings, instanced radar ticks, and synaptic graph.
- **3 Interactive 3D Project Monoliths**:
  - **JJS Firewood Perth** — 3D smartphone chassis with animated storefront GLSL shader and dual Stripe/Square orbital rings.
  - **Plantica** — Translucent botanical crystal enclosing a 3-layer CNN lattice.
  - **Doodle Jump Multiplayer** — Floating neon arcade platforms with live bouncing jumper physics and dual TCP socket beacons.
- **Free 3D Orbit & Scroll Choreography**: Smoothly glides across 3D camera waypoints on scroll, or switch to **3D Orbit** mode to rotate/zoom freely and click 3D models to open case studies.
- **Dual Light/Dark Theme & WCAG Controls**: Live theme palette sync across Three.js shaders/fog/particles plus a visible `Pause 3D` / `Play 3D` control.

## Structure
- `index.html` — Semantic portfolio markup, 3D cockpit controls, and native `<dialog>` modals
- `styles.css` — Layered design tokens, glassmorphic cards, responsive grid/subgrid layouts, and scroll-driven animations
- `scene3d.js` — Three.js 3D universe, GLSL shaders, project monoliths, GPU starfield, and raycaster
- `app.js` — Theme persistence, 3D cockpit bindings, skill filters, and clipboard toast
- `vendor/three-bundle.min.js` — Self-contained local Three.js + OrbitControls + UnrealBloomPass bundle
- `assets/` — Portrait photo and latest résumé PDF (`Mahabub_Hasan_Kawsar_Resume.pdf`)
