import { useState } from 'react';
import {
  concepts, engravingRefinements, wordmarks,
  type ConceptId, type EngravingRefinement, type WordmarkId,
} from '../identity/catalog';
import './studio.css';

const compositions = [
  { id: 'lockup', name: 'Lockup' },
  { id: 'symbol', name: 'Symbol' },
  { id: 'wordmark', name: 'Wordmark' },
] as const;

const surfaces = [
  { id: 'midnight', name: 'Midnight' },
  { id: 'paper', name: 'Paper' },
] as const;

function NorthStar({ concept, scale = 'large', refinement }: {
  concept: ConceptId;
  scale?: 'large' | 'application' | 'small';
  refinement?: EngravingRefinement['id'];
}) {
  return (
    <span
      className="north-star"
      data-concept={concept}
      data-scale={scale}
      data-refinement={refinement}
      aria-hidden="true"
    />
  );
}

function Wordmark({ treatment, refined = false }: { treatment: WordmarkId; refined?: boolean }) {
  return <span className="wordmark" data-treatment={treatment} data-refined={refined || undefined}>POLARIS</span>;
}

export function IdentityStudio({ onBack }: { onBack: () => void }) {
  const [concept, setConcept] = useState<typeof concepts[number]>(concepts[0]);
  const [treatment, setTreatment] = useState<WordmarkId>('celestial');
  const [refinement, setRefinement] = useState<EngravingRefinement | null>(engravingRefinements[0]);
  const [composition, setComposition] = useState<typeof compositions[number]['id']>('lockup');
  const [surface, setSurface] = useState<typeof surfaces[number]['id']>('midnight');
  const isEngraving = concept.id === 'engraving';
  const activeRefinement = isEngraving ? refinement : null;
  const title = activeRefinement?.name ?? concept.name;
  const description = activeRefinement?.description ?? concept.description;

  return (
    <div className="identity-studio">
      <header className="masthead">
        <span className="masthead-name">POLARIS</span>
        <span className="masthead-divider" aria-hidden="true" />
        <h1>Identity studio</h1>
        <button className="review-link studio-return" type="button" onClick={onBack}>Motion review</button>
      </header>

      <main className="studio">
        <section className="concepts" aria-labelledby="concepts-label">
          <h2 className="control-label" id="concepts-label">North Star</h2>
          <div className="concept-list">
            {concepts.map((option) => (
              <button
                className="concept-option"
                type="button"
                key={option.id}
                aria-pressed={concept.id === option.id}
                onClick={() => setConcept(option)}
              >
                <NorthStar concept={option.id} scale="small" />
                <span>
                  <span className="option-name">{option.name}</span>
                  <span className="option-detail">{option.reference}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="type-picker" aria-labelledby="type-label">
          <h2 className="control-label" id="type-label">Wordmark treatments</h2>
          <div className="type-list">
            {wordmarks.map((option) => (
              <button
                className="type-option"
                type="button"
                key={option.id}
                aria-pressed={treatment === option.id}
                onClick={() => setTreatment(option.id)}
              >
                <span aria-hidden="true"><Wordmark treatment={option.id} refined={Boolean(activeRefinement)} /></span>
                <span className="type-caption">
                  <span>{option.name}</span>
                  <span className="option-detail">{option.family}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="presentation" aria-labelledby="concept-title">
          <header className="presentation-heading">
            <div>
              <h2 id="concept-title">{title}</h2>
              <p>{description}</p>
            </div>
            <div className="segmented surface-switch" role="group" aria-label="Preview background">
              {surfaces.map((option) => (
                <button type="button" key={option.id} aria-pressed={surface === option.id} onClick={() => setSurface(option.id)}>
                  {option.name}
                </button>
              ))}
            </div>
          </header>

          <div className="specimen" data-surface={surface} data-refinement={activeRefinement?.id}>
            {isEngraving && (
              <div className="refinement-tools">
                <span className="scale-label">The Engraving</span>
                <div className="segmented refinement-switch" role="group" aria-label="Engraving refinement">
                  {engravingRefinements.map((option) => (
                    <button
                      type="button" key={option.id} aria-pressed={activeRefinement?.id === option.id}
                      onClick={() => setRefinement(option)}
                    >
                      {option.name}
                    </button>
                  ))}
                  <button type="button" aria-pressed={!activeRefinement} onClick={() => setRefinement(null)}>
                    Phase 02 baseline
                  </button>
                </div>
              </div>
            )}
            <figure className="stage" aria-label={`${title} ${composition} preview`}>
              <div className="artwork" data-composition={composition} key={`${concept.id}/${activeRefinement?.id}/${composition}`}>
                {composition !== 'wordmark' && <NorthStar concept={concept.id} refinement={activeRefinement?.id} />}
                {composition !== 'symbol' && <Wordmark treatment={treatment} refined={Boolean(activeRefinement)} />}
              </div>
            </figure>

            <div className="specimen-tools">
              <div className="segmented composition-switch" role="group" aria-label="Preview composition">
                {compositions.map((option) => (
                  <button type="button" key={option.id} aria-pressed={composition === option.id} onClick={() => setComposition(option.id)}>
                    {option.name}
                  </button>
                ))}
              </div>
              <div className="scale-preview" role="group" aria-label={activeRefinement ? 'Application and toolbar size previews' : 'Toolbar size previews'}>
                {activeRefinement && (
                  <div className="scale-sample application-sample" data-size="48">
                    <NorthStar concept={concept.id} scale="application" refinement={activeRefinement.id} />
                    <span>Application</span>
                  </div>
                )}
                <span className="scale-label">Toolbar</span>
                <div className="scale-sample" data-size="24"><NorthStar concept={concept.id} scale="small" refinement={activeRefinement?.id} /><span>24 px</span></div>
                <div className="scale-sample" data-size="32"><NorthStar concept={concept.id} scale="small" refinement={activeRefinement?.id} /><span>32 px</span></div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
