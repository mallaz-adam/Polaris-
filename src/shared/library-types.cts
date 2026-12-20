/** One piece of writing. Display fields are re-checked by the renderer on load. */
export type ManuscriptRecord = {
  version: 1 | 2;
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
  /** Present once the writer has finished it. Ordinary saves never change these two. */
  finishedAt?: number;
  design?: unknown;
};

export type Note = { id: string; writingId: string; body: string; quote: string; createdAt: number; updatedAt: number };

export type ArchiveEntry = {
  id: string; title: string; excerpt: string; createdAt: number; updatedAt: number; notes: number;
  finishedAt: number | null; design: unknown; typography: unknown; atmosphere: unknown;
};
export type ArchiveListing = {
  entries: ArchiveEntry[];
  deleted: ArchiveEntry[];
  unreadable: number;
  /** Set when the library file was damaged: the day of the copy Polaris returned to, or 'empty' when there was none. */
  recovered?: string;
};
export type ExportFormat = 'txt' | 'md';
export type StoredPreferences = Record<string, unknown>;

export type PolarisBridge = {
  onToggleSolitude(callback: () => void): () => void;
  openLibrary(): Promise<{ manuscript: ManuscriptRecord | null; preferences: StoredPreferences }>;
  /** Lists every manuscript, or those whose title, text or notes contain the query. */
  listManuscripts(query: string): Promise<ArchiveListing>;
  readManuscript(id: string): Promise<ManuscriptRecord>;
  saveManuscript(record: ManuscriptRecord): Promise<void>;
  /** Keeps a writing as a finished article in this design. Without a design it returns to the drafts. */
  finishManuscript(id: string, design: unknown, finishedAt: number): Promise<void>;
  listNotes(writingId: string): Promise<Note[]>;
  saveNote(note: Note): Promise<void>;
  deleteNote(id: string): Promise<void>;
  savePreferences(preferences: StoredPreferences): Promise<void>;
  /** Blocks until written. Only for the moment the window closes. */
  saveBeforeClose(record: ManuscriptRecord | null, notes: Note[], preferences: StoredPreferences): boolean;
  /** Sets a manuscript aside in Recently deleted. */
  deleteManuscript(id: string): Promise<void>;
  restoreManuscript(id: string): Promise<void>;
  /** Moves a manuscript from Recently deleted to the Recycle Bin. */
  trashManuscript(id: string): Promise<void>;
  /** Copies every writing to a folder the writer chooses. Resolves to the new folder's name, or null when cancelled. */
  backUp(): Promise<string | null>;
  /** Adds the writings of a chosen backup and replaces nothing. Resolves to how many were added, or null when cancelled. */
  bringBack(): Promise<number | null>;
  exportManuscript(title: string, body: string, format: ExportFormat): Promise<boolean>;
};
