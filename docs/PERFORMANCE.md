# Performance Strategy — DynSkink

1. **Multi-layer Canvas**: Separating paper background, committed strokes/objects, active live stroke, and interactive overlay ensures moving the stylus never redraws the entire page.
2. **Zero React state per pointer event**: `pointermove` appends to a mutable ref buffer and schedules rendering via `requestAnimationFrame`.
3. **Hardware Coalescing**: Uses `event.getCoalescedEvents()` when supported for silky-smooth stylus curves without losing samples.
4. **Spatial Indexing**: AABB spatial index accelerates click hit-testing, marquee/lasso selection, eraser intersection, and viewport culling.
5. **Code Splitting & Lazy Loading**: `three`, `mathjs`/`katex`, and `pdfjs-dist`/`jspdf`/`mammoth`/`jszip` live in separate Rollup chunks and load only when their studio is opened.
6. **WebGL Resource Cleanup**: Closing the 3D Geometry window disposes geometries, materials, controls, and the `WebGLRenderer`.
7. **Low-RAM Optimizations**: Bounded Undo/Redo history depth, debounced IndexedDB auto-save, and optional stroke simplification (RDP).
