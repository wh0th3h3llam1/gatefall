'use client';

// The DOM lever (UI_SPEC §7): drag down, spring back (stiffness 260, damping 30). Releasing past
// 60% of travel, or a flick faster than 0.11 px/ms, opens the Ship dialog. leverProgress goes to
// the scene store so A's 3D lever follows. The "Ship the winner…" button is the keyboard path.
import { animate, motion, useMotionValue } from 'motion/react';
import { useEffect } from 'react';
import { sceneActions } from '../../state/sceneStore';

export const LEVER_TRAVEL = 160;
const SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const;

export function LeverControl({ locked, onPulled, hold }: { locked: boolean; onPulled: () => void; hold: boolean }) {
  const y = useMotionValue(0);

  useEffect(() => y.on('change', (v) => sceneActions.setLeverProgress(v / LEVER_TRAVEL)), [y]);
  useEffect(() => {
    // while the dialog is open, or once shipped, the lever stays down; otherwise it rests up
    const c = animate(y, hold ? LEVER_TRAVEL : 0, SPRING);
    return () => c.stop();
  }, [hold, y]);

  return (
    <div className="lab-lever" data-locked={locked} aria-hidden="true">
      <div className="lab-lever-track" />
      <motion.div
        className="lab-lever-handle"
        style={{ y }}
        drag={locked || hold ? false : 'y'}
        dragConstraints={{ top: 0, bottom: LEVER_TRAVEL }}
        dragElastic={0.06}
        dragMomentum={false}
        onDragEnd={(_, info) => {
          const pastThreshold = y.get() >= LEVER_TRAVEL * 0.6;
          const flick = info.velocity.y / 1000 > 0.11;
          if (pastThreshold || flick) {
            animate(y, LEVER_TRAVEL, SPRING);
            onPulled();
          } else animate(y, 0, SPRING);
        }}
      />
    </div>
  );
}
