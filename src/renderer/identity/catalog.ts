export const concepts = [
  {
    id: 'engraving',
    name: 'The Engraving',
    reference: 'Copperplate atlas',
    description: 'Eight engraved rays framed by a graduated celestial dial.',
  },
  {
    id: 'silent-star',
    name: 'The Silent Star',
    reference: 'Sculpted silhouette',
    description: 'Four tapered rays gather around a point of open space.',
  },
  {
    id: 'astronomer',
    name: 'The Astronomer',
    reference: 'Orbital instrument',
    description: 'An inclined orbit and sighting marks frame a small polar star.',
  },
] as const;

export const wordmarks = [
  { id: 'classical', name: 'Classical', family: 'EB Garamond' },
  { id: 'celestial', name: 'Celestial', family: 'Cormorant Garamond' },
  { id: 'literary', name: 'Literary', family: 'Libre Baskerville' },
] as const;

export const engravingRefinements = [
  { id: 'original', name: 'Original refined', description: 'Eight engraved rays, with finer shading and a quieter graduated dial.' },
  { id: 'celestial', name: 'Celestial refined', description: 'A longer polar axis and gently elongated rings.' },
  { id: 'literary', name: 'Literary refined', description: 'A fuller star inside a single, unmarked ring.' },
] as const;

export type ConceptId = typeof concepts[number]['id'];
export type WordmarkId = typeof wordmarks[number]['id'];
export type EngravingRefinement = typeof engravingRefinements[number];
