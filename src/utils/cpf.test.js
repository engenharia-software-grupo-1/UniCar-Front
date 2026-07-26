import { describe, expect, it } from 'vitest';
import { mascararCpf } from './cpf.js';

describe('mascararCpf', () => {
  it('oculta os nove primeiros dígitos de um CPF formatado', () => {
    expect(mascararCpf('123.456.789-01')).toBe('***.***.***-01');
  });

  it('oculta um CPF sem formatação', () => {
    expect(mascararCpf('12345678901')).toBe('***.***.***-01');
  });

  it('preserva a indicação de dado ausente', () => {
    expect(mascararCpf('Não informado')).toBe('Não informado');
  });

  it('não exibe valores inesperados como CPF', () => {
    expect(mascararCpf('123')).toBe('CPF protegido');
  });
});
