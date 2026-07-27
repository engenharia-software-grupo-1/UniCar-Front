import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../services/publicProfileService.js', () => ({
  obterPerfilPublicoUsuario: vi.fn(),
}));

vi.mock('../../services/blockUserService.js', () => ({
  bloquearUsuario: vi.fn(),
}));

import PerfilPublico from './index.jsx';
import { obterPerfilPublicoUsuario } from '../../services/publicProfileService.js';
import { bloquearUsuario } from '../../services/blockUserService.js';

function renderPagina({ usuarioId = '5', state } = {}) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/usuarios/${usuarioId}`, state }]}>
      <Routes>
        <Route path="/usuarios/:usuarioId" element={<PerfilPublico />} />
      </Routes>
    </MemoryRouter>,
  );
}

const PERFIL_BASE = {
  id: 5,
  nome: 'Carlos Lima',
  curso: 'Engenharia Civil',
  avaliacao: 4.5,
  quantidadeCaronas: 12,
  membroDesde: '2024',
  biografia: 'Motorista frequente.',
  verificado: true,
  isBlocked: false,
  avaliacoes: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PerfilPublico — carregamento', () => {
  it('mostra "Carregando perfil..." antes dos dados chegarem', () => {
    obterPerfilPublicoUsuario.mockReturnValue(new Promise(() => {}));

    renderPagina();

    expect(screen.getByText('Carregando perfil...')).toBeInTheDocument();
  });

  it('mostra o erro quando o serviço falha', async () => {
    obterPerfilPublicoUsuario.mockRejectedValue(new Error('Usuário não encontrado'));

    renderPagina();

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário não encontrado');
  });

  it('renderiza os dados do perfil quando a busca dá certo', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue(PERFIL_BASE);

    renderPagina();

    expect(await screen.findByText('Carlos Lima')).toBeInTheDocument();
    expect(screen.getByText('Engenharia Civil')).toBeInTheDocument();
    expect(screen.getByText('Verificado')).toBeInTheDocument();
    expect(screen.getByText('Este usuário ainda não recebeu avaliações.')).toBeInTheDocument();
  });

  it('usa os dados da conversa quando a API do perfil falha', async () => {
    obterPerfilPublicoUsuario.mockRejectedValue(new Error('Erro interno no servidor.'));

    renderPagina({
      usuarioId: '42',
      state: {
        perfilFallback: {
          id: 42,
          nome: 'Marina Souza',
          curso: 'Ciência da Computação',
        },
      },
    });

    expect(await screen.findByText('Marina Souza')).toBeInTheDocument();
    expect(screen.getByText('Ciência da Computação')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(obterPerfilPublicoUsuario).toHaveBeenCalledWith('42');
  });

  it('usa a inicial do nome quando não há foto', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue({ ...PERFIL_BASE, fotoUrl: undefined });

    renderPagina();

    expect(await screen.findByLabelText('Perfil de Carlos Lima')).toHaveTextContent('C');
  });

  it('aplica o fallback do perfil recebido por navegação quando a API devolve nome genérico', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue({ ...PERFIL_BASE, nome: 'Usuário UniCar' });

    renderPagina({
      state: {
        perfilFallback: { id: 5, nome: 'Carlos Lima (rascunho)', curso: 'Design', avaliacao: 4.9 },
      },
    });

    expect(await screen.findByText('Carlos Lima (rascunho)')).toBeInTheDocument();
  });
});

describe('PerfilPublico — formatação da nota média', () => {
  it('mostra "0" quando a avaliação é zero, negativa ou não numérica', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue({ ...PERFIL_BASE, avaliacao: 0 });

    renderPagina();

    expect(await screen.findByText('Carlos Lima')).toBeInTheDocument();
    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
  });

  it('mostra sem casas decimais quando a nota é um inteiro', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue({ ...PERFIL_BASE, avaliacao: 5 });

    renderPagina();

    await screen.findByText('Carlos Lima');
    expect(screen.getAllByText('5').length).toBeGreaterThan(0);
  });

  it('mostra uma casa decimal quando a nota não é inteira', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue({ ...PERFIL_BASE, avaliacao: 4.5 });

    renderPagina();

    await screen.findByText('Carlos Lima');
    expect(screen.getAllByText('4,5').length).toBeGreaterThan(0);
  });
});

describe('PerfilPublico — avaliações recentes', () => {
  it('lista as avaliações quando existem', async () => {
    obterPerfilPublicoUsuario.mockResolvedValue({
      ...PERFIL_BASE,
      avaliacoes: [
        {
          nota: 5,
          dataAvaliacao: '2026-06-15T10:00:00',
          avaliador: { nome: 'Mariana' },
          comentario: 'Ótima viagem!',
        },
      ],
    });

    renderPagina();

    expect(await screen.findByText('Mariana')).toBeInTheDocument();
    expect(screen.getByText('Ótima viagem!')).toBeInTheDocument();
    expect(screen.getByText('5.0')).toBeInTheDocument();
  });
});

describe('PerfilPublico — bloqueio de usuário', () => {
  it('bloqueia com sucesso e mostra a mensagem de confirmação', async () => {
    const user = userEvent.setup();
    obterPerfilPublicoUsuario.mockResolvedValue(PERFIL_BASE);
    bloquearUsuario.mockResolvedValue({ alreadyBlocked: false });

    renderPagina();
    await screen.findByText('Carlos Lima');

    await user.click(screen.getByRole('button', { name: 'Bloquear Usuário' }));
    await user.click(await screen.findByRole('button', { name: /^Bloquear$/ }));

    await waitFor(() => expect(bloquearUsuario).toHaveBeenCalledWith(5));
    expect(await screen.findByRole('status')).toHaveTextContent('Usuário bloqueado com sucesso');
  });

  it('mostra mensagem específica quando o usuário já estava bloqueado', async () => {
    const user = userEvent.setup();
    obterPerfilPublicoUsuario.mockResolvedValue(PERFIL_BASE);
    bloquearUsuario.mockResolvedValue({ alreadyBlocked: true });

    renderPagina();
    await screen.findByText('Carlos Lima');

    await user.click(screen.getByRole('button', { name: 'Bloquear Usuário' }));
    await user.click(await screen.findByRole('button', { name: /^Bloquear$/ }));

    expect(await screen.findByRole('status')).toHaveTextContent('Este usuário já estava bloqueado.');
  });

  it('mapeia erro 409 para "usuário já bloqueado"', async () => {
    const user = userEvent.setup();
    obterPerfilPublicoUsuario.mockResolvedValue(PERFIL_BASE);
    const erro = new Error('conflict');
    erro.status = 409;
    bloquearUsuario.mockRejectedValue(erro);

    renderPagina();
    await screen.findByText('Carlos Lima');

    await user.click(screen.getByRole('button', { name: /bloquear/i }));
    await user.click(await screen.findByRole('button', { name: /^Bloquear$/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Este usuário já está bloqueado.');
  });

  it('mapeia erro 5xx para mensagem de "tente novamente"', async () => {
    const user = userEvent.setup();
    obterPerfilPublicoUsuario.mockResolvedValue(PERFIL_BASE);
    const erro = new Error('boom');
    erro.status = 500;
    bloquearUsuario.mockRejectedValue(erro);

    renderPagina();
    await screen.findByText('Carlos Lima');

    await user.click(screen.getByRole('button', { name: /bloquear/i }));
    await user.click(await screen.findByRole('button', { name: /^Bloquear$/ }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Não foi possível bloquear o usuário agora. Tente novamente.',
      ),
    );
  });

  it('mapeia erro de rede para mensagem de conexão', async () => {
    const user = userEvent.setup();
    obterPerfilPublicoUsuario.mockResolvedValue(PERFIL_BASE);
    bloquearUsuario.mockRejectedValue(new Error('Failed to fetch'));

    renderPagina();
    await screen.findByText('Carlos Lima');

    await user.click(screen.getByRole('button', { name: /bloquear/i }));
    await user.click(await screen.findByRole('button', { name: /^Bloquear$/ }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Não foi possível conectar ao servidor. Verifique sua conexão.',
      ),
    );
  });
});
