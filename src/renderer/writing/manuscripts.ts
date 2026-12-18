export const roomStudies = [
  { id: 'literary', name: 'Literary Room' },
  { id: 'modern', name: 'Modern Manuscript' },
  { id: 'silent', name: 'Silent Room' },
] as const;

export const manuscriptSamples = [
  {
    id: 'short',
    name: 'Short',
    title: 'The hour before sleep',
    body: 'The house had gone quiet. At the window, the last light had left the fields, and the glass held only the reflection of the room.\n\nI let the dark settle before I reached for a word.',
  },
  {
    id: 'long',
    name: 'Long',
    title: 'The hour before sleep',
    body: 'The house had gone quiet. At the window, the last light had left the fields, and the glass held only the reflection of the room.\n\nA cup on the sill was still warm. I held it between my palms and watched the reflection of my hands drift over the garden wall. The pear tree had lost almost all its leaves. One remained at the end of a low branch, turning a little whenever the wind came through.\n\nMy father used to leave one lamp burning in the hall when he knew I would come home late. From the road I could see it through the narrow pane beside the door. I remember the sight of it better than I remember most of the conversations we had in that house.\n\nThere was a letter on the table that I had begun a week before. It lay open where I had left it, beside a pencil that needed sharpening. Each evening I had found a small reason to put it aside. Tonight I read the first line again and heard, in its careful simplicity, everything I had been trying to write around.\n\nOutside, the last bus went by. Its light moved once across the ceiling and was gone. I took the cup to the kitchen, rinsed it, and came back without turning on another lamp. The pear leaf was too dark to see by then.\n\nI let the dark settle before I reached for a word.',
  },
  { id: 'blank', name: 'Blank', title: '', body: '' },
] as const;

export type RoomStudy = typeof roomStudies[number]['id'];
export type SampleId = typeof manuscriptSamples[number]['id'];
