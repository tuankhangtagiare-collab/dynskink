export type ShortcutAction =
  | 'tool.pen'
  | 'tool.highlighter'
  | 'tool.eraser'
  | 'tool.select'
  | 'tool.line'
  | 'tool.circle'
  | 'tool.rect'
  | 'tool.zoom'
  | 'tool.pan'
  | 'tool.text'
  | 'edit.undo'
  | 'edit.redo'
  | 'edit.copy'
  | 'edit.paste'
  | 'edit.duplicate'
  | 'edit.delete'
  | 'file.save'
  | 'file.new'
  | 'view.fullscreen'
  | 'view.focus';

export type ShortcutDefinition = {
  action: ShortcutAction;
  label: string;
  defaultCombo: string;
};

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  { action: 'tool.pen', label: 'Bút viết', defaultCombo: 'B' },
  { action: 'tool.highlighter', label: 'Bút dạ quang', defaultCombo: 'H' },
  { action: 'tool.eraser', label: 'Tẩy', defaultCombo: 'E' },
  { action: 'tool.select', label: 'Chọn đối tượng', defaultCombo: 'V' },
  { action: 'tool.line', label: 'Đường thẳng', defaultCombo: 'L' },
  { action: 'tool.circle', label: 'Hình tròn', defaultCombo: 'C' },
  { action: 'tool.rect', label: 'Hình chữ nhật', defaultCombo: 'R' },
  { action: 'tool.text', label: 'Văn bản', defaultCombo: 'T' },
  { action: 'tool.zoom', label: 'Thu phóng', defaultCombo: 'Z' },
  { action: 'tool.pan', label: 'Kéo bảng (Pan)', defaultCombo: 'Space' },
  { action: 'edit.undo', label: 'Hoàn tác (Undo)', defaultCombo: 'Ctrl+Z' },
  { action: 'edit.redo', label: 'Làm lại (Redo)', defaultCombo: 'Ctrl+Y' },
  { action: 'edit.copy', label: 'Sao chép', defaultCombo: 'Ctrl+C' },
  { action: 'edit.paste', label: 'Dán', defaultCombo: 'Ctrl+V' },
  { action: 'edit.duplicate', label: 'Nhân bản', defaultCombo: 'Ctrl+D' },
  { action: 'edit.delete', label: 'Xóa vùng chọn', defaultCombo: 'Delete' },
  { action: 'file.save', label: 'Lưu bài giảng', defaultCombo: 'Ctrl+S' },
  { action: 'file.new', label: 'Bài giảng mới', defaultCombo: 'Ctrl+N' },
  { action: 'view.fullscreen', label: 'Toàn màn hình', defaultCombo: 'F11' },
  { action: 'view.focus', label: 'Chế độ tập trung', defaultCombo: 'F9' },
];

export function getDefaultShortcuts(): Record<ShortcutAction, string> {
  const map = {} as Record<ShortcutAction, string>;
  for (const def of SHORTCUT_DEFINITIONS) {
    map[def.action] = def.defaultCombo;
  }
  return map;
}

export function eventToCombo(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();
  else if (key === 'Escape') key = 'Esc';

  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) {
    return parts.join('+');
  }
  parts.push(key);
  return parts.join('+');
}

export function normalizeCombo(combo: string): string {
  return combo
    .split('+')
    .map((p) => {
      const t = p.trim();
      if (t.toLowerCase() === 'cmd' || t.toLowerCase() === 'meta' || t.toLowerCase() === 'ctrl') return 'Ctrl';
      if (t.toLowerCase() === 'space') return 'Space';
      return t.length === 1 ? t.toUpperCase() : t;
    })
    .join('+');
}

export function findShortcutConflict(
  map: Record<string, string>,
  targetAction: ShortcutAction,
  combo: string
): ShortcutAction | null {
  const norm = normalizeCombo(combo);
  for (const [action, assigned] of Object.entries(map)) {
    if (action !== targetAction && normalizeCombo(assigned) === norm) {
      return action as ShortcutAction;
    }
  }
  return null;
}

export function matchAction(
  map: Record<string, string>,
  e: KeyboardEvent
): ShortcutAction | null {
  const combo = eventToCombo(e);
  for (const [action, assigned] of Object.entries(map)) {
    if (normalizeCombo(assigned) === combo) {
      return action as ShortcutAction;
    }
  }
  return null;
}
