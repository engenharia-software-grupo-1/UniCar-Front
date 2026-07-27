import { describe, expect, it } from 'vitest';
import { formatarData, formatarHorario } from './datas.js';

describe('formatarData', () => {
  it('formata dia/mês com zero à esquerda', () => {
    expect(formatarData('2026-03-05T10:00:00')).toBe('05/03');
  });

  it('não preenche zero quando dia e mês já têm 2 dígitos', () => {
    expect(formatarData('2026-11-25T10:00:00')).toBe('25/11');
  });

  it('retorna travessão para valor ausente', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData(undefined)).toBe('—');
    expect(formatarData('')).toBe('—');
  });

  it('retorna travessão para uma data inválida', () => {
    expect(formatarData('não é uma data')).toBe('—');
  });
});

describe('formatarHorario', () => {
  it('formata hora:minuto com zero à esquerda', () => {
    expect(formatarHorario('2026-03-05T07:05:00')).toBe('07:05');
  });

  it('não preenche zero quando hora e minuto já têm 2 dígitos', () => {
    expect(formatarHorario('2026-03-05T14:30:00')).toBe('14:30');
  });

  it('retorna travessão para valor ausente', () => {
    expect(formatarHorario(null)).toBe('—');
    expect(formatarHorario(undefined)).toBe('—');
    expect(formatarHorario('')).toBe('—');
  });

  it('retorna travessão para uma data inválida', () => {
    expect(formatarHorario('não é uma data')).toBe('—');
  });
});
