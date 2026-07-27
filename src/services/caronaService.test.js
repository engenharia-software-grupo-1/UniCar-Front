import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_URL = 'http://localhost:8080';
const TOKEN = 'token-simulado';

function comSessao() {
  localStorage.setItem(
    'unicar.session',
    JSON.stringify({ token: TOKEN, usuario: { nome: 'Motorista' } }),
  );
}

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

const DETALHE_10 = {
  id: 10,
  origem: { descricao: 'Bodocongó', latitude: -7.2166, longitude: -35.9095 },
  destino: { descricao: 'UFCG', latitude: -7.2138, longitude: -35.9092 },
  pontoEncontro: 'Campus Sede',
  dataHoraSaida: '2026-06-25T13:30:00',
  quantidadeVagas: 3,
  vagasDisponiveis: 1,
  valorContribuicao: 5,
  status: 'CRIADA',
  motorista: { id: 1, nome: 'João Silva', avaliacao: 4.8 },
  veiculo: { id: 1, modelo: 'Onix', cor: 'Prata' },
};

async function importarService() {
  vi.resetModules();
  return import('./caronaService.js');
}

beforeEach(() => {
  localStorage.clear();
  comSessao();
  vi.stubGlobal('fetch', vi.fn());
  vi.stubEnv('VITE_API_URL', BASE_URL);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('listarCursosAtivos', () => {
  it('busca /caronas/cursos e devolve opções únicas em ordem alfabética', async () => {
    fetch.mockResolvedValue(respostaJson([
      'MEDICINA',
      'CIÊNCIA DA COMPUTAÇÃO - D',
      'Medicina',
      'Ciência da Computação - d',
      'Excluir 1',
      'CURSO TESTE - D',
      '12',
      '--',
      ' a ',
      '',
    ]));

    const { listarCursosAtivos } = await importarService();

    await expect(listarCursosAtivos()).resolves.toEqual([
      'Ciência da Computação - D',
      'Medicina',
    ]);
    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/caronas/cursos`);
  });
});

describe('listarPassageirosCarona', () => {
  it('busca os passageiros confirmados da carona e normaliza a resposta', async () => {
    fetch.mockResolvedValue(respostaJson([
      {
        reservaId: 70,
        usuarioId: 5,
        nome: 'Carlos Lima',
        quantidadePassageiros: 1,
        status: 'ACEITA',
      },
    ]));

    const { listarPassageirosCarona } = await importarService();
    const passageiros = await listarPassageirosCarona(10);

    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/caronas/10/passageiros`);
    expect(passageiros).toEqual([
      expect.objectContaining({
        id: 5,
        reservaId: 70,
        nome: 'Carlos Lima',
        status: 'Confirmado',
      }),
    ]);
  });
});

describe('listarMinhasCaronas', () => {
  it('busca /caronas/minhas e enriquece cada item com /caronas/{id}', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/caronas/minhas')) {
        return Promise.resolve(
          respostaJson([
            {
              id: 10,
              origem: { descricao: 'Bodocongó' },
              destino: { descricao: 'UFCG' },
              status: 'CRIADA',
              dataHoraSaida: '2026-06-25T13:30:00',
            },
          ]),
        );
      }

      if (url.endsWith('/caronas/10')) {
        return Promise.resolve(respostaJson(DETALHE_10));
      }

      return Promise.reject(new Error(`URL inesperada: ${url}`));
    });

    const { listarMinhasCaronas } = await importarService();
    const resultado = await listarMinhasCaronas();

    const urlsChamadas = fetch.mock.calls.map(([url]) => url);
    expect(urlsChamadas).toContain(`${BASE_URL}/caronas/minhas`);
    expect(urlsChamadas).toContain(`${BASE_URL}/caronas/10`);

    const [, opcoesMinhas] = fetch.mock.calls[0];
    expect(opcoesMinhas.headers.Authorization).toBe(`Bearer ${TOKEN}`);

    expect(resultado).toEqual([
      {
        id: 10,
        status: 'CRIADA',
        dataHoraSaida: '2026-06-25T13:30:00',
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2166, longitude: -35.9095 },
        destinoCoordenadas: { latitude: -7.2138, longitude: -35.9092 },
        pontoEncontro: 'Campus Sede',
        observacao: '',
        valorContribuicao: 5,
        quantidadeVagas: 3,
        vagasDisponiveis: 1,
        passageirosConfirmados: 2,
        motorista: {
          id: 1,
          nome: 'João Silva',
          avaliacao: 4.8,
        },
        veiculo: {
          id: 1,
          tipo: 'carro',
          modelo: 'Onix',
          cor: 'Prata',
          placa: '',
        },
      },
    ]);
  });

  it('usa os dados da lista quando o detalhe falha', async () => {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/caronas/minhas')) {
        return Promise.resolve(
          respostaJson([
            {
              id: 20,
              origem: { descricao: 'Centro' },
              destino: { descricao: 'UFCG' },
              status: 'CRIADA',
              dataHoraSaida: '2026-06-26T08:00:00',
            },
          ]),
        );
      }

      return Promise.resolve(
        respostaJson({ message: 'Carona não encontrada' }, { ok: false, status: 404 }),
      );
    });

    const { listarMinhasCaronas } = await importarService();
    const resultado = await listarMinhasCaronas();

    expect(resultado).toEqual([
      {
        id: 20,
        status: 'CRIADA',
        dataHoraSaida: '2026-06-26T08:00:00',
        origem: 'Centro',
        destino: 'UFCG',
        origemCoordenadas: null,
        destinoCoordenadas: null,
        pontoEncontro: '',
        observacao: '',
        valorContribuicao: null,
        quantidadeVagas: null,
        vagasDisponiveis: null,
        passageirosConfirmados: null,
        motorista: {
          id: '',
          nome: '',
          avaliacao: '',
        },
        veiculo: {
          id: '',
          tipo: 'carro',
          modelo: '',
          cor: '',
          placa: '',
        },
      },
    ]);
  });

  it('propaga erro quando /caronas/minhas falha', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Acesso negado' }, { ok: false, status: 403 }),
    );

    const { listarMinhasCaronas } = await importarService();

    await expect(listarMinhasCaronas()).rejects.toThrow('Acesso negado');
  });
});

