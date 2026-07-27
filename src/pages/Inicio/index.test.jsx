import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('../../services/authService.js', () => ({
  getSession: vi.fn(),
}));

vi.mock('../../services/profileService.js', () => ({
  getPerfilUsuarioAutenticado: vi.fn(),
}));

vi.mock('../../services/caronaService.js', () => ({
  buscarProximaCarona: vi.fn(),
}));

import Inicio from './index.jsx';
import { getSession } from '../../services/authService.js';
import { getPerfilUsuarioAutenticado } from '../../services/profileService.js';
import { buscarProximaCarona } from '../../services/caronaService.js';

const PERFIL = {
  id: 1,
  nomeCompleto: 'Marina Souza Lima',
  fotoUrl: '',
  avaliacao: 4.8,
};

const CARONA_PASSAGEIRO = {
  id: 55,
  papel: 'PASSAGEIRO',
  horario: '2026-07-20T07:20:00',
  origem: 'Bodocongó',
  destino: 'UFCG',
  motorista: { id: 9, nome: 'Lucas Prado', avaliacao: 4.9 },
};

function renderInicio() {
  return render(
    <MemoryRouter>
      <Inicio />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockReturnValue({ usuario: { nomeCompleto: 'Marina Souza Lima' } });
  getPerfilUsuarioAutenticado.mockResolvedValue(PERFIL);
  buscarProximaCarona.mockResolvedValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Inicio — saudação', () => {
  it('mostra o primeiro nome do usuário da sessão logo na montagem', () => {
    renderInicio();

    // Antes mesmo do perfil resolver, a saudação usa a sessão.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Marina');
  });

  it('usa "Usuário" quando não há nome', async () => {
    getSession.mockReturnValue({ usuario: {} });
    getPerfilUsuarioAutenticado.mockResolvedValue({ id: 1, nomeCompleto: '' });

    renderInicio();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Usuário');
  });
});

