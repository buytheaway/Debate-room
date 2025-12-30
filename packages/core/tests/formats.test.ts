import { describe, expect, it } from 'vitest';
import { determineNextSpeaker, getPhaseForTurn } from '../src/formats';

describe('formats', () => {
  it('cycles speakers in order', () => {
    const speakers = ['atheist', 'muslim', 'christian'] as const;
    expect(determineNextSpeaker([...speakers], 0)).toBe('atheist');
    expect(determineNextSpeaker([...speakers], 1)).toBe('muslim');
    expect(determineNextSpeaker([...speakers], 2)).toBe('christian');
    expect(determineNextSpeaker([...speakers], 3)).toBe('atheist');
  });

  it('resolves oxford phases', () => {
    expect(getPhaseForTurn('oxford', 0).id).toBe('opening');
    expect(getPhaseForTurn('oxford', 4).id).toBe('cross');
    expect(getPhaseForTurn('oxford', 7).id).toBe('rebuttal');
    expect(getPhaseForTurn('oxford', 10).id).toBe('closing');
  });
});
