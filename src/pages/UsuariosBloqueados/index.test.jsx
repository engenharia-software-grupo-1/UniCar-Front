import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const real = await vi.importActual('react-router-dom');
  return { ...real, useNavigate: () => navigateMock };
});

vi.mock('../../services/blockUserService.js', () => ({
  listarUsuariosBloqueados: vi.fn(),
  desbloquearUsuario: vi.fn(),
}));

vi.mock('../../services/authService.js', () => ({
  logout: vi.fn(),
}));

import UsuariosBloqueados from './index.jsx';
import {
  desbloquearUsuario,
  listarUsuariosBloqueados,
} from '../../services/blockUserService.js';
import { logout } from '../../services/authService.js';

function renderPagina() {
  return render(
    <MemoryRouter>
      <UsuariosBloqueados />
    </MemoryRouter>,
  );
}

const USUARIO = {
  id: 9,
  name: 'Beatriz Souza',
  course: 'Direito',
  blockedAt: '10/07/2026',
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('UsuariosBloqueados — carregamento', () => {
  it('mostra o estado de carregando antes da lista chegar', () => {
    listarUsuariosBloqueados.mockReturnValue(new Promise(() => {}));

    renderPagina();

    expect(screen.getByText('Carregando usuários bloqueados...')).toBeInTheDocument();
  });

  it('mostra o estado vazio quando não há ninguém bloqueado', async () => {
    listarUsuariosBloqueados.mockResolvedValue([]);

    renderPagina();

    expect(await screen.findByText('Nenhum usuário bloqueado')).toBeInTheDocument();
    expect(screen.getByText('0 usuários bloqueados')).toBeInTheDocument();
  });

  it('usa o singular quando há exatamente 1 usuário bloqueado', async () => {
    listarUsuariosBloqueados.mockResolvedValue([USUARIO]);

    renderPagina();

    expect(await screen.findByText('1 usuário bloqueado')).toBeInTheDocument();
    expect(screen.getByText('Beatriz Souza')).toBeInTheDocument();
  });

  it('usa o plural quando há mais de 1 usuário bloqueado', async () => {
    listarUsuariosBloqueados.mockResolvedValue([USUARIO, { ...USUARIO, id: 10, name: 'Rafael Lima' }]);

    renderPagina();

    expect(await screen.findByText('2 usuários bloqueados')).toBeInTheDocument();
  });

  it('mostra a mensagem de erro quando a listagem falha por um motivo comum', async () => {
    listarUsuariosBloqueados.mockRejectedValue(new Error('Servidor indisponível'));

    renderPagina();

    expect(await screen.findByRole('alert')).toHaveTextContent('Servidor indisponível');
  });

  it('desloga e redireciona para "/" quando o erro é de autenticação', async () => {
    listarUsuariosBloqueados.mockRejectedValue(new Error('Usuário não autenticado'));
    logout.mockResolvedValue();

    renderPagina();

    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(navigateMock).toHaveBeenCalledWith('/', { replace: true });
  });
});

describe('UsuariosBloqueados — desbloqueio', () => {
  it('desbloqueia o usuário selecionado e mostra a mensagem de sucesso', async () => {
    const user = userEvent.setup();
    listarUsuariosBloqueados.mockResolvedValue([USUARIO]);
    desbloquearUsuario.mockResolvedValue();

    renderPagina();
    await screen.findByText('Beatriz Souza');

    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => expect(desbloquearUsuario).toHaveBeenCalledWith(9));
    expect(await screen.findByRole('status')).toHaveTextContent('Beatriz Souza foi desbloqueado.');
    expect(screen.queryByText('Beatriz Souza')).not.toBeInTheDocument();
  });

  it('cancela o desbloqueio sem chamar o serviço', async () => {
    const user = userEvent.setup();
    listarUsuariosBloqueados.mockResolvedValue([USUARIO]);

    renderPagina();
    await screen.findByText('Beatriz Souza');

    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(desbloquearUsuario).not.toHaveBeenCalled();
    expect(screen.getByText('Beatriz Souza')).toBeInTheDocument();
  });

  it('mostra a mensagem de erro quando o desbloqueio falha', async () => {
    const user = userEvent.setup();
    listarUsuariosBloqueados.mockResolvedValue([USUARIO]);
    desbloquearUsuario.mockRejectedValue(new Error('Não foi possível desbloquear agora.'));

    renderPagina();
    await screen.findByText('Beatriz Souza');

    await user.click(screen.getByRole('button', { name: 'Desbloquear' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Desbloquear' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível desbloquear agora.');
  });
});
