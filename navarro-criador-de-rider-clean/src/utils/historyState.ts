import { RiderState } from '../types';

export interface RiderHistoryStore {
  past: RiderState[];
  present: RiderState;
  future: RiderState[];
  lastCommitTimestamp: number;
  lastCommitKey?: string;
}

const MAX_HISTORY_SIZE = 40;
const TYPING_COALESCE_MS = 600;

function cloneDataSnapshot(state: RiderState): RiderState {
  return JSON.parse(JSON.stringify(state));
}

export function haveRiderDataChanges(a: RiderState, b: RiderState): boolean {
  return (
    JSON.stringify({
      showDetails: a.showDetails,
      categories: a.categories,
      equipments: a.equipments,
      connections: a.connections,
      connectionStyles: a.connectionStyles,
      houseInfra: a.houseInfra,
      stageConfig: a.stageConfig,
      stageElements: a.stageElements || [],
      demoLoaded: a.demoLoaded,
    }) !==
    JSON.stringify({
      showDetails: b.showDetails,
      categories: b.categories,
      equipments: b.equipments,
      connections: b.connections,
      connectionStyles: b.connectionStyles,
      houseInfra: b.houseInfra,
      stageConfig: b.stageConfig,
      stageElements: b.stageElements || [],
      demoLoaded: b.demoLoaded,
    })
  );
}

export function createHistoryStore(initialState: RiderState): RiderHistoryStore {
  return {
    past: [],
    present: cloneDataSnapshot(initialState),
    future: [],
    lastCommitTimestamp: 0,
  };
}

export interface CommitHistoryOptions {
  coalesceKey?: string;
  now?: number;
  forceNewFrame?: boolean;
}

export function commitHistoryState(
  store: RiderHistoryStore,
  nextState: RiderState,
  options: CommitHistoryOptions = {}
): RiderHistoryStore {
  const now = options.now ?? Date.now();
  if (!haveRiderDataChanges(store.present, nextState)) {
    // Only UI-only fields like activeTab changed; keep history stacks untouched
    return {
      ...store,
      present: nextState,
    };
  }

  const shouldCoalesce =
    !options.forceNewFrame &&
    Boolean(options.coalesceKey) &&
    store.lastCommitKey === options.coalesceKey &&
    now - store.lastCommitTimestamp < TYPING_COALESCE_MS &&
    store.past.length > 0;

  if (shouldCoalesce) {
    return {
      ...store,
      present: cloneDataSnapshot(nextState),
      future: [],
      lastCommitTimestamp: now,
      lastCommitKey: options.coalesceKey,
    };
  }

  const nextPast = [...store.past, cloneDataSnapshot(store.present)].slice(-MAX_HISTORY_SIZE);
  return {
    past: nextPast,
    present: cloneDataSnapshot(nextState),
    future: [],
    lastCommitTimestamp: now,
    lastCommitKey: options.coalesceKey,
  };
}

export function commitDragBatchEnd(
  store: RiderHistoryStore,
  batchBaseState: RiderState,
  finalState: RiderState
): RiderHistoryStore {
  if (!haveRiderDataChanges(batchBaseState, finalState)) {
    return {
      ...store,
      present: finalState,
    };
  }

  const nextPast = [...store.past, cloneDataSnapshot(batchBaseState)].slice(-MAX_HISTORY_SIZE);
  return {
    past: nextPast,
    present: cloneDataSnapshot(finalState),
    future: [],
    lastCommitTimestamp: Date.now(),
    lastCommitKey: undefined,
  };
}

export function undoRiderHistory(store: RiderHistoryStore): RiderHistoryStore {
  if (store.past.length === 0) return store;
  const previous = store.past[store.past.length - 1];
  const nextPast = store.past.slice(0, -1);
  const restored: RiderState = {
    ...cloneDataSnapshot(previous),
    activeTab: store.present.activeTab,
  };

  return {
    past: nextPast,
    present: restored,
    future: [cloneDataSnapshot(store.present), ...store.future].slice(0, MAX_HISTORY_SIZE),
    lastCommitTimestamp: 0,
    lastCommitKey: undefined,
  };
}

export function redoRiderHistory(store: RiderHistoryStore): RiderHistoryStore {
  if (store.future.length === 0) return store;
  const next = store.future[0];
  const nextFuture = store.future.slice(1);
  const restored: RiderState = {
    ...cloneDataSnapshot(next),
    activeTab: store.present.activeTab,
  };

  return {
    past: [...store.past, cloneDataSnapshot(store.present)].slice(-MAX_HISTORY_SIZE),
    present: restored,
    future: nextFuture,
    lastCommitTimestamp: 0,
    lastCommitKey: undefined,
  };
}
