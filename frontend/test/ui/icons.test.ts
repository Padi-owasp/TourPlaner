import { describe, expect, it } from 'vitest';
import { LOGO_SVG, pinSvg } from '../../src/ui/icons';

describe('pinSvg', () => {
  it('draws the logo pin solid in the current text colour without a picture inside', () => {
    const svg = pinSvg();
    const logoPinPath = /<path d="([^"]+)"/.exec(LOGO_SVG)![1];

    expect(svg).toContain('fill="currentColor"');
    expect(svg).toContain(`d="${logoPinPath}"`);
    expect(svg).not.toMatch(/<circle|<polygon/);
  });
});

describe('icons', () => {
  it('take their colours from the palette instead of fixed values', async () => {
    const icons = await import('../../src/ui/icons');
    const markup = Object.values(icons).map((icon) => (typeof icon === 'function' ? icon() : icon));

    for (const svg of markup) {
      expect(svg).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    }
  });
});
