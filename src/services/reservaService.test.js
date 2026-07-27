import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_URL = 'http://localhost:8080';
const TOKEN = 'token-simulado';

function respostaJson(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    headers: {
      get: (chave) =>
        chave.toLowerCase() === 'content-type' ? 'application/json' : null,
    },
    json: async () => body,
  };
}

// Formato do contrato US10: a carona vem com origem/destino em texto e SEM
// dataHoraSaida.
const ENVIADAS = [
  {
    id: 50,
    carona: { id: 10, origem: 'Bodocongó', destino: 'UFCG' },
    status: 'ACEITA',
    quantidadePassageiros: 2,
    valorContribuicao: 8,
  },
  {
    id: 51,
    carona: { id: 11, origem: 'Catolé', destino: 'UFCG' },
    status: 'PENDENTE',
    quantidadePassageiros: 1,
    valorContribuicao: 6,
  },
  {
    id: 52,
    carona: { id: 12, origem: 'Centenário', destino: 'UFCG' },
    status: 'RECUSADA',
    quantidadePassageiros: 1,
    valorContribuicao: 4,
  },
];

async function importarService() {
  vi.resetModules();
  return import('./reservaService.js');
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    'unicar.session',
    JSON.stringify({ token: TOKEN, usuario: { nome: 'Passageira' } }),
  );
  vi.stubGlobal('fetch', vi.fn());
  vi.stubEnv('VITE_API_URL', BASE_URL);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('listarReservasEnviadas', () => {
  it('busca /reservas/enviadas autenticado e normaliza a resposta', async () => {
    fetch.mockResolvedValue(respostaJson(ENVIADAS));

    const { listarReservasEnviadas } = await importarService();
    const reservas = await listarReservasEnviadas();

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/reservas/enviadas`);
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);

    expect(reservas[0]).toEqual({
      id: 50,
      status: 'ACEITA',
      quantidadePassageiros: 2,
      valorContribuicao: 8,
      dataViagem: '',
      motorista: {
        id: '',
        nome: '',
        fotoPerfil: '',
        avaliacao: null,
      },
      carona: {
        id: 10,
        origem: 'Bodocongó',
        destino: 'UFCG',
        pontoEncontro: '',
        origemCoordenadas: null,
        destinoCoordenadas: null,
      },
    });
  });

  it('usa dataCarona para preencher a data exibida no card da reserva', async () => {
    fetch.mockResolvedValue(respostaJson([{ ...ENVIADAS[0], dataCarona: '2026-07-20T07:30:00' }]));

    const { listarReservasEnviadas } = await importarService();
    const [reserva] = await listarReservasEnviadas();

    expect(reserva.dataViagem).toBe('2026-07-20T07:30:00');
  });

  it('aceita origem/destino como objeto, como no resto da API', async () => {
    fetch.mockResolvedValue(
      respostaJson([
        {
          id: 50,
          carona: {
            id: 10,
            origem: { descricao: 'Bodocongó' },
            destino: { descricao: 'UFCG' },
          },
          status: 'ACEITA',
        },
      ]),
    );

    const { listarReservasEnviadas } = await importarService();
    const [reserva] = await listarReservasEnviadas();

    expect(reserva.carona.origem).toBe('Bodocongó');
    expect(reserva.carona.destino).toBe('UFCG');
  });
});

describe('listarReservasAceitas', () => {
  it('mantém só as ACEITAS — pendente e recusada não põem ninguém no carro', async () => {
    fetch.mockResolvedValue(respostaJson(ENVIADAS));

    const { listarReservasAceitas } = await importarService();
    const aceitas = await listarReservasAceitas();

    expect(aceitas.map((reserva) => reserva.id)).toEqual([50]);
  });
});

describe('listarReservasPendentesDaCarona', () => {
  it('busca as recebidas e mantém apenas as pendentes da carona informada', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/recebidas')) {
        return Promise.resolve(respostaJson([
          { id: 70, status: 'PENDENTE', usuario: { id: 5, nome: 'Maria' } },
          { id: 71, status: 'PENDENTE', usuario: { id: 6, nome: 'José' } },
          { id: 72, status: 'ACEITA', usuario: { id: 7, nome: 'Ana' } },
        ]));
      }
      if (url.endsWith('/reservas/70')) {
        return Promise.resolve(respostaJson({ carona: { id: 10 } }));
      }
      if (url.endsWith('/reservas/71')) {
        return Promise.resolve(respostaJson({ carona: { id: 11 } }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { listarReservasPendentesDaCarona } = await importarService();
    const reservas = await listarReservasPendentesDaCarona(10);

    expect(reservas).toEqual([
      expect.objectContaining({ id: 70, status: 'PENDENTE', caronaId: 10 }),
    ]);
    expect(fetch.mock.calls.map(([url]) => url)).not.toContain(`${BASE_URL}/reservas/72`);
  });

  it('extrai o origemEmbarque (endereço de embarque) das reservas recebidas pendentes', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/recebidas')) {
        return Promise.resolve(respostaJson([
          {
            id: 80,
            status: 'PENDENTE',
            usuario: { id: 5, nome: 'Maria' },
            origemEmbarque: { descricao: 'Rua do Cajá, 100', latitude: -7.3, longitude: -35.95 },
          },
        ]));
      }
      if (url.endsWith('/reservas/80')) {
        return Promise.resolve(respostaJson({ carona: { id: 10 } }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { listarReservasPendentesDaCarona } = await importarService();
    const reservas = await listarReservasPendentesDaCarona(10);

    expect(reservas[0].origemEmbarque).toBe('Rua do Cajá, 100');
  });
});

describe('criarReserva', () => {
  it('faz POST /reservas com o payload esperado', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 90, status: 'PENDENTE' }));

    const { criarReserva } = await importarService();
    const embarque = { descricao: 'Bodocongó', latitude: -7.2, longitude: -35.9 };
    const resultado = await criarReserva('10', '2', embarque);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/reservas`);
    expect(opcoes.method).toBe('POST');
    expect(JSON.parse(opcoes.body)).toEqual({
      caronaId: 10,
      quantidadePassageiros: 2,
      origemEmbarque: embarque,
    });
    expect(resultado).toEqual({ id: 90, status: 'PENDENTE' });
  });
});

