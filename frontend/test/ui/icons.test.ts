import { describe, expect, it } from 'vitest';
import { LOGO_SVG, pinSvg } from '../../src/ui/icons';

describe('pinSvg', () => {
  it('draws the logo pin solid in the given colour without a picture inside', () => {
    const svg = pinSvg('#e07a2f');
    const logoPinPath = /<path d="([^"]+)"/.exec(LOGO_SVG)![1];

    expect(svg).toContain('fill="#e07a2f"');
    expect(svg).toContain(`d="${logoPinPath}"`);
    expect(svg).not.toMatch(/<circle|<polygon/);
  });
});