describe('mock local (dev / VITE_ENABLE_MOCKS)', () => {
  it('lista caronas simuladas sem chamar fetch', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { listarMinhasCaronas } = await importarService();
    const resultado = await listarMinhasCaronas();

    expect(fetch).not.toHaveBeenCalled();

    // O serviço devolve o histórico inteiro — filtrar por status é papel da tela.
    // A semente tem 2 caronas ativas e 3 finalizadas (o histórico de onde os
    // trajetos recorrentes são derivados).
    expect(resultado).toHaveLength(5);
    expect(resultado.filter((carona) => carona.status === 'CRIADA')).toHaveLength(2);
    expect(resultado.filter((carona) => carona.status === 'FINALIZADA')).toHaveLength(3);

    expect(resultado[0]).toMatchObject({
      origem: 'Bodocongó',
      destino: 'UFCG',
      pontoEncontro: 'Campus Sede',
      quantidadeVagas: 3,
      valorContribuicao: 5,
      passageirosConfirmados: 2,
      veiculo: {
        tipo: 'carro',
        modelo: 'Onix',
        cor: 'Prata',
      },
      motorista: {
        nome: 'Estudante UniCar',
      },
    });
  });

  it('obterCarona simulado devolve o detalhe e erra para id inexistente', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { obterCarona } = await importarService();

    await expect(obterCarona(10)).resolves.toMatchObject({ pontoEncontro: 'Campus Sede' });
    await expect(obterCarona(999)).rejects.toThrow('Carona não encontrada.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('persiste a carona criada, que passa a aparecer em listarMinhasCaronas', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { criarCarona, listarMinhasCaronas, obterCarona } = await importarService();

    const [{ id }] = await criarCarona({
      veiculoId: 1,
      origem: 'Centro',
      destino: 'UFCG',
      pontoEncontro: 'Praça',
      dataHoraSaida: '2026-09-10T08:00:00',
      quantidadeVagas: 2,
      valorContribuicao: 7,
    });

    const caronas = await listarMinhasCaronas();
    const criada = caronas.find((carona) => carona.id === id);

    expect(criada).toMatchObject({
      origem: 'Centro',
      destino: 'UFCG',
      pontoEncontro: 'Praça',
      quantidadeVagas: 2,
      status: 'CRIADA',
    });
    await expect(obterCarona(id)).resolves.toMatchObject({ destino: 'UFCG' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reflete o cancelamento no store simulado', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { cancelarCarona, listarMinhasCaronas } = await importarService();

    await cancelarCarona(10);
    const caronas = await listarMinhasCaronas();

    expect(caronas.find((carona) => carona.id === 10).status).toBe('CANCELADA');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('iniciar e finalizar carona com resposta 204', () => {
  function respostaSemConteudo() {
    return {
      ok: true,
      status: 204,
      headers: { get: () => null },
    };
  }

  it('normaliza o início para EM_ANDAMENTO', async () => {
    fetch.mockResolvedValue(respostaSemConteudo());
    const { iniciarCarona } = await importarService();

    await expect(iniciarCarona(10)).resolves.toEqual({
      id: 10,
      status: 'EM_ANDAMENTO',
    });
  });

  it('normaliza a finalização para FINALIZADA', async () => {
    fetch.mockResolvedValue(respostaSemConteudo());
    const { finalizarCarona } = await importarService();

    await expect(finalizarCarona(10)).resolves.toEqual({
      id: 10,
      status: 'FINALIZADA',
    });
  });
});

describe('cancelarCarona', () => {
  it('faz PATCH /caronas/{id}/cancelar com o token e sem corpo', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 10, status: 'CANCELADA' }));

    const { cancelarCarona } = await importarService();
    const resultado = await cancelarCarona(10);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/caronas/10/cancelar`);
    expect(opcoes.method).toBe('PATCH');
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(opcoes.body).toBeUndefined();
    expect(resultado).toEqual({ id: 10, status: 'CANCELADA' });
  });

  it('propaga erro quando o backend recusa o cancelamento', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Acesso negado' }, { ok: false, status: 403 }),
    );

    const { cancelarCarona } = await importarService();

    await expect(cancelarCarona(10)).rejects.toThrow('Acesso negado');
  });

  it('no modo mock devolve status CANCELADA sem chamar fetch', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { cancelarCarona } = await importarService();
    const resultado = await cancelarCarona(10);

    expect(fetch).not.toHaveBeenCalled();
    expect(resultado).toEqual({ id: 10, status: 'CANCELADA' });
  });
});

describe('removerReservaCarona', () => {
  it('faz PATCH /reservas/{reservaId}/remover com o token e sem corpo', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 101, status: 'REMOVIDA' }));

    const { removerReservaCarona } = await importarService();
    const resultado = await removerReservaCarona(10, 101);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/reservas/101/remover`);
    expect(opcoes.method).toBe('PATCH');
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(opcoes.body).toBeUndefined();
    expect(resultado).toEqual({ id: 101, status: 'REMOVIDA' });
  });

  it('propaga erro quando o backend recusa a remoção da reserva', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Reserva não encontrada' }, { ok: false, status: 404 }),
    );

    const { removerReservaCarona } = await importarService();

    await expect(removerReservaCarona(10, 999)).rejects.toThrow('Reserva não encontrada');
  });

  it('no modo mock remove a reserva e libera a vaga confirmada', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { obterCarona, removerReservaCarona } = await importarService();

    await expect(removerReservaCarona(10, 101)).resolves.toEqual({
      id: 101,
      status: 'REMOVIDA',
    });

    const carona = await obterCarona(10);

    expect(fetch).not.toHaveBeenCalled();
    expect(carona.passageiros.some((passageiro) => passageiro.reservaId === 101)).toBe(false);
    expect(carona.vagasDisponiveis).toBe(2);
  });
});

