import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../db', () => {
  const createMockTable = () => ({
    add: vi.fn(async (item) => item),
    put: vi.fn(async (item) => item),
    get: vi.fn(async (id) => null),
    toArray: vi.fn(async () => []),
    delete: vi.fn(async () => {}),
    update: vi.fn(async () => {}),
    bulkAdd: vi.fn(async () => {}),
    where: vi.fn(() => ({
      equals: vi.fn(() => ({
        sortBy: vi.fn(async () => []),
        delete: vi.fn(async () => {}),
      })),
    })),
  });
  return {
    db: {
      sessions: createMockTable(),
      spins: createMockTable(),
      predictions: createMockTable(),
      consolidatedSnapshots: createMockTable(),
      consolidatedEvaluations: createMockTable(),
      theorySnapshots: createMockTable(),
      theoryEvaluations: createMockTable(),
      predictionCycles: createMockTable(),
      validationRuns: createMockTable(),
      colorP2ValidationRuns: createMockTable(),
      colorP2PredictionCycles: createMockTable(),
      colorP2Evaluations: createMockTable(),
    },
  };
});

import { useRouletteStore } from '../store/useRouletteStore';

describe('Spin Transaction & Color Phase-2 Blind Validation Test Suite', () => {
  beforeEach(async () => {
    // Reset store state before each test
    useRouletteStore.setState({
      activeSessionId: 'session_test',
      wheelType: 'European',
      spins: [
        { id: 's1', sessionId: 'session_test', number: '10', timestamp: 1000, source: 'manual' },
        { id: 's2', sessionId: 'session_test', number: '20', timestamp: 2000, source: 'manual' },
        { id: 's3', sessionId: 'session_test', number: '30', timestamp: 3000, source: 'manual' },
      ],
      colorP2ValidationRun: null,
      isAutoModeActive: false,
      isProcessingSpin: false,
      settledSpinKeys: new Set(),
      toast: null,
      lastSpinTimestamp: 0,
      candidateUpdateStatus: 'NEXT_SPIN_READY',
    });
  });

  it('Matrix 1: Normal spin entry when NO Color Phase-2 validation run is active', async () => {
    const store = useRouletteStore.getState();
    expect(store.colorP2ValidationRun).toBeNull();

    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('14', 'manual');

    const state = useRouletteStore.getState();
    expect(state.toast?.type).not.toBe('error');
    expect(state.candidateUpdateStatus).not.toBe('UPDATE_FAILED');
    expect(state.spins.length).toBe(4);
    expect(state.spins[3].number).toBe('14');
    expect(state.colorP2ValidationRun).toBeNull();
  });

  it('Matrix 2: Normal spin entry when Color Phase-2 validation IS active', async () => {
    const store = useRouletteStore.getState();
    store.startColorP2ValidationRun();

    let state = useRouletteStore.getState();
    expect(state.colorP2ValidationRun).not.toBeNull();
    expect(state.colorP2ValidationRun?.status).toBe('ACTIVE');
    expect(state.colorP2ValidationRun?.totalOpportunities).toBe(0);
    // Pre-spin cycle for spin #1 was generated upon start
    expect(state.colorP2ValidationRun?.pendingCycle).not.toBeNull();
    expect(state.colorP2ValidationRun?.pendingCycle?.spinNumber).toBe(1);

    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('7', 'manual');

    state = useRouletteStore.getState();
    expect(state.toast?.type).not.toBe('error');
    expect(state.candidateUpdateStatus).not.toBe('UPDATE_FAILED');
    expect(state.colorP2ValidationRun?.totalOpportunities).toBe(1);
    expect(state.colorP2ValidationRun?.evaluations.length).toBe(1);
    expect(state.colorP2ValidationRun?.evaluations[0].actualPocket).toBe(7);
    expect(state.colorP2ValidationRun?.evaluations[0].spinNumber).toBe(1);

    // Upcoming cycle for validation spin #2 was automatically generated
    expect(state.colorP2ValidationRun?.pendingCycle).not.toBeNull();
    expect(state.colorP2ValidationRun?.pendingCycle?.spinNumber).toBe(2);
  });

  it('Matrix 3: Session with existing historical spins maintains isolated validation sequence numbers', async () => {
    const store = useRouletteStore.getState();
    // Simulate 20 historical spins
    const historicalSpins = Array.from({ length: 20 }, (_, i) => ({
      id: `hist_${i}`,
      sessionId: 'session_test',
      number: String((i % 36) + 1),
      timestamp: 1000 + i * 100,
      source: 'manual' as const,
    }));
    useRouletteStore.setState({ spins: historicalSpins });

    store.startColorP2ValidationRun();
    let state = useRouletteStore.getState();
    expect(state.colorP2ValidationRun?.startingHistoryLength).toBe(20);
    expect(state.colorP2ValidationRun?.totalOpportunities).toBe(0);
    expect(state.colorP2ValidationRun?.pendingCycle?.spinNumber).toBe(1);
    expect(state.colorP2ValidationRun?.pendingCycle?.targetHistoryIndex).toBe(21);

    // Spin 1 of validation (spin 21 of session)
    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('32', 'manual');

    state = useRouletteStore.getState();
    expect(state.toast?.type).not.toBe('error');
    expect(state.spins.length).toBe(21);
    expect(state.colorP2ValidationRun?.totalOpportunities).toBe(1);
    expect(state.colorP2ValidationRun?.evaluations[0].spinNumber).toBe(1);
    expect(state.colorP2ValidationRun?.evaluations[0].actualPocket).toBe(32);

    // Spin 2 of validation (spin 22 of session)
    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('15', 'manual');

    state = useRouletteStore.getState();
    expect(state.toast?.type).not.toBe('error');
    expect(state.spins.length).toBe(22);
    expect(state.colorP2ValidationRun?.totalOpportunities).toBe(2);
    expect(state.colorP2ValidationRun?.evaluations[1].spinNumber).toBe(2);
    expect(state.colorP2ValidationRun?.evaluations[1].actualPocket).toBe(15);
  });

  it('Matrix 4: Undo and replacement safety preserves and re-settles pre-spin cycle', async () => {
    const store = useRouletteStore.getState();
    store.startColorP2ValidationRun();

    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('26', 'manual'); // black pocket

    let state = useRouletteStore.getState();
    expect(state.colorP2ValidationRun?.evaluations.length).toBe(1);
    expect(state.colorP2ValidationRun?.evaluations[0].actualPocket).toBe(26);

    // Undo latest spin
    await store.undoLastSpin();

    state = useRouletteStore.getState();
    expect(state.colorP2ValidationRun?.evaluations.length).toBe(0);
    expect(state.colorP2ValidationRun?.totalOpportunities).toBe(0);
    // Pending cycle restored for spin 1
    expect(state.colorP2ValidationRun?.pendingCycle?.spinNumber).toBe(1);

    // Enter replacement spin
    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('3', 'manual'); // red pocket

    state = useRouletteStore.getState();
    expect(state.toast?.type).not.toBe('error');
    expect(state.colorP2ValidationRun?.evaluations.length).toBe(1);
    expect(state.colorP2ValidationRun?.evaluations[0].actualPocket).toBe(3);
    expect(state.colorP2ValidationRun?.evaluations[0].actualColor).toBe('RED');
  });

  it('Matrix 5: Zero pocket is settled correctly as MISS or NOT_EVALUATED per European rules', async () => {
    const store = useRouletteStore.getState();
    store.startColorP2ValidationRun();

    useRouletteStore.setState({ lastSpinTimestamp: 0 });
    await store.processConfirmedSpin('0', 'manual');

    const state = useRouletteStore.getState();
    expect(state.toast?.type).not.toBe('error');
    const evalRecord = state.colorP2ValidationRun?.evaluations[0];
    expect(evalRecord).toBeDefined();
    expect(evalRecord?.actualPocket).toBe(0);
    expect(evalRecord?.actualColor).toBe('ZERO');

    // For any competitor that predicted RED or BLACK, outcome on 0 must be MISS
    if (evalRecord?.phase1Prediction !== 'NO_SIGNAL') {
      expect(evalRecord?.phase1Result).toBe('MISS');
    } else {
      expect(evalRecord?.phase1Result).toBe('NOT_EVALUATED');
    }

    if (evalRecord?.baseline50Prediction !== 'NO_SIGNAL') {
      expect(evalRecord?.baseline50Result).toBe('MISS');
    } else {
      expect(evalRecord?.baseline50Result).toBe('NOT_EVALUATED');
    }

    if (evalRecord?.phase2Prediction !== 'NO_SIGNAL') {
      expect(evalRecord?.phase2Result).toBe('MISS');
    } else {
      expect(evalRecord?.phase2Result).toBe('NOT_EVALUATED');
    }
  });
});
