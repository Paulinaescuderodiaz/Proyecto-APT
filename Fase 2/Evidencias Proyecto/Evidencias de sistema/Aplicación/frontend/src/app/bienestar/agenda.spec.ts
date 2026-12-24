import { it, expect } from 'vitest';

import { dias, instante, local } from './agenda';
it('incluye febrero bisiesto', () => expect(dias('2028-02')).toHaveLength(29));
it('convierte invierno y verano de Santiago sin usar el huso del navegador', () => {
  expect(instante('2026-01-03T23:50')).toBe('2026-01-04T02:50:00.000Z');
  expect(instante('2026-07-03T12:00')).toBe('2026-07-03T16:00:00.000Z');
  expect(local('2026-01-04T02:50:00Z')).toBe('2026-01-03T23:50');
  expect(() => instante('2026-09-06T00:30')).toThrow();
});