describe('obterCarona', () => {
  it('faz GET /caronas/{id} e normaliza o detalhe', async () => {
    fetch.mockResolvedValue(respostaJson(DETALHE_10));

    const { obterCarona } = await importarService();
    const carona = await obterCarona(10);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/caronas/10`);
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(carona).toEqual({
      id: 10,
      status: 'CRIADA',
      dataHoraSaida: '2026-06-25T13:30:00',
      origem: 'Bodocongó',
      destino: 'UFCG',
      origemCoordenadas: { latitude: -7.2166, longitude: -35.9095 },
      destinoCoordenadas: { latitude: -7.2138, longitude: -35.9092 },
      pontoEncontro: 'Campus Sede',
      observacao: '',
      valorContribuicao: 5,
      quantidadeVagas: 3,
      vagasDisponiveis: 1,
      passageirosConfirmados: 2,
      motorista: {
        id: 1,
        nome: 'João Silva',
        avaliacao: 4.8,
      },
      veiculo: {
        id: 1,
        tipo: 'carro',
        modelo: 'Onix',
        cor: 'Prata',
        placa: '',
      },
    });
  });

  it('preserva o curso do motorista retornado como nomeCurso', async () => {
    fetch.mockResolvedValue(respostaJson({
      ...DETALHE_10,
      motorista: { ...DETALHE_10.motorista, nomeCurso: 'Engenharia de Computação' },
    }));

    const { obterCarona } = await importarService();

    await expect(obterCarona(10)).resolves.toMatchObject({
      motorista: { curso: 'Engenharia de Computação' },
    });
  });
});

describe('editarCarona', () => {
  const DADOS = {
    veiculoId: 1,
    origem: 'Bodocongó',
    destino: 'UFCG',
    pontoEncontro: 'Biblioteca central',
    dataHoraSaida: '2026-08-25T07:30:00',
    quantidadeVagas: 3,
    valorContribuicao: 6,
  };

  // O PUT reaproveita o CaronaRequestDTO da criação: recurso inteiro e a data em
  // `datasHorasSaida` (lista de um item), não `dataHoraSaida`.
  it('faz PUT /caronas/{id} com o payload do contrato', async () => {
    fetch.mockResolvedValue(
      respostaJson({
        ...DETALHE_10,
        pontoEncontro: 'Biblioteca central',
        valorContribuicao: 6,
      }),
    );

    const { editarCarona } = await importarService();
    const resultado = await editarCarona(10, DADOS);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/caronas/10`);
    expect(opcoes.method).toBe('PUT');
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(opcoes.body)).toEqual({
      veiculoId: 1,
      origem: { descricao: 'Bodocongó', latitude: null, longitude: null },
      destino: { descricao: 'UFCG', latitude: null, longitude: null },
      pontoEncontro: 'Biblioteca central',
      observacao: null,
      datasHorasSaida: ['2026-08-25T07:30:00'],
      quantidadeVagas: 3,
      valorContribuicao: 6,
    });
    expect(resultado).toMatchObject({
      id: 10,
      pontoEncontro: 'Biblioteca central',
      valorContribuicao: 6,
    });
  });

  // Regressão: o PUT substitui o recurso inteiro, então omitir `observacao` do
  // payload APAGA a observação já gravada (verificado contra a API real).
  it('reenvia a observação no PUT em vez de apagá-la', async () => {
    fetch.mockResolvedValue(respostaJson(DETALHE_10));

    const { editarCarona } = await importarService();
    await editarCarona(10, { ...DADOS, observacao: 'Sem fumantes.' });

    const [, opcoes] = fetch.mock.calls[0];
    expect(JSON.parse(opcoes.body).observacao).toBe('Sem fumantes.');
  });

  it('atualiza a carona no modo mock sem chamar fetch', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { editarCarona, obterCarona } = await importarService();

    await editarCarona(10, {
      ...DADOS,
      origem: 'Centro',
      quantidadeVagas: 2,
    });

    await expect(obterCarona(10)).resolves.toMatchObject({
      origem: 'Centro',
      quantidadeVagas: 2,
      vagasDisponiveis: 0,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('propaga erro quando a carona editada não existe no mock', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { editarCarona } = await importarService();

    await expect(editarCarona(999, DADOS)).rejects.toThrow('Carona não encontrada.');
  });
});

