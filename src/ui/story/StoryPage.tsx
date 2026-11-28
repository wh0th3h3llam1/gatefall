// The "/" story page (UI_SPEC §2.1): the chapters in order (M7 redesign: dark, one accent). Server component; the
// interactive chapters are client components.
import { CtaSentence } from './CtaSentence';
import { FlagsmithPanel } from './FlagsmithPanel';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { MachineRoom } from './MachineRoom';
import { Nav } from './Nav';
import { SoFar } from './SoFar';
import { Stages } from './Stages';
import { StoryRuntime } from './StoryRuntime';
import { StoryStage } from './StoryStage';
import { SmoothScroll } from '../../motion/SmoothScroll';
import { TheTest } from './TheTest';
import { WhyItMatters } from './WhyItMatters';
import './story.css';

export function StoryPage() {
  return (
    <SmoothScroll>
      <div className="st-backdrop" aria-hidden="true" />
      <StoryStage />
      <Nav />
      <main id="main" className="st-main">
        <Hero />
        <WhyItMatters />
        <Stages />
        <TheTest />
        <SoFar />
        <FlagsmithPanel />
        <MachineRoom />
        <CtaSentence />
      </main>
      <Footer />
      <StoryRuntime />
    </SmoothScroll>
  );
}
