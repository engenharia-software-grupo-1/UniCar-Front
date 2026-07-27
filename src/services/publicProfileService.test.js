import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let obterPerfilPublicoUsuario;
const BASE_URL = 'http://localhost:8080';

function respostaJson(data) {
  return {
    ok: true,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: vi.fn().mockResolvedValue(data),
  };
}

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('VITE_ENABLE_MOCKS', 'false');
  vi.stubGlobal('fetch', vi.fn());
  ({ obterPerfilPublicoUsuario } = await import('./publicProfileService.js'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('obterPerfilPublicoUsuario', () => {
  it('consulta o perfil público pelo id real do usuário', async () => {
    fetch.mockResolvedValue(respostaJson({
      id: 42,
      nome: 'Ana Silva',
      curso: 'Computação',
      reputacao: 4.8,
    }));

    await expect(obterPerfilPublicoUsuario(42)).resolves.toMatchObject({
      id: 42,
      nome: 'Ana Silva',
      curso: 'Computação',
      avaliacao: 4.8,
    });
    expect(fetch).toHaveBeenCalledWith(
      `${BASE_URL}/usuarios/42/perfil-publico`,
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });

  it('exibe o curso quando a API o retorna como nomeCurso', async () => {
    fetch.mockResolvedValue(respostaJson({
      id: 42,
      nome: 'Ana Silva',
      nomeCurso: 'Engenharia de Computação',
    }));

    await expect(obterPerfilPublicoUsuario(42)).resolves.toMatchObject({
      curso: 'Engenharia de Computação',
    });
  });

  it('normaliza a URL pública da foto retornada pela API', async () => {
    fetch.mockResolvedValue(respostaJson({
      id: 42,
      nome: 'Ana Silva',
      fotoPerfil: 'https://cdn.exemplo.com/ana.jpg',
    }));

    await expect(obterPerfilPublicoUsuario(42)).resolves.toMatchObject({
      fotoUrl: 'https://cdn.exemplo.com/ana.jpg',
    });
  });

  it('codifica o identificador antes de montar a URL', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 1, nome: 'Ana' }));

    await obterPerfilPublicoUsuario('1/2');

    expect(fetch).toHaveBeenCalledWith(
      `${BASE_URL}/usuarios/1%2F2/perfil-publico`,
      expect.any(Object),
    );
  });

  it('preenche todos os valores padrão quando a API devolve o mínimo possível', async () => {
    fetch.mockResolvedValue(respostaJson({}));

    const perfil = await obterPerfilPublicoUsuario(1);

    expect(perfil).toMatchObject({
      id: '',
      nome: 'Usuário UniCar',
      curso: 'Não informado',
      instituicao: 'UFCG',
      verificado: false,
      avaliacao: 0,
      quantidadeCaronas: 0,
      fotoUrl: '',
      biografia: 'Membro da comunidade UniCar.',
      avaliacoes: [],
    });
    expect(perfil.membroDesde).toBe(new Date().getFullYear());
  });

  it('marca como verificado quando motoristaVerificado vem true', () => {
    fetch.mockResolvedValue(respostaJson({ id: 1, motoristaVerificado: true }));

    return expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({ verificado: true });
  });

  it('mantém a lista de avaliações quando a API devolve um array e ignora quando não é array', async () => {
    fetch.mockResolvedValueOnce(respostaJson({ id: 1, avaliacoes: [{ nota: 5 }] }));
    await expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({
      avaliacoes: [{ nota: 5 }],
    });

    fetch.mockResolvedValueOnce(respostaJson({ id: 1, avaliacoes: 'não é uma lista' }));
    await expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({ avaliacoes: [] });
  });

  it('rejeita a foto quando não é uma URL http(s) bem formada', async () => {
    fetch.mockResolvedValueOnce(respostaJson({ id: 1, fotoUrl: 'ftp://cdn.exemplo.com/ana.jpg' }));
    await expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({ fotoUrl: '' });

    fetch.mockResolvedValueOnce(respostaJson({ id: 1, fotoUrl: 'https://cdn.exemplo.com/ana.jpg com espaço' }));
    await expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({ fotoUrl: '' });
  });

  it('aceita http (sem "s") como protocolo válido para a foto', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 1, fotoUrl: 'http://cdn.exemplo.com/ana.jpg' }));

    await expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({
      fotoUrl: 'http://cdn.exemplo.com/ana.jpg',
    });
  });

  it('rejeita a foto quando "https://" não está no início do valor', async () => {
    fetch.mockResolvedValue(respostaJson({ id: 1, fotoUrl: 'xhttps://cdn.exemplo.com/ana.jpg' }));

    await expect(obterPerfilPublicoUsuario(1)).resolves.toMatchObject({ fotoUrl: '' });
  });
});