describe('criarCarona', () => {
  const DADOS = {
    veiculoId: 1,
    origem: 'Bodocongó',
    destino: 'UFCG',
    pontoEncontro: 'Portão principal',
    dataHoraSaida: '2026-08-25T07:00:00',
    quantidadeVagas: 4,
    valorContribuicao: 5,
  };

  it('faz POST /caronas com o token e o corpo no formato do contrato', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 10, status: 'CRIADA' }], { status: 201 }));

    const { criarCarona } = await importarService();
    const resultado = await criarCarona(DADOS);

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/caronas`);
    expect(opcoes.method).toBe('POST');
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);

    // Sem recorrência, `datasHorasSaida` tem só a data escolhida.
    // `dataHoraSaida` (singular) nem os campos de recorrência no payload.
    expect(JSON.parse(opcoes.body)).toEqual({
      veiculoId: 1,
      origem: { descricao: 'Bodocongó', latitude: null, longitude: null },
      destino: { descricao: 'UFCG', latitude: null, longitude: null },
      pontoEncontro: 'Portão principal',
      observacao: null, // opcional: sem texto, vai null (o contrato aceita)
      quantidadeVagas: 4,
      valorContribuicao: 5,
      datasHorasSaida: ['2026-08-25T07:00:00'],
    });
    expect(resultado).toEqual([{ id: 10, status: 'CRIADA' }]);
  });

  // 25/08/2026 é uma terça. Marcando Ter/Qui/Sáb, a data escolhida entra e os
  // outros dois dias geram as ocorrências seguintes, dentro da mesma semana.
  it('expande os dias marcados e envia todos em `datasHorasSaida`', async () => {
    fetch.mockResolvedValue(
      respostaJson(
        [
          { id: 12, status: 'CRIADA' },
          { id: 13, status: 'CRIADA' },
          { id: 14, status: 'CRIADA' },
        ],
        { status: 201 },
      ),
    );

    const { criarCarona } = await importarService();
    const criadas = await criarCarona({
      ...DADOS,
      recorrente: true,
      diasRecorrencia: ['Ter', 'Qui', 'Sáb'],
    });

    expect(JSON.parse(fetch.mock.calls[0][1].body).datasHorasSaida).toEqual([
      '2026-08-25T07:00:00', // Ter — a data escolhida, sem duplicar
      '2026-08-27T07:00:00', // Qui
      '2026-08-29T07:00:00', // Sáb
    ]);
    expect(criadas).toHaveLength(3);
  });

  it('no modo mock cria uma carona por data e todas aparecem na listagem', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { criarCarona, listarMinhasCaronas } = await importarService();
    const criadas = await criarCarona({
      ...DADOS,
      recorrente: true,
      diasRecorrencia: ['Ter', 'Qui'],
    });

    expect(criadas).toHaveLength(2);
    expect(fetch).not.toHaveBeenCalled();

    const caronas = await listarMinhasCaronas();
    const novas = criadas.map(({ id }) => caronas.find((carona) => carona.id === id));

    expect(novas.map((carona) => carona.dataHoraSaida)).toEqual([
      '2026-08-25T07:00:00',
      '2026-08-27T07:00:00',
    ]);
    // Cada ocorrência é uma carona independente, com os mesmos dados de viagem.
    novas.forEach((carona) => {
      expect(carona).toMatchObject({
        origem: 'Bodocongó',
        destino: 'UFCG',
        quantidadeVagas: 4,
        status: 'CRIADA',
      });
    });
  });

  it('preserva latitude/longitude quando origem/destino vêm como objeto', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 11, status: 'CRIADA' }], { status: 201 }));

    const { criarCarona } = await importarService();
    await criarCarona({
      ...DADOS,
      origem: { descricao: 'Bodocongó', latitude: -7.21, longitude: -35.9 },
    });

    const [, opcoes] = fetch.mock.calls[0];
    expect(JSON.parse(opcoes.body).origem).toEqual({
      descricao: 'Bodocongó',
      latitude: -7.21,
      longitude: -35.9,
    });
  });

  it('propaga erro quando o backend recusa a criação', async () => {
    fetch.mockResolvedValue(
      respostaJson({ message: 'Acesso negado' }, { ok: false, status: 403 }),
    );

    const { criarCarona } = await importarService();

    await expect(criarCarona(DADOS)).rejects.toThrow('Acesso negado');
  });

  it('no modo mock devolve status CRIADA sem chamar fetch', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { criarCarona } = await importarService();
    const resultado = await criarCarona(DADOS);

    expect(fetch).not.toHaveBeenCalled();
    expect(resultado).toEqual([{ id: expect.any(Number), status: 'CRIADA' }]);
  });
});

// Contrato US8. O endpoint ainda não existe no back, então estes testes fixam o
// formato documentado — origem/destino como { descricao, latitude, longitude },
// sem veículo, vagas nem contribuição (RN-TRJ-08).
describe('trajetos recorrentes', () => {
  const TRAJETO_CONTRATO = {
    id: 1,
    origem: { descricao: 'Bodocongó', latitude: -7.21456, longitude: -35.90872 },
    destino: { descricao: 'UFCG', latitude: -7.2159, longitude: -35.9095 },
    quantidadeViagens: 8,
    primeiraUtilizacao: '2026-01-15T07:00:00',
    ultimaUtilizacao: '2026-06-20T08:00:00',
  };

  it('faz GET /trajetos-recorrentes e preserva as coordenadas para reutilizar a rota', async () => {
    fetch.mockResolvedValue(respostaJson([TRAJETO_CONTRATO]));

    const { listarTrajetosRecorrentes } = await importarService();
    const trajetos = await listarTrajetosRecorrentes();

    const [url, opcoes] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/trajetos-recorrentes`);
    expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(trajetos).toEqual([
      {
        id: 1,
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoord: { latitude: -7.21456, longitude: -35.90872 },
        destinoCoord: { latitude: -7.2159, longitude: -35.9095 },
        quantidadeViagens: 8,
        primeiraUtilizacao: '2026-01-15T07:00:00',
        ultimaUtilizacao: '2026-06-20T08:00:00',
      },
    ]);
  });

  it('faz GET /trajetos-recorrentes/{id} e normaliza o detalhe', async () => {
    fetch.mockResolvedValue(respostaJson(TRAJETO_CONTRATO));

    const { obterTrajetoRecorrente } = await importarService();
    const trajeto = await obterTrajetoRecorrente(1);

    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/trajetos-recorrentes/1`);
    expect(trajeto.origem).toBe('Bodocongó');
    expect(trajeto.destino).toBe('UFCG');

    // O trajeto não carrega dados que variam a cada viagem.
    expect(trajeto).not.toHaveProperty('veiculoId');
    expect(trajeto).not.toHaveProperty('quantidadeVagas');
    expect(trajeto).not.toHaveProperty('valorContribuicao');
  });

  it('no modo mock deriva os trajetos do histórico, sem chamar fetch', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { listarTrajetosRecorrentes } = await importarService();
    const trajetos = await listarTrajetosRecorrentes();

    expect(fetch).not.toHaveBeenCalled();

    // A semente tem 3 viagens Bodocongó→UFCG e 2 Catolé→UFCG; ambas passam do
    // mínimo de duas (RN-TRJ-02) e vêm ordenadas pelas mais usadas (RN-TRJ-04).
    expect(trajetos).toMatchObject([
      { origem: 'Bodocongó', destino: 'UFCG', quantidadeViagens: 3 },
      { origem: 'Catolé', destino: 'UFCG', quantidadeViagens: 2 },
    ]);
  });

  it('no modo mock o trajeto é coerente com o histórico usado na sugestão', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { obterTrajetoRecorrente, buscarUltimaCaronaDoTrajeto } =
      await importarService();

    // Regressão: os trajetos já foram dados inventados que não batiam com as
    // caronas, e a sugestão de "recriar viagem" nunca encontrava histórico.
    const trajeto = await obterTrajetoRecorrente(1);
    const ultima = await buscarUltimaCaronaDoTrajeto(trajeto.origem, trajeto.destino);

    expect(ultima).not.toBeNull();
    expect(ultima.veiculo.id).toBeTruthy();
  });

  it('no modo mock rejeita um trajeto inexistente', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { obterTrajetoRecorrente } = await importarService();

    await expect(obterTrajetoRecorrente(999)).rejects.toThrow(
      'Trajeto recorrente não encontrado.',
    );
  });
});

// Como o trajeto recorrente não carrega veículo/vagas/contribuição/ponto de
// encontro, a sugestão de "recriar viagem" sai do histórico do motorista.
describe('buscarUltimaCaronaDoTrajeto', () => {
  const HISTORICO = [
    {
      id: 1,
      status: 'FINALIZADA',
      dataHoraSaida: '2026-06-01T07:00:00',
      origem: { descricao: 'Bodocongó' },
      destino: { descricao: 'UFCG' },
      pontoEncontro: 'Portão velho',
      quantidadeVagas: 2,
      vagasDisponiveis: 0,
      valorContribuicao: 6,
      veiculo: { id: 1, tipo: 'carro', modelo: 'Onix' },
    },
    {
      id: 2,
      status: 'FINALIZADA',
      dataHoraSaida: '2026-06-20T08:00:00', // mais recente no mesmo trajeto
      origem: { descricao: 'Bodocongó' },
      destino: { descricao: 'UFCG' },
      pontoEncontro: 'Portão principal',
      quantidadeVagas: 3,
      vagasDisponiveis: 1,
      valorContribuicao: 8,
      veiculo: { id: 2, tipo: 'moto', modelo: 'CG 160' },
    },
    {
      id: 3,
      status: 'FINALIZADA',
      dataHoraSaida: '2026-06-25T09:00:00', // mais recente, mas outro trajeto
      origem: { descricao: 'Centro' },
      destino: { descricao: 'UFCG' },
      pontoEncontro: 'Praça',
      quantidadeVagas: 4,
      vagasDisponiveis: 4,
      valorContribuicao: 10,
      veiculo: { id: 1, tipo: 'carro', modelo: 'Onix' },
    },
  ];

  // listarMinhasCaronas lista e depois detalha cada carona (GET /caronas/{id}),
  // então o fetch precisa responder por URL.
  function historicoNoBackend() {
    fetch.mockImplementation(async (url) => {
      const detalhe = HISTORICO.find((carona) =>
        url.endsWith(`/caronas/${carona.id}`),
      );

      return respostaJson(detalhe || HISTORICO);
    });
  }

  it('devolve a carona mais recente do mesmo par origem→destino', async () => {
    historicoNoBackend();

    const { buscarUltimaCaronaDoTrajeto } = await importarService();
    const ultima = await buscarUltimaCaronaDoTrajeto('Bodocongó', 'UFCG');

    expect(ultima.id).toBe(2);
    expect(ultima.pontoEncontro).toBe('Portão principal');
    expect(ultima.valorContribuicao).toBe(8);
    expect(ultima.veiculo).toMatchObject({ id: 2, tipo: 'moto' });
  });

  it('ignora caixa e espaços ao agrupar o trajeto (RN-TRJ-03)', async () => {
    historicoNoBackend();

    const { buscarUltimaCaronaDoTrajeto } = await importarService();
    const ultima = await buscarUltimaCaronaDoTrajeto('  bodocongó ', 'ufcg');

    expect(ultima?.id).toBe(2);
  });

  it('devolve null quando o motorista nunca fez esse trajeto', async () => {
    historicoNoBackend();

    const { buscarUltimaCaronaDoTrajeto } = await importarService();

    await expect(buscarUltimaCaronaDoTrajeto('Catolé', 'UFCG')).resolves.toBeNull();
  });

  it('devolve null sem consultar o histórico quando falta origem ou destino', async () => {
    const { buscarUltimaCaronaDoTrajeto } = await importarService();

    await expect(buscarUltimaCaronaDoTrajeto('', 'UFCG')).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

// Não existe GET /caronas/proxima em contrato nenhum. A próxima carona é composta
// de /caronas/minhas (onde sou motorista) e /reservas/enviadas (onde sou
// passageiro, e só se a reserva foi ACEITA).
describe('buscarProximaCarona', () => {
  const emHoras = (horas) =>
    new Date(Date.now() + horas * 3600 * 1000).toISOString();

  // Responde cada endpoint do contrato; o que não for previsto vira erro.
  function backend({ minhas = [], enviadas = [], detalhes = {} } = {}) {
    fetch.mockImplementation((url) => {
      if (url.endsWith('/caronas/minhas')) {
        return Promise.resolve(respostaJson(minhas));
      }

      if (url.endsWith('/reservas/enviadas')) {
        return Promise.resolve(respostaJson(enviadas));
      }

      const detalhe = Object.entries(detalhes).find(([id]) =>
        url.endsWith(`/caronas/${id}`),
      );

      if (detalhe) {
        return Promise.resolve(respostaJson(detalhe[1]));
      }

      return Promise.reject(new Error(`URL inesperada: ${url}`));
    });
  }

  it('nunca chama o endpoint inexistente /caronas/proxima', async () => {
    backend();

    const { buscarProximaCarona } = await importarService();
    await buscarProximaCarona();

    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls.some((url) => url.includes('/caronas/proxima'))).toBe(false);
    expect(urls).toContain(`${BASE_URL}/caronas/minhas`);
    expect(urls).toContain(`${BASE_URL}/reservas/enviadas`);
  });

  it('marca MOTORISTA quando a próxima é uma carona que eu dirijo', async () => {
    backend({
      minhas: [
        {
          id: 10,
          origem: { descricao: 'Bodocongó' },
          destino: { descricao: 'UFCG' },
          status: 'CRIADA',
          dataHoraSaida: emHoras(2),
        },
      ],
    });

    const { buscarProximaCarona } = await importarService();
    const proxima = await buscarProximaCarona();

    expect(proxima.id).toBe(10);
    expect(proxima.papel).toBe('MOTORISTA');
    expect(proxima.origem).toBe('Bodocongó');
  });

  it('marca PASSAGEIRO quando a próxima vem de uma reserva ACEITA', async () => {
    backend({
      enviadas: [
        {
          id: 50,
          carona: { id: 11, origem: 'Catolé', destino: 'UFCG' },
          status: 'ACEITA',
        },
      ],
      // A reserva não traz a data: o horário e o motorista saem do detalhe.
      detalhes: {
        11: {
          id: 11,
          origem: { descricao: 'Catolé' },
          destino: { descricao: 'UFCG' },
          status: 'CRIADA',
          dataHoraSaida: emHoras(3),
          motorista: { id: 999, nome: 'Marina Souza' },
        },
      },
    });

    const { buscarProximaCarona } = await importarService();
    const proxima = await buscarProximaCarona();

    expect(proxima.id).toBe(11);
    expect(proxima.papel).toBe('PASSAGEIRO');
    expect(proxima.motorista.nome).toBe('Marina Souza');
  });

  // O bug que existia: o mock devolvia a próxima carona de QUALQUER pessoa e, se
  // eu não fosse o motorista, me chamava de passageiro — sem reserva nenhuma.
  it('ignora reserva PENDENTE: pedir carona não é ter carona', async () => {
    backend({
      enviadas: [
        {
          id: 51,
          carona: { id: 12, origem: 'Centenário', destino: 'UFCG' },
          status: 'PENDENTE',
        },
      ],
    });

    const { buscarProximaCarona } = await importarService();

    await expect(buscarProximaCarona()).resolves.toBeNull();

    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls.some((url) => url.endsWith('/caronas/12'))).toBe(false);
  });

  it('escolhe a que sai primeiro, esteja eu ao volante ou de carona', async () => {
    backend({
      minhas: [
        {
          id: 10,
          origem: { descricao: 'Bodocongó' },
          destino: { descricao: 'UFCG' },
          status: 'CRIADA',
          dataHoraSaida: emHoras(8),
        },
      ],
      enviadas: [
        {
          id: 50,
          carona: { id: 11, origem: 'Catolé', destino: 'UFCG' },
          status: 'ACEITA',
        },
      ],
      detalhes: {
        11: {
          id: 11,
          origem: { descricao: 'Catolé' },
          destino: { descricao: 'UFCG' },
          status: 'CRIADA',
          dataHoraSaida: emHoras(1),
        },
      },
    });

    const { buscarProximaCarona } = await importarService();
    const proxima = await buscarProximaCarona();

    expect(proxima.id).toBe(11);
    expect(proxima.papel).toBe('PASSAGEIRO');
  });

  it('descarta carona passada e cancelada', async () => {
    backend({
      minhas: [
        {
          id: 10,
          origem: { descricao: 'Bodocongó' },
          destino: { descricao: 'UFCG' },
          status: 'CRIADA',
          dataHoraSaida: emHoras(-2),
        },
        {
          id: 11,
          origem: { descricao: 'Catolé' },
          destino: { descricao: 'UFCG' },
          status: 'CANCELADA',
          dataHoraSaida: emHoras(4),
        },
      ],
    });

    const { buscarProximaCarona } = await importarService();

    await expect(buscarProximaCarona()).resolves.toBeNull();
  });
});

describe('buscarCaronas — filtros de gênero e curso', () => {
  it('envia generoMotorista (enum em maiúsculo) e cursoMotorista, não genero/curso', async () => {
    fetch.mockResolvedValue(
      respostaJson([
        {
          id: 30,
          origem: { descricao: 'Centro' },
          destino: { descricao: 'UFCG' },
          dataHoraSaida: '2030-08-01T07:00:00',
          vagasDisponiveis: 2,
          status: 'CRIADA',
          motorista: { id: 4, nome: 'Ana', curso: 'Direito', genero: 'FEMININO' },
        },
      ]),
    );

    const { buscarCaronas } = await importarService();
    await buscarCaronas({
      origemCoordenadas: { latitude: -7.2166, longitude: -35.9095 },
      destinoCoordenadas: { latitude: -7.21, longitude: -35.9 },
      genero: 'Feminino',
      curso: 'Direito',
    });

    const [url] = fetch.mock.calls[0];
    expect(url).toContain('generoMotorista=FEMININO');
    expect(url).toContain('cursoMotorista=Direito');
    // Coordenadas do passageiro: é o que o backend usa para o filtro de proximidade.
    expect(url).toContain('origemLatitude=-7.2166');
    expect(url).toContain('origemLongitude=-35.9095');
    expect(url).toContain('destinoLatitude=-7.21');
    // Nomes/valores antigos que o backend ignorava não podem mais ser enviados.
    expect(url).not.toMatch(/[?&]genero=/);
    expect(url).not.toMatch(/[?&]curso=/);
    expect(url).not.toMatch(/[?&]origem=/);
    expect(url).not.toMatch(/[?&]destino=/);
  });

  it('envia raioKm e dataHoraSaida quando informados', async () => {
    fetch.mockResolvedValue(respostaJson([]));

    const { buscarCaronas } = await importarService();
    await buscarCaronas({
      origemCoordenadas: { latitude: -7.2166, longitude: -35.9095 },
      raioKm: 12,
      dataHoraSaida: '2027-03-15T00:00:00',
    });

    const [url] = fetch.mock.calls[0];
    expect(url).toContain('raioKm=12');
    expect(url).toContain('dataHoraSaida=2027-03-15T00%3A00%3A00');
  });

  it('não envia raioKm nem dataHoraSaida quando ausentes', async () => {
    fetch.mockResolvedValue(respostaJson([]));

    const { buscarCaronas } = await importarService();
    await buscarCaronas({ origemCoordenadas: { latitude: -7.2166, longitude: -35.9095 } });

    const [url] = fetch.mock.calls[0];
    expect(url).not.toContain('raioKm');
    expect(url).not.toContain('dataHoraSaida');
  });

  it('não envia filtro de gênero/curso quando o valor é "Qualquer"', async () => {
    fetch.mockResolvedValue(respostaJson([]));

    const { buscarCaronas } = await importarService();
    await buscarCaronas({ genero: 'Qualquer', curso: 'Qualquer' });

    const [url] = fetch.mock.calls[0];
    expect(url).not.toContain('generoMotorista');
    expect(url).not.toContain('cursoMotorista');
  });
});

describe('buscarSugestoesDeCaronas', () => {
  it('usa a busca do US9 (GET /caronas), não o inexistente /caronas/sugestoes', async () => {
    fetch.mockResolvedValue(
      respostaJson([
        {
          id: 20,
          origem: { descricao: 'Malvinas' },
          destino: { descricao: 'UFCG' },
          dataHoraSaida: '2026-08-01T07:00:00',
          vagasDisponiveis: 2,
          status: 'CRIADA',
          motorista: { id: 3, nome: 'Marina Souza' },
        },
      ]),
    );

    const { buscarSugestoesDeCaronas } = await importarService();
    const sugestoes = await buscarSugestoesDeCaronas();

    const [url] = fetch.mock.calls[0];
    expect(url).toContain('/caronas?');
    expect(url).not.toContain('/caronas/sugestoes');

    expect(sugestoes).toHaveLength(1);
    expect(sugestoes[0].origem).toBe('Malvinas');
  });

  it('exclui carona própria e seleciona no máximo seis sugestões compatíveis', async () => {
    fetch.mockResolvedValue(respostaJson(Array.from({ length: 8 }, (_, indice) => ({
      id: indice + 1,
      origem: { descricao: 'Bodocongó' },
      destino: { descricao: 'UFCG' },
      dataHoraSaida: `2030-08-${String(indice + 1).padStart(2, '0')}T07:00:00`,
      vagasDisponiveis: 2,
      status: 'CRIADA',
      motorista: {
        id: indice === 0 ? 99 : indice,
        nome: `Motorista ${indice}`,
        curso: indice === 7 ? 'Computação' : 'Outro curso',
      },
    }))));

    const { buscarSugestoesDeCaronas } = await importarService();
    const sugestoes = await buscarSugestoesDeCaronas({ id: 99, curso: 'Computação' });

    expect(sugestoes).toHaveLength(6);
    expect(sugestoes.some((carona) => carona.motorista.id === 99)).toBe(false);
    expect(sugestoes[0].motorista.curso).toBe('Computação');
  });

  it('não sugere nada no modo mock (não há de quem sugerir)', async () => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');

    const { buscarSugestoesDeCaronas } = await importarService();

    await expect(buscarSugestoesDeCaronas()).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('modo mock: demais funções (VITE_ENABLE_MOCKS)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_ENABLE_MOCKS', 'true');
  });

  it('buscarProximaCarona simulado devolve a carona simulada mais próxima como MOTORISTA', async () => {
    const { buscarProximaCarona } = await importarService();

    const proxima = await buscarProximaCarona();

    expect(proxima).toMatchObject({ papel: 'MOTORISTA', destino: 'UFCG' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('buscarCaronas simulado filtra por origem, destino, gênero e curso', async () => {
    const { buscarCaronas } = await importarService();

    const porOrigem = await buscarCaronas({ origem: 'bodocongó' });
    expect(porOrigem.every((c) => c.origem.toLowerCase().includes('bodocongó'))).toBe(true);

    const porDestino = await buscarCaronas({ destino: 'ufcg' });
    expect(porDestino.length).toBeGreaterThan(0);

    const porGenero = await buscarCaronas({ genero: 'Feminino' });
    expect(porGenero.every((c) => c.motorista.genero === 'Feminino')).toBe(true);

    const porCurso = await buscarCaronas({ curso: 'Computação' });
    expect(porCurso.every((c) => String(c.motorista.curso).includes('Computação'))).toBe(true);

    expect(fetch).not.toHaveBeenCalled();
  });

  it('iniciarCarona e finalizarCarona simulados atualizam o status no store', async () => {
    const { iniciarCarona, finalizarCarona, listarMinhasCaronas } = await importarService();

    await iniciarCarona(10);
    let caronas = await listarMinhasCaronas();
    expect(caronas.find((c) => c.id === 10).status).toBe('EM_ANDAMENTO');

    await finalizarCarona(10);
    caronas = await listarMinhasCaronas();
    expect(caronas.find((c) => c.id === 10).status).toBe('FINALIZADA');

    expect(fetch).not.toHaveBeenCalled();
  });

  it('removerReservaCarona simulado remove o passageiro da carona', async () => {
    const { removerReservaCarona, obterCarona } = await importarService();
    const carona = await obterCarona(10);
    const [passageiro] = carona.passageiros;

    await removerReservaCarona(10, passageiro.reservaId ?? passageiro.id);

    const atualizada = await obterCarona(10);
    expect(atualizada.passageiros).toHaveLength(carona.passageiros.length - 1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('removerReservaCarona simulado devolve REMOVIDA quando a carona não existe', async () => {
    const { removerReservaCarona } = await importarService();

    await expect(removerReservaCarona(99999, 1)).resolves.toEqual({ id: 1, status: 'REMOVIDA' });
  });
});

describe('removerReservaCarona — validação', () => {
  it('rejeita sem caronaId ou reservaId, sem chamar a rede', async () => {
    const { removerReservaCarona } = await importarService();

    await expect(removerReservaCarona(null, 5)).rejects.toThrow('Reserva inválida.');
    await expect(removerReservaCarona(10, null)).rejects.toThrow('Reserva inválida.');
    expect(fetch).not.toHaveBeenCalled();
  });
});
