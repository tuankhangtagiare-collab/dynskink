import Dexie, { type Table } from 'dexie';
import { sanitizeJSONObject } from '@/core/sanitize';
import type {
  AppSettings,
  CustomTemplate,
  Lesson,
  MediaAsset,
  VersionSnapshot,
  WorkspaceLayout,
} from '@/core/types';

export type KeyValueEntry<T = unknown> = {
  key: string;
  value: T;
  updatedAt: number;
};

export class DynSkinkDB extends Dexie {
  lessons!: Table<Lesson, string>;
  blobs!: Table<MediaAsset, string>;
  versions!: Table<VersionSnapshot, string>;
  templates!: Table<CustomTemplate, string>;
  settings!: Table<KeyValueEntry, string>;
  recovery!: Table<KeyValueEntry<Lesson>, string>;

  constructor() {
    super('DynSkinkDB');
    this.version(1).stores({
      lessons: 'id, title, folder, favorite, archived, updatedAt',
      blobs: 'id, kind, name, createdAt',
      versions: 'id, lessonId, timestamp',
      templates: 'id, name, createdAt',
      settings: 'key',
      recovery: 'key, updatedAt',
    });
  }
}

export const db = new DynSkinkDB();

export async function saveLessonToDB(lesson: Lesson): Promise<void> {
  const updated = { ...lesson, updatedAt: Date.now() };
  await db.lessons.put(updated);
}

export async function loadAllLessons(): Promise<Lesson[]> {
  return db.lessons.orderBy('updatedAt').reverse().toArray();
}

export async function deleteLessonFromDB(id: string): Promise<void> {
  await db.lessons.delete(id);
  await db.versions.where('lessonId').equals(id).delete();
}

export async function saveRecoverySnapshot(lesson: Lesson): Promise<void> {
  await db.recovery.put({ key: 'last-active', value: lesson, updatedAt: Date.now() });
}

export async function loadRecoverySnapshot(): Promise<Lesson | null> {
  const entry = await db.recovery.get('last-active');
  return entry?.value ?? null;
}

export async function clearRecoverySnapshot(): Promise<void> {
  await db.recovery.delete('last-active');
}

export async function saveVersionSnapshot(lesson: Lesson, label: string): Promise<VersionSnapshot> {
  const snap: VersionSnapshot = {
    id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    lessonId: lesson.id,
    label,
    timestamp: Date.now(),
    data: JSON.parse(JSON.stringify(lesson)) as Lesson,
  };
  await db.versions.put(snap);
  // Keep latest 15 versions per lesson to protect low-RAM / quota.
  const all = await db.versions.where('lessonId').equals(lesson.id).sortBy('timestamp');
  if (all.length > 15) {
    const excess = all.slice(0, all.length - 15).map((v) => v.id);
    await db.versions.bulkDelete(excess);
  }
  return snap;
}

export async function listVersions(lessonId: string): Promise<VersionSnapshot[]> {
  const items = await db.versions.where('lessonId').equals(lessonId).sortBy('timestamp');
  return items.reverse();
}

export async function saveSettingsKV<T>(key: string, value: T): Promise<void> {
  await db.settings.put({ key, value, updatedAt: Date.now() });
}

export async function loadSettingsKV<T>(key: string): Promise<T | null> {
  const entry = await db.settings.get(key);
  return (entry?.value as T) ?? null;
}

export async function saveCustomTemplate(tpl: CustomTemplate): Promise<void> {
  await db.templates.put(tpl);
}

export async function loadCustomTemplates(): Promise<CustomTemplate[]> {
  return db.templates.orderBy('createdAt').reverse().toArray();
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  await db.templates.delete(id);
}

export async function saveMediaAsset(asset: MediaAsset): Promise<void> {
  await db.blobs.put(asset);
}

export async function listMediaAssets(): Promise<MediaAsset[]> {
  return db.blobs.orderBy('createdAt').reverse().toArray();
}

export async function deleteMediaAsset(id: string): Promise<void> {
  await db.blobs.delete(id);
}

export async function estimateStorage(): Promise<{ usage: number; quota: number; percent: number }> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      const usage = est.usage ?? 0;
      const quota = est.quota ?? 1;
      return { usage, quota, percent: Math.min(100, (usage / quota) * 100) };
    }
  } catch {
    // Fallback when StorageManager is unavailable.
  }
  return { usage: 0, quota: 0, percent: 0 };
}

export function serializeProjectJSON(lesson: Lesson): string {
  return JSON.stringify(
    {
      format: 'dynskink-project',
      version: 1,
      exportedAt: new Date().toISOString(),
      lesson,
    },
    null,
    2
  );
}

export function parseProjectJSON(raw: string): Lesson {
  const parsedRaw = JSON.parse(raw) as unknown;
  const parsed = sanitizeJSONObject(parsedRaw) as { format?: string; lesson?: Lesson } | Lesson;
  if (parsed && 'format' in parsed && parsed.format === 'dynskink-project' && parsed.lesson) {
    if (!parsed.lesson.id || !Array.isArray(parsed.lesson.pages) || parsed.lesson.pages.length === 0) {
      throw new Error('Dữ liệu bài giảng không hợp lệ.');
    }
    return parsed.lesson;
  }
  if (parsed && 'id' in parsed && 'pages' in parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
    return parsed;
  }
  throw new Error('Không đúng định dạng dự án DynSkink (.json).');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export type PersistedPreferences = {
  settings: AppSettings;
  workspace: WorkspaceLayout;
  shortcuts: Record<string, string>;
};
