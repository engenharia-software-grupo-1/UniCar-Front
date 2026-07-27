import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  round2HalfUp,
  calcularDistanciaKm,
  calcularValorSugeridoContribuicao,
  calcularTetoContribuicao,
  contribuicaoMaxima,
} from './geocodingService.js';

function respostaJson(body, { ok = true } = {}) {
  return { ok, json: async () => body };
}

// Cada teste reimporta o módulo para zerar o estado interno da fila de
// rate-limit (`ultimaRequisicao`/`filaRequisicoes`) — sem isso, a 1ª chamada
// de um teste esperaria pela última chamada real do teste anterior.
async function importarServicoDeRede() {
  vi.resetModules();
  return import('./geocodingService.js');
}

// Coordenadas reais de Campina Grande usadas para conferir contra o backend.
const BODOCONGO = { latitude: -7.2166, longitude: -35.9095 };
const CATOLE = { latitude: -7.25, longitude: -35.87 };
const UFCG = { latitude: -7.2138, longitude: -35.9092 };

describe('round2HalfUp — espelha BigDecimal.setScale(2, HALF_UP)', () => {
  it('arredonda a 3ª casa para cima nos empates (HALF_UP)', () => {
    expect(round2HalfUp(5.735)).toBe(5.74);
    expect(round2HalfUp(0.005)).toBe(0.01);
    expect(round2HalfUp(15.005)).toBe(15.01);
  });

  it('mantém valores já com 2 casas ou menos', () => {
    expect(round2HalfUp(5.73)).toBe(5.73);
    expect(round2HalfUp(0.31)).toBe(0.31);
    expect(round2HalfUp(6)).toBe(6);
  });

  it('trunca abaixo do meio', () => {
    expect(round2HalfUp(5.734)).toBe(5.73);
    expect(round2HalfUp(0.004)).toBe(0);
  });
});

describe('calcularDistanciaKm — Haversine idêntico ao backend', () => {
  it('reproduz as distâncias que a API retorna nas mensagens de erro', () => {
    // Valores conferidos contra o backend rodando: 5,73 km e 0,31 km.
    expect(calcularDistanciaKm(BODOCONGO, CATOLE)).toBe(5.73);
    expect(calcularDistanciaKm(BODOCONGO, UFCG)).toBe(0.31);
  });

  it('é zero quando origem e destino coincidem', () => {
    expect(calcularDistanciaKm(BODOCONGO, BODOCONGO)).toBe(0);
  });
});

describe('calcularValorSugeridoContribuicao — rateio por ocupação estimada', () => {
  it('divide o custo pela ocupação estimada das vagas mais o motorista', () => {
    expect(calcularValorSugeridoContribuicao(BODOCONGO, CATOLE, 3)).toBe(0.96);
    expect(calcularValorSugeridoContribuicao(BODOCONGO, UFCG, 3)).toBe(0.05);
  });

  it('soma os pedágios ao custo de combustível', () => {
    expect(calcularValorSugeridoContribuicao(BODOCONGO, CATOLE, 3, 10)).toBe(4.29);
  });

  it('considera o motorista e usa piso de um passageiro estimado', () => {
    expect(calcularValorSugeridoContribuicao(BODOCONGO, CATOLE, 1)).toBe(1.44);
  });

  it('recalcula a parcela quando a quantidade de vagas muda', () => {
    expect(calcularValorSugeridoContribuicao(BODOCONGO, CATOLE, 2)).toBe(1.44);
    expect(calcularValorSugeridoContribuicao(BODOCONGO, CATOLE, 4)).toBe(0.72);
  });
});

describe('calcularTetoContribuicao — valor sugerido com margem de 15%', () => {
  it('aplica a margem máxima sobre a parcela sugerida por passageiro', () => {
    expect(calcularTetoContribuicao(BODOCONGO, CATOLE, 3)).toBe(1.1);
    expect(calcularTetoContribuicao(BODOCONGO, UFCG, 3)).toBe(0.06);
  });
});

describe('contribuicaoMaxima — permite alcançar o teto em centavos', () => {
  it('preserva tetos com duas casas decimais', () => {
    expect(contribuicaoMaxima(5.73)).toBe(5.73);
    expect(contribuicaoMaxima(15.01)).toBe(15.01);
  });

  it('preserva valores inteiros', () => {
    expect(contribuicaoMaxima(15)).toBe(15);
    expect(contribuicaoMaxima(1)).toBe(1);
  });

  it('aceita valores positivos menores que cinquenta centavos', () => {
    expect(contribuicaoMaxima(0.31)).toBe(0.31);
    expect(contribuicaoMaxima(0.49)).toBe(0.49);
    expect(contribuicaoMaxima(0)).toBe(0);
  });
});

