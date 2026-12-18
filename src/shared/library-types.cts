/** What a manuscript file holds. Display fields are re-checked by the renderer on load. */
export type ManuscriptRecord = {
  version: 1;
  id: string;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  typography?: unknown;
  atmosphere?: unknown;
  field?: unknown;
  selections?: unknown;
  scrollTop?: unknown;
};

export type ArchiveEntry = { id: string; title: string; excerpt: string; updatedAt: number };
export type ArchiveListing = { entries: ArchiveEntry[]; unreadable: number };
export type StoredPreferences = Record<string, unknown>;

export type PolarisBridge = {
  onToggleSolitude(callback: () => void): () => void;
  openLibrary(): Promise<{ manuscript: ManuscriptRecord | null; preferences: StoredPreferences }>;
  listManuscripts(): Promise<ArchiveListing>;
  readManuscript(id: string): Promise<ManuscriptRecord>;
  saveManuscript(record: ManuscriptRecord): Promise<void>;
  savePreferences(preferences: StoredPreferences): Promise<void>;
  /** Blocks until written. Only for the moment the window closes. */
  saveBeforeClose(record: ManuscriptRecord | null, preferences: StoredPreferences): boolean;
  trashManuscript(id: string): Promise<void>;
  exportText(title: string, body: string): Promise<boolean>;
};
