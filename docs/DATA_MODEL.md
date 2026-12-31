# Data Model — DynSkink

All project data is stored locally in IndexedDB (`DynSkinkDB`) via Dexie.js and can be exported/imported as JSON.

## Core Entities
- **Lesson**: `{ id, title, folder, tags, favorite, archived, createdAt, updatedAt, notes, pages: Page[], activePageId }`
- **Page**: `{ id, title, order, width, height, infinite, paper: PaperConfig, layers: Layer[], strokes: Stroke[], objects: CanvasObject[], pdfPageRef?, notes? }`
- **Layer**: `{ id, name, kind: 'background' | 'content' | 'foreground', visible, locked, opacity }`
- **Stroke**: `{ id, layerId, penType, color, opacity, width, points: StrokePoint[], bbox: BBox, timestamp, locked?, groupId?, dash?, pattern? }`
- **StrokePoint**: `{ x, y, pressure, hasHardwarePressure, tiltX, tiltY, t }`
- **CanvasObject**: Discriminated union supporting `shape`, `text`, `image`, `formula`, `diagram` with `{ id, layerId, x, y, width, height, rotation, opacity, locked?, groupId?, ... }`
- **PaperConfig**: `{ type, bgColor, lineColor, lineWidth, spacing, margin, orientation, pageSize }`
- **WorkspaceLayout**: Panel visibility, floating window positions/sizes/minimized/maximized/pinned state, quick toolbar config.
- **AppSettings**: Theme (`light`/`dark`/`slate`), language (`vi`/`en`), palm rejection, smoothing, auto-save interval, export defaults, performance flags, accessibility.
