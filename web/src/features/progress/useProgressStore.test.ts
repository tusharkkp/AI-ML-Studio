import { describe, it, expect, beforeEach } from 'vitest';
import { useProgressStore } from './useProgressStore';

describe('useProgressStore', () => {
  beforeEach(() => {
    useProgressStore.getState().resetProgress();
  });

  it('marks concept as read', () => {
    useProgressStore.getState().markRead('u2-bfs');
    const p = useProgressStore.getState().getConceptProgress('u2-bfs');
    expect(p?.read).toBe(true);
    expect(p?.labCompleted).toBe(false);
  });

  it('records lab completion and quiz scores', () => {
    useProgressStore.getState().markLabCompleted('u2-bfs');
    useProgressStore.getState().recordQuizScore('u2-bfs', 100);

    const p = useProgressStore.getState().getConceptProgress('u2-bfs');
    expect(p?.labCompleted).toBe(true);
    expect(p?.quizScore).toBe(100);
    expect(p?.quizPassed).toBe(true);
  });

  it('handles corrupted JSON import gracefully', () => {
    const success = useProgressStore.getState().importProgressJSON('invalid json {{{');
    expect(success).toBe(false);
  });

  it('rejects null, arrays, unsupported versions, and malformed progress records', () => {
    const initial = useProgressStore.getState().concepts;
    const invalidImports = [
      JSON.stringify({ version: 1, concepts: null }),
      JSON.stringify({ version: 1, concepts: [] }),
      JSON.stringify({ version: 2, concepts: {} }),
      JSON.stringify({
        version: 1,
        concepts: {
          'u2-bfs': {
            conceptId: 'u2-bfs',
            read: 'yes',
          },
        },
      }),
      JSON.stringify({
        version: 1,
        concepts: {
          'u2-bfs': {
            conceptId: 'u2-bfs',
            read: true,
            labCompleted: false,
            quizScore: 120,
            quizPassed: true,
            lastVisited: '2026-01-01T00:00:00.000Z',
          },
        },
      }),
    ];

    invalidImports.forEach((payload) => {
      expect(useProgressStore.getState().importProgressJSON(payload)).toBe(false);
    });
    expect(useProgressStore.getState().concepts).toBe(initial);
  });

  it('exports and imports valid JSON correctly', () => {
    useProgressStore.getState().markRead('u1-agents');
    const exported = useProgressStore.getState().exportProgressJSON();

    useProgressStore.getState().resetProgress();
    expect(useProgressStore.getState().getConceptProgress('u1-agents')).toBeUndefined();

    const success = useProgressStore.getState().importProgressJSON(exported);
    expect(success).toBe(true);
    expect(useProgressStore.getState().getConceptProgress('u1-agents')?.read).toBe(true);
  });
});
