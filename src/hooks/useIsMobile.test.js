import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useIsMobile } from './useIsMobile.js';

function stubMatchMedia(largura) {
  const listeners = new Set();

  window.innerWidth = largura;
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: largura < 768,
    media: query,
    addEventListener: (_evento, callback) => listeners.add(callback),
    removeEventListener: (_evento, callback) => listeners.delete(callback),
  }));

  return {
    dispararMudanca(novaLargura) {
      window.innerWidth = novaLargura;
      listeners.forEach((callback) => callback());
    },
    listeners,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useIsMobile', () => {
  it('retorna false no limite inferior válido (768px, largura de desktop)', () => {
    stubMatchMedia(768);

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(false);
  });

  it('retorna true um pixel abaixo do breakpoint (767px)', () => {
    stubMatchMedia(767);

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(true);
  });

  it('atualiza quando a media query muda de desktop para mobile', () => {
    const { dispararMudanca } = stubMatchMedia(1024);

    const { result } = renderHook(() => useIsMobile());

    expect(result.current).toBe(false);

    act(() => {
      dispararMudanca(500);
    });

    expect(result.current).toBe(true);
  });

  it('remove o listener da media query ao desmontar', () => {
    const { listeners } = stubMatchMedia(1024);

    const { unmount } = renderHook(() => useIsMobile());

    expect(listeners.size).toBe(1);

    unmount();

    expect(listeners.size).toBe(0);
  });
});
