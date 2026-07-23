import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_URL = 'http://localhost:8080';
const ORIGEM = { latitude: -7.23056, longitude: -35.88111 };
const DESTINO = { latitude: -7.21715, longitude: -35.9098 };

let registrarInteresse;
let listarInteresses;
let removerInteresse;

// O api.js lê response.headers.get('content-type') antes do json().
function respostaJson(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  };
}

function respostaSemCorpo({ status = 204 } = {}) {
  return {
    ok: true,
    status,
    headers: { get: () => null },
    json: async () => {
      throw new Error('sem corpo');
    },
  };
}

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn());
  vi.stubEnv('VITE_API_URL', BASE_URL);
  vi.stubEnv('VITE_ENABLE_MOCKS', 'false');

  ({ registrarInteresse, listarInteresses, removerInteresse } = await import(
    './interesseService.js'
  ));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('registrarInteresse — caminho de rede', () => {
  it('faz POST /interesses-trajeto com origem e destino no corpo', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 7, origem: 'Centro', destino: 'UFCG' }));

    const resultado = await registrarInteresse({ origem: ORIGEM, destino: DESTINO });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/interesses-trajeto`);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ origem: ORIGEM, destino: DESTINO });
    expect(resultado).toEqual({ id: 7, origem: 'Centro', destino: 'UFCG' });
  });

  it('propaga o erro da API', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Interesse duplicado.' }, { ok: false, status: 409 }),
    );

    await expect(
      registrarInteresse({ origem: ORIGEM, destino: DESTINO }),
    ).rejects.toThrow('Interesse duplicado.');
  });

  it('traduz falha de conexão', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      registrarInteresse({ origem: ORIGEM, destino: DESTINO }),
    ).rejects.toThrow('Não foi possível conectar ao servidor. Tente novamente.');
  });
});

describe('listarInteresses — caminho de rede', () => {
  it('faz GET /interesses-trajeto e devolve o array', async () => {
    const lista = [{ id: 1 }, { id: 2 }];
    fetch.mockResolvedValue(respostaJson(lista));

    const resultado = await listarInteresses();

    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/interesses-trajeto`);
    expect(fetch.mock.calls[0][1]?.method ?? 'GET').toBe('GET');
    expect(resultado).toEqual(lista);
  });

  it('converte as coordenadas do backend em endereços legíveis', async () => {
    fetch
      .mockResolvedValueOnce(respostaJson([{ id: 1, origem: ORIGEM, destino: DESTINO }]))
      .mockResolvedValueOnce(respostaJson({ display_name: 'Rua da Origem, Campina Grande, Paraíba' }))
      .mockResolvedValueOnce(respostaJson({ display_name: 'Rua do Destino, Campina Grande, Paraíba' }));

    await expect(listarInteresses()).resolves.toEqual([{
      id: 1,
      origem: 'Rua da Origem, Campina Grande, Paraíba',
      destino: 'Rua do Destino, Campina Grande, Paraíba',
    }]);
  });

  it('desembrulha o envelope paginado (.content)', async () => {
    fetch.mockResolvedValue(respostaJson({ content: [{ id: 3 }] }));

    expect(await listarInteresses()).toEqual([{ id: 3 }]);
  });

  it('desembrulha .items', async () => {
    fetch.mockResolvedValue(respostaJson({ items: [{ id: 4 }] }));

    expect(await listarInteresses()).toEqual([{ id: 4 }]);
  });

  it('devolve [] quando a resposta não tem lista reconhecível', async () => {
    fetch.mockResolvedValue(respostaJson({ total: 0 }));

    expect(await listarInteresses()).toEqual([]);
  });

  it('propaga o erro da API', async () => {
    fetch.mockResolvedValue(respostaJson(null, { ok: false, status: 500 }));

    await expect(listarInteresses()).rejects.toThrow();
  });
});

describe('removerInteresse — caminho de rede', () => {
  it('faz DELETE /interesses-trajeto/{id}', async () => {
    fetch.mockResolvedValue(respostaSemCorpo());

    await removerInteresse(42);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/interesses-trajeto/42`);
    expect(options.method).toBe('DELETE');
  });

  it('propaga o erro da API', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Não encontrado.' }, { ok: false, status: 404 }),
    );

    await expect(removerInteresse(42)).rejects.toThrow('Não encontrado.');
  });
});

// Nota: este service não tem modo mock local (sem shouldUseLocalDataMocks()
// nem localStorage) — sempre bate na rede. Um describe.skip aqui descrevia um
// modo mock que nunca existiu no código atual; removido em favor dos testes
// reais abaixo, que cobrem os validadores/normalizadores internos.

describe('normalizarCoordenada (via registrarInteresse) — valor limite', () => {
  it('rejeita quando a origem não tem latitude/longitude numéricas, sem chamar a rede', async () => {
    await expect(
      registrarInteresse({ origem: {}, destino: DESTINO }),
    ).rejects.toThrow('Selecione uma origem e um destino vÃ¡lidos antes de criar o alerta.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejeita quando o destino é undefined', async () => {
    await expect(
      registrarInteresse({ origem: ORIGEM, destino: undefined }),
    ).rejects.toThrow('Selecione uma origem e um destino vÃ¡lidos antes de criar o alerta.');
  });
});

describe('descreverCoordenada (via listarInteresses) — todas as formas de entrada', () => {
  it('mantém a string quando origem/destino já vêm como texto', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 1, origem: 'Centro', destino: 'UFCG' }]));

    await expect(listarInteresses()).resolves.toEqual([
      { id: 1, origem: 'Centro', destino: 'UFCG' },
    ]);
  });

  it('usa .descricao quando o objeto já traz uma descrição pronta', async () => {
    fetch.mockResolvedValue(
      respostaJson([{ id: 1, origem: { descricao: 'Bodocongó' }, destino: { descricao: 'UFCG' } }]),
    );

    await expect(listarInteresses()).resolves.toEqual([
      { id: 1, origem: 'Bodocongó', destino: 'UFCG' },
    ]);
  });

  it('devolve "" quando não há coordenadas válidas nem descrição', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 1, origem: {}, destino: {} }]));

    await expect(listarInteresses()).resolves.toEqual([{ id: 1, origem: '', destino: '' }]);
  });

  it('usa "Localização selecionada" quando o reverse geocoding não acha nada', async () => {
    fetch
      .mockResolvedValueOnce(respostaJson([{ id: 1, origem: ORIGEM, destino: DESTINO }]))
      .mockResolvedValueOnce(respostaJson({}))
      .mockResolvedValueOnce(respostaJson({}));

    await expect(listarInteresses()).resolves.toEqual([
      { id: 1, origem: 'Localização selecionada', destino: 'Localização selecionada' },
    ]);
  });

  it('preserva um item sem os campos origem/destino', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 1, horario: '08:00' }]));

    await expect(listarInteresses()).resolves.toEqual([{ id: 1, horario: '08:00' }]);
  });
});
