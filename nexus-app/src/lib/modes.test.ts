import { describe, expect, it } from 'vitest';
import { buildObjective, MODES } from './modes';

describe('buildObjective', () => {
  it('returns an empty string when the objective is blank', () => {
    expect(buildObjective('research', { objective: '   ' })).toBe('');
  });

  it('keeps command objectives unchanged apart from trimming', () => {
    expect(buildObjective('command', { objective: '  summarize leads  ' })).toBe('summarize leads');
  });

  it('turns research options into explicit instructions', () => {
    const text = buildObjective('research', {
      objective: 'Map the AI agency market',
      focus: 'Indonesia',
      depth: 'Deep dive',
    });
    expect(text).toContain('Map the AI agency market');
    expect(text).toContain('Must include: Indonesia.');
    expect(text).toContain('Depth: Deep dive.');
    expect(text).toContain('cite every claim');
  });

  it('omits empty optional fields', () => {
    const text = buildObjective('development', {
      objective: 'Fix the login redirect',
      repo: '',
      branch: ' ',
    });
    expect(text).not.toContain('Repository:');
    expect(text).not.toContain('Branch:');
  });

  it('exposes every workspace mode', () => {
    expect(Object.keys(MODES).sort()).toEqual(
      ['command', 'development', 'media', 'meeting', 'research'].sort()
    );
  });
});
