// Scene-state contract (01_SHARED_CONTRACTS.md §4). B writes it, A reads it.
// A writes only storyProgress, quality and reducedMotion. The scene reads with
// useSceneStore.getState() inside useFrame, so per-frame reads never re-render React.
import { create } from 'zustand';
import type { LabSceneData, NearMiss, SceneMode, SceneState, ShipState, Station } from '../contracts/types';

export type { LabSceneData, SceneMode, SceneState, ShipState, Station };

export const initialSceneState: SceneState = {
  mode: 'story',
  station: 'hopper',
  storyProgress: 0,
  attract: false,
  lab: null,
  ship: 'idle',
  quality: 'high',
  reducedMotion: false,
  replay: null,
  leverProgress: 0,
};

export const useSceneStore = create<SceneState>()(() => ({ ...initialSceneState }));

/** B-side writers. Keep every write in one place so ownership stays visible. */
export const sceneActions = {
  setMode: (mode: SceneMode) => useSceneStore.setState({ mode }),
  setStation: (station: Station) => useSceneStore.setState({ station }),
  setAttract: (attract: boolean) => useSceneStore.setState({ attract }),
  setLab: (lab: LabSceneData | null) => useSceneStore.setState({ lab }),
  setShip: (ship: ShipState) => useSceneStore.setState({ ship }),
  setReplay: (replay: NearMiss | null) => useSceneStore.setState({ replay }),
  setLeverProgress: (leverProgress: number) =>
    useSceneStore.setState({ leverProgress: Math.min(1, Math.max(0, leverProgress)) }),
};
