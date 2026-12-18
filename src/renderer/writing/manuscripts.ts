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
  // Phase 07.4 reading passages, drawn from the typography fixtures.
  {
    id: 'reflection',
    name: 'Reflection',
    title: 'The hour we remember',
    body: [
      'What does it mean to remember an hour exactly? A clock can give us the minute. It cannot tell us how long we stood there, each waiting for the other to speak.',
      'How much of a decision belongs to the moment in which we make it? For months I had thought of leaving. I could name the day I bought my ticket, the price of the fare, even the colour of the clerk’s coat. I could not say at what point the idea of staying had ceased to be possible. On the morning of the journey I found two timetables in the drawer. The earlier one was folded at the page for the little towns along the coast. A pencilled circle around the last train was all that remained of a plan we had made in April. The paper had softened at the folds, and for a moment the light came through and I could read the hours for the return journey behind the hours of departure.',
      'Le soir, j’ai relu la lettre. La lumière touchait encore le bord de la fenêtre, et je me suis demandé à quel moment l’été s’était achevé.',
      'عند المساء فتحت النافذة. في الساعة 9:30 كتبت كلمة Polaris في دفتري. هَلْ تَذْكُرُ ذٰلِكَ المَساءَ؟',
      'Across the tracks a man in a blue shirt was moving a ladder from one end of the platform to the other. He stopped twice to rest. Each time he looked up, slowly, as though he had forgotten the height of the roof.',
      'The café had closed years ago. Where the counter had been, someone was growing mint in an old tin. There were four clean glasses on the sill.',
    ].join('\n\n'),
  },
  {
    id: 'dialogue',
    name: 'Dialogue',
    title: 'The last train in April',
    body: [
      'At dusk, the station clock was seven minutes slow. I knew this because my mother had set her watch by the radio, and she was never early for anything.',
      '“We have time,” she said.',
      '“You said that in April.”',
      'She turned the page and held it flat with the heel of her hand. “In April we did have time. We had so much of it that neither of us thought to look at the clock, and by the time we did the platform was empty and the man was sweeping up the tickets.”',
      '“And now?”',
      '“Now we have seven minutes.”',
      '« Tu te souviens de l’été à Fès ? » she asked. On the envelope, in her small, careful hand, she had written a single word — déjà.',
      '“I remember the heat,” I said. “I remember you asleep on the train.”',
      '“I wasn’t asleep.”',
      'Quand je lui ai demandé ce qu’elle lisait, elle a souri. « Rien, a-t-elle dit. Je regarde si nous aurons le temps de prendre un café. »',
      '“The café closed years ago.”',
      '“Then we will have time,” she said, and folded the timetable along its old crease.',
    ].join('\n\n'),
  },
] as const;

export type RoomStudy = typeof roomStudies[number]['id'];
export type SampleId = typeof manuscriptSamples[number]['id'];