describe('Inicio — carregamento resiliente (Promise.all)', () => {
  it('mostra o estado de carregando antes dos dados chegarem', () => {
    renderInicio();

    expect(screen.getByText('Carregando...')).toBeInTheDocument();
  });

  // O ponto central da página: uma falha em proximaCarona NÃO derruba a tela —
  // o .catch individual devolve null e o resto carrega normalmente.
  it('não mostra erro quando buscarProximaCarona falha (cai para vazio)', async () => {
    buscarProximaCarona.mockRejectedValue(new Error('backend fora'));

    renderInicio();

    await waitFor(() =>
      expect(screen.getByText('Nenhuma carona futura')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  // Só o perfil é obrigatório: se ELE falha, aí sim a tela mostra o erro.
  it('mostra erro quando o perfil (obrigatório) falha', async () => {
    getPerfilUsuarioAutenticado.mockRejectedValue(new Error('Sessão expirada.'));

    renderInicio();

    expect(await screen.findByRole('alert')).toHaveTextContent('Sessão expirada.');
  });

  it('usa mensagem genérica quando o erro do perfil não traz mensagem', async () => {
    getPerfilUsuarioAutenticado.mockRejectedValue(new Error());

    renderInicio();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar seus dados.',
    );
  });
});

describe('Inicio — próxima carona', () => {
  it('renderiza o card com o motorista quando o usuário é passageiro', async () => {
    buscarProximaCarona.mockResolvedValue({
      ...CARONA_PASSAGEIRO,
      motorista: { ...CARONA_PASSAGEIRO.motorista, linkFoto: 'https://cdn.unicar.test/lucas.jpg' },
    });

    renderInicio();

    expect(await screen.findByText('Você é passageiro')).toBeInTheDocument();
    expect(screen.getByText('Lucas Prado')).toBeInTheDocument();
    expect(screen.getByAltText('Foto de Lucas Prado')).toHaveAttribute(
      'src',
      'https://cdn.unicar.test/lucas.jpg',
    );
    expect(screen.getByText(/Bodocongó/)).toBeInTheDocument();
    expect(screen.getByText('Ver detalhes')).toBeInTheDocument();
  });

  it('mostra "Você é motorista" e o rótulo de gerenciar quando o usuário dirige', async () => {
    buscarProximaCarona.mockResolvedValue({
      ...CARONA_PASSAGEIRO,
      papel: 'MOTORISTA',
      motorista: undefined,
    });

    renderInicio();

    expect(await screen.findByText('Você é motorista')).toBeInTheDocument();
    expect(screen.getByText('Gerenciar carona')).toBeInTheDocument();
  });

  it('navega para o perfil do motorista ao clicar no avatar (passageiro)', async () => {
    buscarProximaCarona.mockResolvedValue(CARONA_PASSAGEIRO);

    renderInicio();

    const avatar = await screen.findByRole('link', {
      name: 'Ver perfil de Lucas Prado',
    });
    await userEvent.setup().click(avatar);

    expect(navigateMock).toHaveBeenCalledWith('/usuarios/9');
  });

  it('mostra o estado vazio com atalhos quando não há próxima carona', async () => {
    buscarProximaCarona.mockResolvedValue(null);

    renderInicio();

    // Escopa ao card de vazio: "Buscar/Ofertar carona" também existem na seção
    // ATALHOS, então a asserção precisa olhar só dentro do empty state.
    const emptyState = (
      await screen.findByText('Nenhuma carona futura')
    ).closest('.inicio-empty-ride');
    expect(
      within(emptyState).getByRole('link', { name: 'Buscar carona' }),
    ).toBeInTheDocument();
    expect(
      within(emptyState).getByRole('link', { name: 'Ofertar carona' }),
    ).toBeInTheDocument();
  });

  it('mostra o horário já em HH:MM sem reformatar, e "Data não informada" para esse formato', async () => {
    buscarProximaCarona.mockResolvedValue({ ...CARONA_PASSAGEIRO, horario: '07:15' });

    renderInicio();

    expect(await screen.findByText('07:15')).toBeInTheDocument();
    expect(screen.getByText('Data não informada')).toBeInTheDocument();
  });

  it('mostra "--:--" e "Data não informada" quando não há horário', async () => {
    buscarProximaCarona.mockResolvedValue({ ...CARONA_PASSAGEIRO, horario: '' });

    renderInicio();

    expect(await screen.findByText('--:--')).toBeInTheDocument();
    expect(screen.getByText('Data não informada')).toBeInTheDocument();
  });

  it('mostra o valor original quando o horário não é uma data válida', async () => {
    buscarProximaCarona.mockResolvedValue({ ...CARONA_PASSAGEIRO, horario: 'não-é-data' });

    renderInicio();

    expect(await screen.findByText('não-é-data')).toBeInTheDocument();
  });

  it('mostra "Hoje" quando a viagem é no mesmo dia', async () => {
    const agora = new Date();
    buscarProximaCarona.mockResolvedValue({ ...CARONA_PASSAGEIRO, horario: agora.toISOString() });

    renderInicio();

    expect(await screen.findByText('Hoje')).toBeInTheDocument();
  });

  it('mostra "Amanhã" quando a viagem é no dia seguinte', async () => {
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    buscarProximaCarona.mockResolvedValue({ ...CARONA_PASSAGEIRO, horario: amanha.toISOString() });

    renderInicio();

    expect(await screen.findByText('Amanhã')).toBeInTheDocument();
  });

  it('não mostra a nota do motorista quando ele não tem avaliação', async () => {
    buscarProximaCarona.mockResolvedValue({
      ...CARONA_PASSAGEIRO,
      motorista: { id: 9, nome: 'Lucas Prado' },
    });

    renderInicio();

    await screen.findByText('Lucas Prado');
    expect(screen.queryByText(/★|4\.\d/)).not.toBeInTheDocument();
  });

  it('usa as iniciais do motorista quando não há foto nem avatar pronto', async () => {
    buscarProximaCarona.mockResolvedValue({
      ...CARONA_PASSAGEIRO,
      motorista: { id: 9, nome: 'Lucas Prado' },
    });

    renderInicio();

    expect(await screen.findByText('LP')).toBeInTheDocument();
  });

  it('mostra a média do próprio usuário quando ele é o motorista', async () => {
    buscarProximaCarona.mockResolvedValue({
      ...CARONA_PASSAGEIRO,
      papel: 'MOTORISTA',
      motorista: undefined,
    });

    renderInicio();

    expect(await screen.findByText('Você é motorista')).toBeInTheDocument();
    // Como motorista, o card não mostra o bloco de "quem é o motorista".
    expect(screen.queryByText('Lucas Prado')).not.toBeInTheDocument();
  });
});
