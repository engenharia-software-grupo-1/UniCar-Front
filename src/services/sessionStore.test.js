import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  SESSION_KEY,
  clearSession,
  migrateLegacySession,
  readStoredSession,
  saveSession,
} from './sessionStore.js';

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('readStoredSession', () => {
  it('lê a sessão do sessionStorage quando presente', () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'abc' }));

    expect(readStoredSession()).toEqual({ token: 'abc' });
  });

  it('cai para o localStorage quando o sessionStorage está vazio', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'legado' }));

    expect(readStoredSession()).toEqual({ token: 'legado' });
  });

  it('retorna null quando não há sessão em nenhum dos dois storages', () => {
    expect(readStoredSession()).toBeNull();
  });

  it('retorna null quando o conteúdo salvo não é um JSON válido', () => {
    sessionStorage.setItem(SESSION_KEY, '{json-invalido');

    expect(readStoredSession()).toBeNull();
  });
});

describe('saveSession', () => {
  it('grava a sessão no sessionStorage e remove qualquer versão legada do localStorage', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'legado' }));

    saveSession({ token: 'novo' });

    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY))).toEqual({ token: 'novo' });
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe('clearSession', () => {
  it('remove a sessão de ambos os storages', () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'x' }));
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'x' }));

    clearSession();

    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe('migrateLegacySession', () => {
  it('migra para o sessionStorage quando só existe sessão legada no localStorage', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'legado' }));

    migrateLegacySession({ token: 'migrado' });

    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY))).toEqual({ token: 'migrado' });
  });

  it('não migra quando já existe sessão no sessionStorage', () => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'atual' }));
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'legado' }));

    migrateLegacySession({ token: 'nao-deveria-substituir' });

    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY))).toEqual({ token: 'atual' });
  });

  it('não migra quando não existe sessão legada no localStorage', () => {
    migrateLegacySession({ token: 'nao-deveria-salvar' });

    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });
});
