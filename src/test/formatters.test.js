import { describe, expect, it } from 'vitest';
import {
  buildOptionSignature,
  computeDiscountPercent,
  formatBpsToPercent,
  formatPaiseToINR,
  paiseToRupeeInput,
  parseRupeesToPaise,
  slugify,
} from '../lib/formatters';

describe('Money and formatting utilities', () => {
  it('parses INR rupee strings to exact integer paise without floating-point error', () => {
    expect(parseRupeesToPaise('1499')).toBe(149900);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('0.05')).toBe(5);
    expect(parseRupeesToPaise('1250.5')).toBe(125050);
    expect(Number.isNaN(parseRupeesToPaise('-10'))).toBe(true);
    expect(Number.isNaN(parseRupeesToPaise('12.345'))).toBe(true);
    expect(parseRupeesToPaise('')).toBeNull();
  });

  it('converts paise back to rupee input and formatted INR', () => {
    expect(paiseToRupeeInput(149900)).toBe('1499');
    expect(paiseToRupeeInput(149950)).toBe('1499.50');
    expect(formatPaiseToINR(149900)).toContain('1,499.00');
    expect(formatPaiseToINR(null)).toBe('—');
  });

  it('computes discount percentages accurately', () => {
    expect(computeDiscountPercent(100000, 75000)).toBe(25);
    expect(computeDiscountPercent(100000, 100000)).toBe(0);
    expect(computeDiscountPercent(0, 0)).toBe(0);
  });

  it('builds canonical option signatures regardless of input order or casing', () => {
    const sigA = buildOptionSignature([
      { optionCode: 'Size', value: ' Medium ' },
      { optionCode: 'Color', value: 'Ivory' },
    ]);
    const sigB = buildOptionSignature([
      { optionCode: 'color', value: 'ivory' },
      { optionCode: 'size', value: 'medium' },
    ]);
    expect(sigA).toBe('color:ivory|size:medium');
    expect(sigA).toBe(sigB);
  });

  it('slugifies titles and formats basis points', () => {
    expect(slugify('Ceramic Decorative Vases & Bowls!')).toBe('ceramic-decorative-vases-bowls');
    expect(formatBpsToPercent(900)).toBe('9.00%');
    expect(formatBpsToPercent(null)).toBe('Unconfigured');
  });
});
