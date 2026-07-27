import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_URL = 'http://localhost:8080';
const TOKEN = 'token-simulado';
let listarVeiculos;
let obterVeiculo;
let criarVeiculo;
let atualizarVeiculo;
let deletarVeiculo;

function comSessao() {
  localStorage.setItem(
    'unicar.session',
    JSON.stringify({ token: TOKEN, usuario: { nome: 'Fulano' } }),
  );
}

// Resposta fake no formato mínimo que o vehicleService consome (ok, status, json()).
function respostaJson(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body };
}

// Resposta não-ok cujo corpo NÃO é JSON parseável (json() rejeita).
function respostaSemJson({ status = 500 } = {}) {
  return {
    ok: false,
    status,
    json: async () => {
      throw new SyntaxError('Unexpected end of JSON input');
    },
  };
}

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn());
  vi.stubEnv('VITE_API_URL', BASE_URL);

  ({
    listarVeiculos,
    obterVeiculo,
    criarVeiculo,
    atualizarVeiculo,
    deletarVeiculo,
  } = await import('./vehicleService.js'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('autenticação', () => {
  it('rejeita sem sessão e não chama fetch', async () => {
    await expect(listarVeiculos()).rejects.toThrow('Usuário não autenticado.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejeita quando a sessão não tem token', async () => {
    localStorage.setItem('unicar.session', JSON.stringify({ usuario: {} }));

    await expect(listarVeiculos()).rejects.toThrow('Usuário não autenticado.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejeita quando a sessão é um JSON corrompido', async () => {
    localStorage.setItem('unicar.session', '{ não é json');

    await expect(listarVeiculos()).rejects.toThrow('Usuário não autenticado.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('envia Authorization: Bearer <token> em todas as funções', async () => {
    comSessao();
    fetch.mockResolvedValue(respostaJson([]));

    const chamadas = [
      () => listarVeiculos(),
      () => obterVeiculo(1),
      () => criarVeiculo({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' }),
      () => atualizarVeiculo(1, { modelo: 'Onix', placa: 'ABC1D23', cor: 'Preto' }),
      () => deletarVeiculo(1),
    ];

    for (const chamada of chamadas) {
      fetch.mockClear();
      await chamada();
      const [, options] = fetch.mock.calls[0];
      expect(options.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    }
  });
});

describe('requests', () => {
  beforeEach(() => {
    comSessao();
  });

  it('listarVeiculos faz GET /veiculos e retorna o array', async () => {
    const veiculos = [{ id: 1, modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' }];
    fetch.mockResolvedValue(respostaJson(veiculos));

    const resultado = await listarVeiculos();

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/veiculos`);
    expect(options.method).toBe('GET');
    expect(options.body).toBeUndefined();
    expect(options.headers['Content-Type']).toBeUndefined();
    expect(resultado).toEqual(veiculos);
  });

  it('obterVeiculo faz GET /veiculos/{id} e retorna o objeto', async () => {
    const veiculo = { id: 7, modelo: 'HB20', placa: 'XYZ9A87', cor: 'Branco' };
    fetch.mockResolvedValue(respostaJson(veiculo));

    const resultado = await obterVeiculo(7);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/veiculos/7`);
    expect(options.method).toBe('GET');
    expect(options.body).toBeUndefined();
    expect(resultado).toEqual(veiculo);
  });

  it('criarVeiculo faz POST com Content-Type e body JSON, enviando tipoVeiculo', async () => {
    const dados = { modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata', tipo: 'carro' };
    fetch.mockResolvedValue(
      respostaJson(
        { id: 1, modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata', tipoVeiculo: 'CARRO' },
        { status: 201 },
      ),
    );

    const resultado = await criarVeiculo(dados);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/veiculos`);
    expect(options.method).toBe('POST');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({
      modelo: 'Onix',
      placa: 'ABC1D23',
      cor: 'Prata',
      tipoVeiculo: 'CARRO',
    });
    expect(resultado).toEqual({ id: 1, ...dados });
  });

  it('atualizarVeiculo faz PUT /veiculos/{id} com body JSON, enviando tipoVeiculo', async () => {
    const dados = { modelo: 'Onix Plus', placa: 'ABC1D23', cor: 'Preto', tipo: 'moto' };
    fetch.mockResolvedValue(
      respostaJson({
        id: 1,
        modelo: 'Onix Plus',
        placa: 'ABC1D23',
        cor: 'Preto',
        tipoVeiculo: 'MOTO',
      }),
    );

    const resultado = await atualizarVeiculo(1, dados);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/veiculos/1`);
    expect(options.method).toBe('PUT');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({
      modelo: 'Onix Plus',
      placa: 'ABC1D23',
      cor: 'Preto',
      tipoVeiculo: 'MOTO',
    });
    expect(resultado).toEqual({ id: 1, ...dados });
  });

  it('deletarVeiculo faz DELETE /veiculos/{id} e não parseia o corpo (204)', async () => {
    const resposta = {
      ok: true,
      status: 204,
      json: vi.fn(),
    };
    fetch.mockResolvedValue(resposta);

    const resultado = await deletarVeiculo(1);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/veiculos/1`);
    expect(options.method).toBe('DELETE');
    expect(options.body).toBeUndefined();
    expect(resposta.json).not.toHaveBeenCalled();
    expect(resultado).toBeUndefined();
  });
});

describe('tratamento de erro', () => {
  beforeEach(() => {
    comSessao();
  });

  it('mapeia 400 {message} para a mensagem da API', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Placa já cadastrada' }, { ok: false, status: 400 }),
    );

    await expect(
      criarVeiculo({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' }),
    ).rejects.toThrow('Placa já cadastrada');
  });

  it('mapeia 403 {message} para a mensagem da API', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Acesso negado' }, { ok: false, status: 403 }),
    );

    await expect(obterVeiculo(1)).rejects.toThrow('Acesso negado');
  });

  it('mapeia 404 {message} para a mensagem da API', async () => {
    fetch.mockResolvedValue(
      respostaJson(
        { message: 'Veículo não encontrado' },
        { ok: false, status: 404 },
      ),
    );

    await expect(obterVeiculo(99)).rejects.toThrow('Veículo não encontrado');
  });

  it('usa mensagem padrão quando o corpo de erro não é JSON', async () => {
    fetch.mockResolvedValue(respostaSemJson({ status: 500 }));

    await expect(listarVeiculos()).rejects.toThrow(
      'Não foi possível carregar os veículos.',
    );
  });

  it('usa mensagem padrão quando o corpo é JSON mas sem campo message', async () => {
    fetch.mockResolvedValue(respostaJson({ erro: 'algo' }, { ok: false, status: 500 }));

    await expect(listarVeiculos()).rejects.toThrow(
      'Não foi possível carregar os veículos.',
    );
  });

  it('cada função tem sua mensagem padrão de erro sem JSON', async () => {
    const casos = [
      ['Não foi possível carregar o veículo.', () => obterVeiculo(1)],
      [
        'Não foi possível cadastrar o veículo.',
        () => criarVeiculo({ modelo: 'A', placa: 'ABC1D23', cor: 'Preto' }),
      ],
      [
        'Não foi possível atualizar o veículo.',
        () => atualizarVeiculo(1, { modelo: 'A', placa: 'ABC1D23', cor: 'Preto' }),
      ],
      ['Não foi possível remover o veículo.', () => deletarVeiculo(1)],
    ];

    for (const [mensagem, chamada] of casos) {
      fetch.mockReset();
      fetch.mockResolvedValue(respostaSemJson({ status: 400 }));
      await expect(chamada()).rejects.toThrow(mensagem);
    }
  });

  it('traduz falha de conexão no listar', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(listarVeiculos()).rejects.toThrow(
      'Não foi possível conectar ao servidor. Tente novamente.',
    );
  });

  it('traduz falha de conexão no criar', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      criarVeiculo({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' }),
    ).rejects.toThrow('Não foi possível conectar ao servidor. Tente novamente.');
  });
});

describe('formatos alternativos de resposta em listarVeiculos', () => {
  beforeEach(() => comSessao());

  it('aceita resposta paginada ({ content: [...] })', async () => {
    fetch.mockResolvedValue(respostaJson({ content: [{ id: 1, tipoVeiculo: 'CARRO' }] }));

    await expect(listarVeiculos()).resolves.toEqual([{ id: 1, tipo: 'carro' }]);
  });

  it('aceita resposta agrupada ({ veiculos: [...] })', async () => {
    fetch.mockResolvedValue(respostaJson({ veiculos: [{ id: 2, tipoVeiculo: 'MOTO' }] }));

    await expect(listarVeiculos()).resolves.toEqual([{ id: 2, tipo: 'moto' }]);
  });

  it('rejeita formato de resposta desconhecido', async () => {
    fetch.mockResolvedValue(respostaJson({ algoInesperado: true }));

    await expect(listarVeiculos()).rejects.toThrow(
      'A resposta de veículos veio em um formato inesperado.',
    );
  });
});

describe('modo mock (VITE_ENABLE_MOCKS=true)', () => {
  beforeEach(() => {
    vi.stubEnv('MODE', 'test');
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');
  });

  it('lista, cadastra, atualiza e remove sem nenhuma chamada de rede', async () => {
    await expect(listarVeiculos()).resolves.toEqual([]);

    const criado = await criarVeiculo({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata', tipo: 'carro' });
    expect(criado).toMatchObject({ modelo: 'Onix', placa: 'ABC1D23' });

    await expect(listarVeiculos()).resolves.toEqual([criado]);
    await expect(obterVeiculo(criado.id)).resolves.toEqual(criado);

    const atualizado = await atualizarVeiculo(criado.id, {
      modelo: 'Onix Plus', placa: 'ABC1D23', cor: 'Preto', tipo: 'carro',
    });
    expect(atualizado.modelo).toBe('Onix Plus');

    await deletarVeiculo(criado.id);
    await expect(listarVeiculos()).resolves.toEqual([]);

    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejeita cadastrar com placa já usada', async () => {
    await criarVeiculo({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata', tipo: 'carro' });

    await expect(
      criarVeiculo({ modelo: 'HB20', placa: 'ABC1D23', cor: 'Branco', tipo: 'carro' }),
    ).rejects.toThrow('Placa já cadastrada');
  });

  it('rejeita atualizar/buscar/remover um id inexistente', async () => {
    await expect(obterVeiculo(999)).rejects.toThrow('Veículo não encontrado.');
    await expect(
      atualizarVeiculo(999, { modelo: 'A', placa: 'ABC1D23', cor: 'Preto', tipo: 'carro' }),
    ).rejects.toThrow('Veículo não encontrado.');
    await expect(deletarVeiculo(999)).rejects.toThrow('Veículo não encontrado.');
  });

  it('rejeita atualizar para a placa de outro veículo já cadastrado', async () => {
    await criarVeiculo({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata', tipo: 'carro' });
    const segundo = await criarVeiculo({ modelo: 'HB20', placa: 'XYZ9A87', cor: 'Branco', tipo: 'carro' });

    await expect(
      atualizarVeiculo(segundo.id, { modelo: 'HB20', placa: 'ABC1D23', cor: 'Branco', tipo: 'carro' }),
    ).rejects.toThrow('Placa já cadastrada');
  });

  it('reseta os dados salvos quando a versão do cache mudou', async () => {
    localStorage.setItem('unicar.mock.veiculos.version', 'versao-antiga');
    localStorage.setItem('unicar.mock.veiculos', JSON.stringify([{ id: 1, modelo: 'Fantasma' }]));

    await expect(listarVeiculos()).resolves.toEqual([]);
  });

  it('reseta os dados salvos quando o JSON local está corrompido', async () => {
    localStorage.setItem('unicar.mock.veiculos.version', 'com-tipo-v2');
    localStorage.setItem('unicar.mock.veiculos', '{ não é json');

    await expect(listarVeiculos()).resolves.toEqual([]);
  });
});
