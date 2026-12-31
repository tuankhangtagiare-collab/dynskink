# Testing Strategy — DynSkink

## Unit Tests
- **Rust core**: `cargo test --manifest-path crates/drawing-core/Cargo.toml`
  - Chaikin smoothing, RDP simplification, deterministic shape recognition, spatial index queries.
- **Web modules**: `pnpm --filter web test` (Vitest)
  - Drawing smoothing & shape recognition, Spatial index, Undo/Redo history, Paper templates, Math/Graph analysis, Scientific Calculator evaluator, Chemical Equation Balancer, Punnett Square genetics, Shortcut registry & conflict detection, Storage serialization.

## Type Checking & Build
- `pnpm --filter web typecheck` (`tsc --noEmit`)
- `pnpm --filter web build` (`vite build`)

## Interactive Browser Verification
- Verify immediate whiteboard startup (no login, no AI).
- Verify drawing on canvas, paper switching (Grid/Blackboard/Greenboard), and opening floating studios (Calculator, Graph, 3D Geometry, Chemistry, Teaching Tools) with zero console errors.
