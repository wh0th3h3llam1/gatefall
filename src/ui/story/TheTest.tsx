// The test: the two end screens side by side. Grey is the control, orange the variant.
import { DEMO_RESULT } from '../../game/fixtures/demoTrace';
import { EndScreen } from '../EndScreen';

export function TheTest() {
  return (
    <section id="the-test" className="st-test" data-story-block data-opaque="true" data-story-section data-station="split" aria-labelledby="test-title">
      <h2 id="test-title" className="st-section-title">
        Two end screens. Each player sees one.
      </h2>
      <div className="st-test-pair">
        <figure className="st-test-arm" data-arm="control" data-reveal>
          <EndScreen preview result={DEMO_RESULT} variant="scorecard" />
          <figcaption className="st-test-cap">
            <span className="st-arm-dot" aria-hidden="true" />
            Scorecard, the control
          </figcaption>
        </figure>
        <figure className="st-test-arm" data-arm="variant" data-reveal>
          <EndScreen preview result={DEMO_RESULT} variant="near_miss" caption={DEMO_RESULT.nearMiss?.caption} />
          <figcaption className="st-test-cap">
            <span className="st-arm-dot" aria-hidden="true" />
            Near miss, the variant: it replays the marble you almost saved
          </figcaption>
        </figure>
      </div>
      <p className="st-test-note">Example run. The bet: seeing how close you came makes you play again.</p>
    </section>
  );
}
