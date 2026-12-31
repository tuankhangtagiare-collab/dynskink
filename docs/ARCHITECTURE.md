# Architecture — DynSkink Digital Teaching Board

## Principles
- **Offline-first PWA**: All core tools, assets, fonts (KaTeX), PDF worker, and IndexedDB storage run locally in the browser with zero mandatory internet connection.
- **No AI / No Login / No Backend**: Zero authentication screens, user accounts, cloud sync, API keys, or AI providers. Opens immediately to a ready-to-write whiteboard.
- **Zero-React-Overhead Ink**: Pointer events draw directly onto a dedicated `ActiveStrokeCanvas` layer using `requestAnimationFrame` and hardware `pointerType` / `pressure` / `tiltX` / `tiltY` / `getCoalescedEvents()`. React/Zustand state is only updated on `pointerup`.
- **Lazy Modularity**: Heavy studios (3D Geometry, Math, Graph, Calculator, Physics, Chemistry, Biology, Document, Presentation, Media, Lessons, Export, Recording, Settings) are code-split via `React.lazy` and only loaded when opened.

## Layer Stack
1. `apps/web/src/core/` — Shared types, `Quadtree`/AABB spatial index, Undo/Redo history stack, and Zustand board store.
2. `apps/web/src/modules/` — 24 isolated feature modules organized cleanly by domain.
3. `crates/drawing-core/` — Rust (WASM-ready) core crate for Chaikin smoothing, Ramer-Douglas-Peucker simplification, deterministic geometric shape recognition, and spatial indexing.
4. Storage — Dexie.js over IndexedDB (`lessons`, `blobs`, `versions`, `templates`, `settings`, `recovery`) with debounced auto-save and crash recovery.

## Canvas Multi-Layer Rendering
```
┌─────────────────────────────────────┐
│ OverlayCanvas (laser, guides, tools)│
├─────────────────────────────────────┤
│ ActiveStrokeCanvas (rAF live ink)   │
├─────────────────────────────────────┤
│ CommittedCanvas (strokes + objects) │
├─────────────────────────────────────┤
│ PaperCanvas (procedural DPI grid)   │
└─────────────────────────────────────┘
```
