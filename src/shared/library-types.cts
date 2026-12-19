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
  canvas?: unknown;
  field?: unknown;
  selections?: unknown;
  scrollTop?: unknown;
};

export type ArchiveEntry = { id: string; title: string; excerpt: string; createdAt: number; updatedAt: number };
export type ArchiveListing = { entries: ArchiveEntry[]; deleted: ArchiveEntry[]; unreadable: number };
export type ExportFormat = 'txt' | 'md';
export type StoredPreferences = Record<string, unknown>;

export type PolarisBridge = {
  onToggleSolitude(callback: () => void): () => void;
  openLibrary(): Promise<{ manuscript: ManuscriptRecord | null; preferences: StoredPreferences }>;
  /** Lists every manuscript, or those whose title or text contains the query. */
  listManuscripts(query: string): Promise<ArchiveListing>;
  readManuscript(id: string): Promise<ManuscriptRecord>;
  saveManuscript(record: ManuscriptRecord): Promise<void>;
  savePreferences(preferences: StoredPreferences): Promise<void>;
  /** Blocks until written. Only for the moment the window closes. */
  saveBeforeClose(record: ManuscriptRecord | null, preferences: StoredPreferences): boolean;
  /** Sets a manuscript aside in Recently deleted. */
  deleteManuscript(id: string): Promise<void>;
  restoreManuscript(id: string): Promise<void>;
  /** Moves a manuscript from Recently deleted to the Recycle Bin. */
  trashManuscript(id: string): Promise<void>;
  /** Copies every writing to a folder the writer chooses. Resolves to the new folder's name, or null when cancelled. */
  backUp(): Promise<string | null>;
  exportManuscript(title: string, body: string, format: ExportFormat): Promise<boolean>;
};
