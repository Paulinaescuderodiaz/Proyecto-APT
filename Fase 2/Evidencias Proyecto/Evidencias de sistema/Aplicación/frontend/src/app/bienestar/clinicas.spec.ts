import { it, expect } from 'vitest';

import { filtro } from './clinicas';
it('codifica nombres y comunas con tildes sin alterar los filtros', () => {
  const params = new URLSearchParams(filtro(' Uno & Dos ', ' Viña del Mar '));
  expect(params.get('comuna')).toBe('Viña del Mar');
  expect(params.get('q')).toBe('Uno & Dos');
});