describe('cancelarReserva', () => {
  it('faz PATCH /reservas/{id}/cancelar', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 90, status: 'CANCELADA' }));

    const { cancelarReserva } = await importarService();
    await cancelarReserva(90);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/reservas/90/cancelar`);
    expect(opcoes.method).toBe('PATCH');
  });
});

describe('aceitarReserva / recusarReserva', () => {
  it('aceitarReserva faz PATCH /reservas/{id}/aceitar', async () => {
    fetch.mockResolvedValue(respostaJson({ status: 'ACEITA' }));

    const { aceitarReserva } = await importarService();
    await aceitarReserva(70);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/reservas/70/aceitar`);
    expect(opcoes.method).toBe('PATCH');
  });

  it('recusarReserva faz PATCH /reservas/{id}/recusar', async () => {
    fetch.mockResolvedValue(respostaJson({ status: 'RECUSADA' }));

    const { recusarReserva } = await importarService();
    await recusarReserva(70);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/reservas/70/recusar`);
    expect(opcoes.method).toBe('PATCH');
  });
});

describe('listarReservasDaCarona', () => {
  it('busca as recebidas, completa o caronaId ausente e filtra pela carona informada', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/recebidas')) {
        return Promise.resolve(respostaJson([
          { id: 70, status: 'ACEITA', usuario: { id: 5, nome: 'Maria' }, caronaId: 10 },
          { id: 71, status: 'FINALIZADA', usuario: { id: 6, nome: 'José' } },
          { id: 72, status: 'ACEITA', usuario: { id: 7, nome: 'Ana' }, caronaId: 20 },
        ]));
      }
      if (url.endsWith('/reservas/71')) {
        return Promise.resolve(respostaJson({ carona: { id: 10 } }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { listarReservasDaCarona } = await importarService();
    const reservas = await listarReservasDaCarona(10);

    expect(reservas.map((r) => r.id)).toEqual([70, 71]);
  });
});

describe('caminhos de erro e fallback', () => {
  it('listarReservasEnviadas propaga o erro quando não há fallback de dev', async () => {
    fetch.mockResolvedValue(respostaJson({ message: 'Sessão expirada' }, { ok: false, status: 401 }));

    const { listarReservasEnviadas } = await importarService();

    await expect(listarReservasEnviadas()).rejects.toThrow('Sessão expirada');
  });

  it('listarReservasPendentesDaCarona propaga o erro quando não há fallback de dev', async () => {
    fetch.mockResolvedValue(respostaJson({ message: 'Sessão expirada' }, { ok: false, status: 401 }));

    const { listarReservasPendentesDaCarona } = await importarService();

    await expect(listarReservasPendentesDaCarona(10)).rejects.toThrow('Sessão expirada');
  });

  it('obterDetalhesReserva rejeita sem chamar a rede quando o id está ausente', async () => {
    const { obterDetalhesReserva } = await importarService();

    await expect(obterDetalhesReserva()).rejects.toMatchObject({
      message: 'Reserva inválida.',
      status: 400,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('obterDetalhesReserva propaga o erro quando não há fallback de dev', async () => {
    fetch.mockResolvedValue(respostaJson({ message: 'Reserva não encontrada' }, { ok: false, status: 404 }));

    const { obterDetalhesReserva } = await importarService();

    await expect(obterDetalhesReserva(42)).rejects.toThrow('Reserva não encontrada');
  });

  it('obterDetalhesReserva devolve os detalhes da reserva mesmo quando o detalhe da carona falha', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/42')) {
        return Promise.resolve(respostaJson({
          id: 42,
          status: 'PENDENTE',
          carona: { id: 10, origem: 'Bodocongó', destino: 'UFCG' },
        }));
      }
      if (url.endsWith('/caronas/10')) {
        return Promise.reject(new Error('Carona não encontrada'));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { obterDetalhesReserva } = await importarService();
    const reserva = await obterDetalhesReserva(42);

    expect(reserva.carona).toMatchObject({ id: 10, origem: 'Bodocongó', destino: 'UFCG' });
  });

  it('combina o detalhe da carona quando a resposta vem envelopada em { reserva }', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/42')) {
        return Promise.resolve(respostaJson({
          reserva: {
            id: 42,
            status: 'PENDENTE',
            carona: { id: 10, origem: 'Bodocongó' },
          },
        }));
      }
      if (url.endsWith('/caronas/10')) {
        return Promise.resolve(respostaJson({ id: 10, destino: 'UFCG' }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { obterDetalhesReserva } = await importarService();
    const reserva = await obterDetalhesReserva(42);

    expect(reserva.carona).toMatchObject({ id: 10, origem: 'Bodocongó', destino: 'UFCG' });
  });
});

describe('obterDetalhesReserva', () => {
  it('preenche os detalhes da reserva com os dados completos da carona', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/42')) {
        return Promise.resolve(respostaJson({
          id: 42,
          status: 'PENDENTE',
          quantidadePassageiros: 1,
          carona: { id: 10, origem: 'Bodocongó', destino: 'UFCG' },
        }));
      }
      if (url.endsWith('/caronas/10')) {
        return Promise.resolve(respostaJson({
          id: 10,
          origem: { descricao: 'Prata', latitude: -7.2349, longitude: -35.8692 },
          destino: { descricao: 'UFCG — Campus Sede', latitude: -7.2145, longitude: -35.9087 },
          dataCarona: '2026-07-20T07:30:00',
          valorContribuicao: 6,
          quantidadeVagas: 4,
          paradas: ['Shopping Partage'],
          motorista: { id: 3, nome: 'João Silva' },
        }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { obterDetalhesReserva } = await importarService();
    const reserva = await obterDetalhesReserva(42);

    expect(reserva.motorista).toEqual({
      id: 3,
      nome: 'João Silva',
      fotoPerfil: '',
      avaliacao: null,
    });
    expect(reserva.carona).toMatchObject({
      origem: 'Prata',
      destino: 'UFCG — Campus Sede',
      origemCoordenadas: { latitude: -7.2349, longitude: -35.8692 },
      destinoCoordenadas: { latitude: -7.2145, longitude: -35.9087 },
      dataViagem: '2026-07-20T07:30:00',
      valor: 6,
      vagasTotais: 4,
      paradas: ['Shopping Partage'],
    });
  });

  it('usa reserva.motorista quando a carona não traz motorista/condutor', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/42')) {
        return Promise.resolve(respostaJson({
          id: 42,
          status: 'PENDENTE',
          carona: { id: 10, origem: 'Bodocongó', destino: 'UFCG' },
          motorista: { id: 7, nome: 'Direto na reserva' },
        }));
      }
      if (url.endsWith('/caronas/10')) {
        return Promise.resolve(respostaJson({ id: 10 }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { obterDetalhesReserva } = await importarService();
    const reserva = await obterDetalhesReserva(42);

    expect(reserva.motorista.nome).toBe('Direto na reserva');
  });

  it('extrai passageiros de carona.passageiros quando não há reserva.reservas/carona.reservas', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/42')) {
        return Promise.resolve(respostaJson({ id: 42, status: 'PENDENTE', carona: { id: 10 } }));
      }
      if (url.endsWith('/caronas/10')) {
        return Promise.resolve(respostaJson({
          id: 10,
          passageiros: [{ id: 1, passageiro: { nome: 'Ana', fotoUrl: 'foto.png', avaliacao: 4.5 } }],
        }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { obterDetalhesReserva } = await importarService();
    const reserva = await obterDetalhesReserva(42);

    expect(reserva.passageiros).toEqual([
      { id: 1, nome: 'Ana', fotoPerfil: 'foto.png', avaliacao: 4.5, status: 'ACEITA' },
    ]);
  });

  it('podeCancelar respeita o booleano explícito da API mesmo quando o status sugeriria o contrário', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/reservas/42')) {
        return Promise.resolve(respostaJson({
          id: 42,
          status: 'ACEITA',
          podeCancelar: false,
          carona: { id: 10 },
        }));
      }
      if (url.endsWith('/caronas/10')) {
        return Promise.resolve(respostaJson({ id: 10 }));
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    const { obterDetalhesReserva } = await importarService();
    const reserva = await obterDetalhesReserva(42);

    expect(reserva.podeCancelar).toBe(false);
  });
});

describe('modo mock (VITE_ENABLE_MOCKS=true)', () => {
  beforeEach(() => {
    vi.stubEnv('MODE', 'test');
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');
  });

  it('criarReserva e cancelarReserva devolvem dados simulados sem chamar a rede', async () => {
    const { criarReserva, cancelarReserva } = await importarService();

    const criada = await criarReserva(10, 2, { descricao: 'Bodocongó' });
    expect(criada).toMatchObject({ status: 'PENDENTE', caronaId: 10, quantidadePassageiros: 2 });

    const cancelada = await cancelarReserva('sol-1');
    expect(cancelada).toEqual({ id: 'sol-1', status: 'CANCELADA' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('aceitarReserva e recusarReserva devolvem status simulado sem chamar a rede', async () => {
    const { aceitarReserva, recusarReserva } = await importarService();

    await expect(aceitarReserva('sol-1')).resolves.toEqual({ status: 'ACEITA' });
    await expect(recusarReserva('sol-1')).resolves.toEqual({ status: 'RECUSADA' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('listarReservasPendentesDaCarona devolve as solicitações mockadas', async () => {
    const { listarReservasPendentesDaCarona } = await importarService();

    const pendentes = await listarReservasPendentesDaCarona(1);

    expect(pendentes).toHaveLength(2);
    expect(pendentes[0]).toMatchObject({ id: 'sol-1', status: 'PENDENTE' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('listarReservasEnviadas devolve as reservas de demonstração normalizadas', async () => {
    const { listarReservasEnviadas } = await importarService();

    const reservas = await listarReservasEnviadas();

    expect(reservas).toHaveLength(6);
    const aceita = reservas.find((r) => r.id === 'demo-aceita');
    expect(aceita).toMatchObject({
      status: 'ACEITA',
      podeCancelar: true,
      motorista: { nome: 'Marina Souza' },
      carona: { origem: 'Centenário' },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('obterDetalhesReserva encontra um item nos dados de demonstração', async () => {
    const { obterDetalhesReserva } = await importarService();

    const detalhe = await obterDetalhesReserva('demo-finalizada');

    expect(detalhe.status).toBe('FINALIZADA');
    expect(detalhe.carona.origem).toBe('Prata');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('obterDetalhesReserva rejeita com 404 quando o id de demonstração não existe', async () => {
    const { obterDetalhesReserva } = await importarService();

    await expect(obterDetalhesReserva('nao-existe')).rejects.toMatchObject({
      message: 'Reserva não encontrada nos dados simulados.',
      status: 404,
    });
  });
});
