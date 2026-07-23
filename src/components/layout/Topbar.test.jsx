import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Topbar from './Topbar.jsx';
import { listarNotificacoes } from '../../services/notificationService.js';
import { temMensagensChatNaoLidas } from '../../services/chatService.js';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const real = await vi.importActual('react-router-dom');
  return { ...real, useNavigate: () => navigateMock };
});

vi.mock('../../services/notificationService.js', () => ({
  listarNotificacoes: vi.fn(() => Promise.resolve([])),
}));

vi.mock('../../services/chatService.js', () => ({
  temMensagensChatNaoLidas: vi.fn(() => Promise.resolve(false)),
}));

function renderNaRota(pathname) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <Topbar />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('Topbar', () => {
  it.each([
    '/reservas/42',
    '/reservas/42/chat/7',
    '/minhas-caronas/15/chat/7',
  ])('mostra o voltar global em %s', (rota) => {
    renderNaRota(rota);

    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument();
  });

  it('mantém o voltar global nas demais rotas internas', () => {
    renderNaRota('/historico/42');

    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument();
  });

  it('mostra o alerta visual quando há mensagem de chat não lida', async () => {
    temMensagensChatNaoLidas.mockResolvedValueOnce(true);
    const { container } = renderNaRota('/inicio');

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Notificações e mensagens não lidas' })).toBeInTheDocument();
    });
    expect(container.querySelector('.topbar__badge')).toBeInTheDocument();
  });

  it('mostra o alerta visual quando há notificação não lida', async () => {
    listarNotificacoes.mockResolvedValueOnce([{ id: 1, lida: false }]);
    const { container } = renderNaRota('/inicio');

    await waitFor(() => expect(container.querySelector('.topbar__badge')).toBeInTheDocument());
  });

  it.each(['/inicio', '/buscar-carona', '/ofertar-carona', '/minhas-caronas', '/perfil'])(
    'não mostra o voltar nas rotas-raiz (%s)',
    (rota) => {
      renderNaRota(rota);

      expect(screen.queryByRole('button', { name: 'Voltar' })).not.toBeInTheDocument();
    },
  );

  it('chama navigate(-1) ao clicar em "Voltar"', async () => {
    const user = userEvent.setup();
    renderNaRota('/historico/42');

    await user.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(navigateMock).toHaveBeenCalledWith(-1);
  });

  it('link do sino aponta para /notificacoes e sem alerta não mostra o rótulo de mensagens', () => {
    renderNaRota('/inicio');

    const sino = screen.getByRole('link', { name: 'Notificações' });
    expect(sino).toHaveAttribute('href', '/notificacoes');
  });

  it('o logo leva para /inicio', () => {
    renderNaRota('/historico/42');

    expect(screen.getByRole('link', { name: 'UniCar — página inicial' })).toHaveAttribute(
      'href',
      '/inicio',
    );
  });
});
