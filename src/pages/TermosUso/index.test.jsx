import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const real = await vi.importActual('react-router-dom');
  return { ...real, useNavigate: () => navigateMock };
});

vi.mock('../../services/termsService.js', () => ({
  acceptTerms: vi.fn(),
  getTermsVersion: vi.fn(() => '2.1'),
}));

vi.mock('../../services/sessionStore.js', () => ({
  clearSession: vi.fn(),
}));

import TermosUso from './index.jsx';
import { acceptTerms, getTermsVersion } from '../../services/termsService.js';
import { clearSession } from '../../services/sessionStore.js';

function renderPagina() {
  return render(
    <MemoryRouter>
      <TermosUso />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getTermsVersion.mockReturnValue('2.1');
});

describe('TermosUso', () => {
  it('mostra a versão dos termos', () => {
    renderPagina();

    expect(screen.getByText('Versão 2.1')).toBeInTheDocument();
  });

  it('bloqueia o avanço e mostra erro quando o checkbox não está marcado', async () => {
    const user = userEvent.setup();

    renderPagina();
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));

    expect(
      screen.getByText(
        'Você precisa aceitar os Termos de Uso e a Política de Privacidade para continuar.',
      ),
    ).toBeInTheDocument();
    expect(acceptTerms).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('aceita e navega para /inicio quando o checkbox está marcado', async () => {
    const user = userEvent.setup();

    renderPagina();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));

    expect(acceptTerms).toHaveBeenCalledTimes(1);
    expect(navigateMock).toHaveBeenCalledWith('/inicio');
  });

  it('limpa a mensagem de erro ao marcar o checkbox e tentar de novo', async () => {
    const user = userEvent.setup();

    renderPagina();
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));
    expect(screen.getByText(/precisa aceitar/)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Aceitar e continuar' }));

    expect(screen.queryByText(/precisa aceitar/)).not.toBeInTheDocument();
  });

  it('limpa a sessão e navega para /login ao clicar em Sair', async () => {
    const user = userEvent.setup();

    renderPagina();
    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(navigateMock).toHaveBeenCalledWith('/login');
  });
});
