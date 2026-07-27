import { afterEach, describe, expect, it, vi } from 'vitest';

// IS_JSDOM/API_BASE_URL são calculados uma única vez na carga do módulo, a
// partir de import.meta.env/navigator — precisam de reimport a cada teste
// para refletir um novo valor de env.
async function importarConfig() {
  vi.resetModules();
  return import('./apiConfig.js');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('API_BASE_URL', () => {
  it('sob jsdom (ambiente de teste), usa VITE_API_URL quando definido', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.unicar.test');

    const { API_BASE_URL } = await importarConfig();

    expect(API_BASE_URL).toBe('https://api.unicar.test');
  });

  it('sob jsdom (ambiente de teste), cai para string vazia quando VITE_API_URL não está definido', async () => {
    vi.stubEnv('VITE_API_URL', '');

    const { API_BASE_URL } = await importarConfig();

    expect(API_BASE_URL).toBe('');
  });
});

describe('shouldUseMocks / shouldUseLocalDataMocks', () => {
  it('é true quando VITE_ENABLE_MOCKS=true em modo test', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { shouldUseMocks, shouldUseLocalDataMocks } = await importarConfig();

    expect(shouldUseMocks()).toBe(true);
    expect(shouldUseLocalDataMocks()).toBe(true);
  });

  it('é false quando VITE_ENABLE_MOCKS não é "true"', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'false');

    const { shouldUseMocks, shouldUseLocalDataMocks } = await importarConfig();

    expect(shouldUseMocks()).toBe(false);
    expect(shouldUseLocalDataMocks()).toBe(false);
  });
});

describe('shouldUseDevelopmentFallbacks', () => {
  it('é sempre false', async () => {
    const { shouldUseDevelopmentFallbacks } = await importarConfig();

    expect(shouldUseDevelopmentFallbacks()).toBe(false);
  });
});
