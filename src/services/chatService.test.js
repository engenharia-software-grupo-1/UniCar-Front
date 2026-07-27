import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BASE_URL = 'http://localhost:8080';
let chatService;

function respostaJson(body, { status = 200 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  };
}

beforeEach(async () => {
  sessionStorage.setItem('unicar.session', JSON.stringify({ token: 'token', usuario: { id: 1 } }));
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', BASE_URL);
  vi.stubGlobal('fetch', vi.fn());
  chatService = await import('./chatService.js');
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('chatService', () => {
  it('localiza o chat pelo id da reserva', async () => {
    fetch.mockResolvedValue(respostaJson([
      { id: 8, reservaId: 20 },
      { id: 9, reservaId: 77, nomeParticipante: 'João' },
    ]));

    await expect(chatService.obterChatDaReserva(77)).resolves.toMatchObject({ id: 9 });
    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/chats`);
  });

  it('carrega e normaliza mensagens', async () => {
    fetch.mockResolvedValue(respostaJson([
      { id: 1, remetenteId: 5, conteudo: 'Olá', lida: false, dataEnvio: '2026-07-19T10:00:00' },
    ]));

    await expect(chatService.listarMensagensChat(9)).resolves.toEqual([
      { id: 1, remetenteId: 5, texto: 'Olá', lida: false, dataEnvio: '2026-07-19T10:00:00' },
    ]);
    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/chats/9/mensagens`);
  });

  it('envia o corpo esperado pelo backend', async () => {
    fetch.mockResolvedValue(respostaJson(
      { id: 2, remetenteId: 1, conteudo: 'Cheguei', lida: false, dataEnvio: '2026-07-19T10:01:00' },
      { status: 201 },
    ));

    await chatService.enviarMensagemChat(9, 'Cheguei');

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${BASE_URL}/chats/9/mensagens`);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ conteudo: 'Cheguei' });
  });

  it('marca as mensagens como lidas', async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 204,
      headers: { get: () => null },
    });

    await chatService.marcarMensagensComoLidas(9);

    expect(fetch.mock.calls[0][0]).toBe(`${BASE_URL}/chats/9/lidas`);
    expect(fetch.mock.calls[0][1].method).toBe('PATCH');
  });

  it('identifica mensagem não lida recebida de outro usuário', async () => {
    fetch
      .mockResolvedValueOnce(respostaJson([{ id: 9 }]))
      .mockResolvedValueOnce(respostaJson([
        { id: 1, remetenteId: 5, conteudo: 'Olá', lida: false },
        { id: 2, remetenteId: 1, conteudo: 'Minha mensagem', lida: false },
      ]));

    await expect(chatService.temMensagensChatNaoLidas()).resolves.toBe(true);
  });

  it('monta um alerta para a central de notificações', async () => {
    fetch.mockResolvedValueOnce(respostaJson([{
      id: 9,
      reservaId: 77,
      nomeParticipante: 'Marina',
      ultimaMensagem: 'Estou chegando.',
      dataUltimaMensagem: '2026-07-19T10:00:00',
      mensagensNaoLidas: 1,
    }]));

    await expect(chatService.listarAlertasChatNaoLidas()).resolves.toMatchObject([{
      chatId: 9,
      titulo: 'Nova mensagem de Marina',
      mensagem: 'Estou chegando.',
      tipo: 'chat',
    }]);
  });

  it('não tem mensagens não lidas quando não há nenhum alerta', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 9, mensagensNaoLidas: 0 }]));

    await expect(chatService.temMensagensChatNaoLidas()).resolves.toBe(false);
  });

  it('lança 404 quando não existe chat para a reserva informada', async () => {
    fetch.mockResolvedValue(respostaJson([{ id: 8, reservaId: 20 }]));

    await expect(chatService.obterChatDaReserva(999)).rejects.toMatchObject({
      message: 'Chat não encontrado para esta reserva.',
      status: 404,
    });
  });

  describe('listarAlertasChatNaoLidas — casos extras', () => {
    it('retorna lista vazia sem chamar a rede quando não há usuário autenticado', async () => {
      sessionStorage.clear();

      await expect(chatService.listarAlertasChatNaoLidas()).resolves.toEqual([]);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('calcula a quantidade a partir das mensagens quando mensagensNaoLidas não é numérico', async () => {
      fetch
        .mockResolvedValueOnce(respostaJson([{ id: 9, reservaId: 77, nomeParticipante: 'Marina' }]))
        .mockResolvedValueOnce(respostaJson([
          { id: 1, remetenteId: 5, conteudo: 'Oi', lida: false, dataEnvio: '2026-07-19T09:00:00' },
          { id: 2, remetenteId: 5, conteudo: 'Chegando', lida: false, dataEnvio: '2026-07-19T09:05:00' },
          { id: 3, remetenteId: 1, conteudo: 'Minha msg', lida: false },
        ]));

      const [alerta] = await chatService.listarAlertasChatNaoLidas();

      expect(alerta.mensagem).toBe('Chegando');
      expect(alerta.dataHora).toBe('2026-07-19T09:05:00');
    });

    it('usa o texto no plural quando não há mensagem para mostrar e há mais de uma não lida', async () => {
      fetch
        .mockResolvedValueOnce(respostaJson([{ id: 9, reservaId: 77, nomeParticipante: 'Marina' }]))
        .mockResolvedValueOnce(respostaJson([
          { id: 1, remetenteId: 5, conteudo: '', lida: false },
          { id: 2, remetenteId: 5, conteudo: '', lida: false },
        ]));

      const [alerta] = await chatService.listarAlertasChatNaoLidas();

      expect(alerta.mensagem).toBe('Você recebeu 2 novas mensagens.');
    });

    it('filtra chats sem nenhuma mensagem não lida', async () => {
      fetch.mockResolvedValueOnce(respostaJson([{ id: 9, reservaId: 77, mensagensNaoLidas: 0 }]));

      await expect(chatService.listarAlertasChatNaoLidas()).resolves.toEqual([]);
    });

    it('ignora chats sem id', async () => {
      fetch.mockResolvedValueOnce(respostaJson([{ reservaId: 77, mensagensNaoLidas: 3 }]));

      await expect(chatService.listarAlertasChatNaoLidas()).resolves.toEqual([]);
    });
  });

  describe('listarChats', () => {
    it('enriquece cada chat com a última mensagem e calcula as não lidas', async () => {
      fetch.mockImplementation((url) => {
        if (url.endsWith('/chats')) {
          return Promise.resolve(respostaJson([
            { id: 9, reservaId: 77, nomeParticipante: 'Marina' },
          ]));
        }
        if (url.endsWith('/chats/9/mensagens')) {
          return Promise.resolve(respostaJson([
            { id: 1, remetenteId: 5, conteudo: 'Oi', lida: false, dataEnvio: '2026-07-19T09:00:00' },
            { id: 2, remetenteId: 1, conteudo: 'Oii', lida: true, dataEnvio: '2026-07-19T09:01:00' },
          ]));
        }
        if (url.endsWith('/reservas/77')) {
          return Promise.resolve(respostaJson({
            carona: { id: 3, origem: 'Bodocongó', destino: 'UFCG' },
          }));
        }
        throw new Error(`URL inesperada: ${url}`);
      });

      const [chat] = await chatService.listarChats();

      expect(chat).toMatchObject({
        id: 9,
        caronaId: 3,
        nomeParticipante: 'Marina',
        origem: 'Bodocongó',
        destino: 'UFCG',
        ultimaMensagem: 'Oii',
        mensagensNaoLidas: 1,
      });
    });

    it('ordena os chats pela mensagem mais recente primeiro', async () => {
      fetch.mockImplementation((url) => {
        if (url.endsWith('/chats')) {
          return Promise.resolve(respostaJson([
            { id: 1, reservaId: 10, nomeParticipante: 'Antigo' },
            { id: 2, reservaId: 20, nomeParticipante: 'Recente' },
          ]));
        }
        if (url.endsWith('/chats/1/mensagens')) {
          return Promise.resolve(respostaJson([
            { id: 1, remetenteId: 1, conteudo: 'Oi', lida: true, dataEnvio: '2026-07-01T09:00:00' },
          ]));
        }
        if (url.endsWith('/chats/2/mensagens')) {
          return Promise.resolve(respostaJson([
            { id: 2, remetenteId: 1, conteudo: 'Oi', lida: true, dataEnvio: '2026-07-19T09:00:00' },
          ]));
        }
        if (url.includes('/reservas/')) {
          return Promise.reject(new Error('sem reserva'));
        }
        throw new Error(`URL inesperada: ${url}`);
      });

      const chats = await chatService.listarChats();

      expect(chats.map((chat) => chat.id)).toEqual([2, 1]);
    });

    it('usa o fallback de mensagensNaoLidas do resumo quando ainda não há mensagens', async () => {
      fetch.mockImplementation((url) => {
        if (url.endsWith('/chats')) {
          return Promise.resolve(respostaJson([
            { id: 5, reservaId: 50, nomeParticipante: 'Sem mensagens', mensagensNaoLidas: 3 },
          ]));
        }
        if (url.endsWith('/chats/5/mensagens')) {
          return Promise.resolve(respostaJson([]));
        }
        if (url.includes('/reservas/')) {
          return Promise.reject(new Error('sem reserva'));
        }
        throw new Error(`URL inesperada: ${url}`);
      });

      const [chat] = await chatService.listarChats();

      expect(chat.mensagensNaoLidas).toBe(3);
      expect(chat.ultimaMensagem).toBe('Clique para abrir a conversa');
    });
  });
});