describe('geocodificarEndereco', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejeita texto vazio sem chamar a rede', async () => {
    const { geocodificarEndereco } = await importarServicoDeRede();

    await expect(geocodificarEndereco('   ')).rejects.toThrow(
      'Informe um endereço para localizar.',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('busca, normaliza e retorna o primeiro resultado', async () => {
    fetch.mockResolvedValue(
      respostaJson([
        { display_name: 'Bodocongó, Campina Grande - PB', lat: '-7.2166', lon: '-35.9095' },
      ]),
    );

    const { geocodificarEndereco } = await importarServicoDeRede();
    const endereco = await geocodificarEndereco('Bodocongó');

    expect(endereco).toEqual({
      descricao: 'Bodocongó, Campina Grande - PB',
      latitude: -7.2166,
      longitude: -35.9095,
    });
  });

  it('usa o cache na segunda busca pelo mesmo texto (ignora maiúsculas)', async () => {
    fetch.mockResolvedValue(
      respostaJson([{ display_name: 'UFCG', lat: '-7.2138', lon: '-35.9092' }]),
    );

    const { geocodificarEndereco } = await importarServicoDeRede();
    await geocodificarEndereco('ufcg');
    await geocodificarEndereco('UFCG');

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejeita quando a busca não encontra nenhum endereço', async () => {
    fetch.mockResolvedValue(respostaJson([]));

    const { geocodificarEndereco } = await importarServicoDeRede();

    await expect(geocodificarEndereco('lugar inexistente')).rejects.toThrow(
      'Não foi possível localizar “lugar inexistente”. Informe um endereço mais completo.',
    );
  });

  it('rejeita quando a API responde com erro', async () => {
    fetch.mockResolvedValue(respostaJson(null, { ok: false }));

    const { geocodificarEndereco } = await importarServicoDeRede();

    await expect(geocodificarEndereco('Bodocongó')).rejects.toThrow(
      'O serviço de localização está indisponível. Tente novamente.',
    );
  });

  it('rejeita quando a rede falha, preservando a causa', async () => {
    const erroOriginal = new TypeError('Failed to fetch');
    fetch.mockRejectedValue(erroOriginal);

    const { geocodificarEndereco } = await importarServicoDeRede();

    await expect(geocodificarEndereco('Bodocongó')).rejects.toThrow(
      'Não foi possível localizar o endereço. Verifique sua conexão.',
    );
  });
});

describe('descreverEnderecoPorCoordenadas', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retorna string vazia quando as coordenadas são inválidas, sem chamar a rede', async () => {
    const { descreverEnderecoPorCoordenadas } = await importarServicoDeRede();

    await expect(descreverEnderecoPorCoordenadas({})).resolves.toBe('');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('retorna o display_name da resposta reversa', async () => {
    fetch.mockResolvedValue(respostaJson({ display_name: 'Rua do Cajá, Campina Grande' }));

    const { descreverEnderecoPorCoordenadas } = await importarServicoDeRede();
    const descricao = await descreverEnderecoPorCoordenadas({ latitude: -7.21, longitude: -35.9 });

    expect(descricao).toBe('Rua do Cajá, Campina Grande');
  });

  it('cai para "" quando a API de reverse geocoding falha', async () => {
    fetch.mockResolvedValue(respostaJson(null, { ok: false }));

    const { descreverEnderecoPorCoordenadas } = await importarServicoDeRede();

    await expect(
      descreverEnderecoPorCoordenadas({ latitude: -7.21, longitude: -35.9 }),
    ).resolves.toBe('');
  });

  it('cai para "" quando a rede falha (sem lançar)', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    const { descreverEnderecoPorCoordenadas } = await importarServicoDeRede();

    await expect(
      descreverEnderecoPorCoordenadas({ latitude: -7.21, longitude: -35.9 }),
    ).resolves.toBe('');
  });
});

describe('buscarSugestoesEndereco', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('não busca com menos de 3 caracteres', async () => {
    const { buscarSugestoesEndereco } = await importarServicoDeRede();

    await expect(buscarSugestoesEndereco('bo')).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('busca até 5 sugestões e descarta resultados sem coordenadas válidas', async () => {
    fetch.mockResolvedValue(
      respostaJson([
        { display_name: 'Bodocongó', lat: '-7.2166', lon: '-35.9095' },
        { display_name: '', lat: '-7.2', lon: '-35.9' },
        { display_name: 'Sem coordenada', lat: 'abc', lon: '-35.9' },
      ]),
    );

    const { buscarSugestoesEndereco } = await importarServicoDeRede();
    const sugestoes = await buscarSugestoesEndereco('Bodocongó');

    expect(sugestoes).toEqual([
      { descricao: 'Bodocongó', latitude: -7.2166, longitude: -35.9095 },
    ]);
  });

  it('pesquisa em todo o Brasil sem fixar Campina Grande', async () => {
    fetch.mockResolvedValue(
      respostaJson([{
        display_name: 'Avenida Paulista, São Paulo, São Paulo, Brasil',
        lat: '-23.5614',
        lon: '-46.6559',
      }]),
    );

    const { buscarSugestoesEndereco } = await importarServicoDeRede();
    const resultados = await buscarSugestoesEndereco('Avenida Paulista');
    const url = new URL(fetch.mock.calls[0][0]);

    expect(url.searchParams.get('q')).toBe('Avenida Paulista, Brasil');
    expect(url.searchParams.get('countrycodes')).toBe('br');
    expect(url.searchParams.get('addressdetails')).toBe('1');
    expect(url.searchParams.get('q')).not.toContain('Campina Grande');
    expect(resultados[0]).toEqual({
      descricao: 'Avenida Paulista, São Paulo, São Paulo, Brasil',
      latitude: -23.5614,
      longitude: -46.6559,
    });
  });
});
