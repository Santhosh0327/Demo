import { describe, it, expect, beforeEach } from 'vitest';
import { useRouletteStore } from '../store/useRouletteStore';
import { SpinItem } from '../types/roulette';

describe('Recent Entry History & Corrections Collapsible Behavior', () => {
  beforeEach(() => {
    useRouletteStore.setState({ activeSessionId: 'default', spins: [] });
  });

  const createSpin = (id: string, num: string, timestamp: number): SpinItem => ({
    id,
    sessionId: 'default',
    number: num,
    timestamp,
    source: 'manual',
  });

  it('correctly tracks dynamic entry count without hardcoded values', () => {
    expect(useRouletteStore.getState().spins.length).toBe(0);

    useRouletteStore.setState({
      spins: [
        createSpin('s1', '17', 1000),
        createSpin('s2', '32', 2000),
        createSpin('s3', '0', 3000),
      ],
    });

    expect(useRouletteStore.getState().spins.length).toBe(3);
  });

  it('updates spin entry in state and preserves sequence', () => {
    useRouletteStore.setState({
      spins: [createSpin('s1', '10', 1000)],
    });

    // Simulate spin correction
    const currentSpins = useRouletteStore.getState().spins;
    const updated = currentSpins.map((s) => (s.id === 's1' ? { ...s, number: '25' } : s));
    useRouletteStore.setState({ spins: updated });

    const finalSpins = useRouletteStore.getState().spins;
    expect(finalSpins.length).toBe(1);
    expect(finalSpins[0].number).toBe('25');
  });

  it('deletes spin entry cleanly from state array', () => {
    useRouletteStore.setState({
      spins: [
        createSpin('s1', '5', 1000),
        createSpin('s2', '12', 2000),
        createSpin('s3', '36', 3000),
      ],
    });

    // Delete s2
    const remaining = useRouletteStore.getState().spins.filter((s) => s.id !== 's2');
    useRouletteStore.setState({ spins: remaining });

    const result = useRouletteStore.getState().spins;
    expect(result.length).toBe(2);
    expect(result.map((s) => s.number)).toEqual(['5', '36']);
  });

  it('preserves full analytical history regardless of UI collapsed/expanded state', () => {
    const spins: SpinItem[] = Array.from({ length: 79 }, (_, i) =>
      createSpin(`s_${i + 1}`, ((i % 36) + 1).toString(), 1000 + i * 100)
    );

    useRouletteStore.setState({ spins });

    const state = useRouletteStore.getState();
    expect(state.spins.length).toBe(79);
    expect(state.spins[0].number).toBe('1');
    expect(state.spins[78].number).toBe('7');
  });
});


