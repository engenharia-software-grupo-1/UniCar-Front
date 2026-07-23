import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../services/historicoDetalhesService.js', () => ({
  obterDetalhesHistorico: vi.fn(),
}));

vi.mock('../../services/authService.js', () => ({
  getSession: vi.fn(),
}));

vi.mock('../../components/common/MapaTrajeto.jsx', () => ({
  default: () => <div data-testid="mapa-trajeto" />,
}));

import HistoricoDetalhes from './index.jsx';
import { obterDetalhesHistorico } from '../../services/historicoDetalhesService.js';
import { getSession } from '../../services/authService.js';

function renderPagina({ id = '10', state } = {}) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/historico/${id}`, state }]}>
      <Routes>
        <Route path="/historico/:id" element={<HistoricoDetalhes />} />
      </Routes>
    </MemoryRouter>,
  );
}

const DETALHE_BASE = {
  status: 'FINALIZADA',
  origem: 'Bodocongó',
  destino: 'UFCG',
  dataHoraSaida: '2026-06-20T13:30:00',
  dataHoraChegada: '2026-06-20T14:00:00',
  valor: 5,
  motorista: { id: 1, nome: 'João Silva' },
  veiculo: { modelo: 'Onix', cor: 'Prata', placa: 'ABC1D23' },
  reservas: [{ id: 100, nome: 'Ana Clara', status: 'CONFIRMADA', vagas: 1 }],
  paradas: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockReturnValue({ usuario: { id: 2 } });
});

describe('HistoricoDetalhes — carregamento', () => {
  it('mostra "Carregando detalhes..." antes dos dados chegarem', () => {
    obterDetalhesHistorico.mockReturnValue(new Promise(() => {}));

    renderPagina();

    expect(screen.getByText('Carregando detalhes...')).toBeInTheDocument();
  });

  it('mostra a tela de acesso negado em erro 403', async () => {
    const erro = new Error('Acesso negado');
    erro.status = 403;
    obterDetalhesHistorico.mockRejectedValue(erro);

    renderPagina();

    expect(await screen.findByText('Erro 403')).toBeInTheDocument();
    expect(screen.getByText('Acesso negado')).toBeInTheDocument();
  });

  it('mostra uma tela de erro genérica para outros status', async () => {
    const erro = new Error('Carona não encontrada');
    erro.status = 404;
    obterDetalhesHistorico.mockRejectedValue(erro);

    renderPagina();

    expect(await screen.findByText('Não foi possível carregar')).toBeInTheDocument();
    expect(screen.getByText('Carona não encontrada')).toBeInTheDocument();
  });
});

describe('HistoricoDetalhes — conteúdo', () => {
  it('mostra "Carona concluída" quando finalizada/confirmada, com o mapa do trajeto', async () => {
    obterDetalhesHistorico.mockResolvedValue(DETALHE_BASE);

    renderPagina();

    expect(await screen.findByText('Carona concluída')).toBeInTheDocument();
    expect(screen.getByTestId('mapa-trajeto')).toBeInTheDocument();
  });

  it('mostra "Carona cancelada" para status cancelada/recusada', async () => {
    obterDetalhesHistorico.mockResolvedValue({ ...DETALHE_BASE, status: 'CANCELADA' });

    renderPagina();

    expect(await screen.findByText('Carona cancelada')).toBeInTheDocument();
  });

  it('identifica o papel como motorista quando o id da sessão bate com o do motorista', async () => {
    getSession.mockReturnValue({ usuario: { id: 1 } });
    obterDetalhesHistorico.mockResolvedValue(DETALHE_BASE);

    renderPagina();

    expect(await screen.findByText('Você foi motorista')).toBeInTheDocument();
  });

  it('identifica o papel como passageiro quando o papel vem por navegação', async () => {
    obterDetalhesHistorico.mockResolvedValue(DETALHE_BASE);

    renderPagina({ state: { papel: 'passageiro' } });

    expect(await screen.findByText('Você foi passageiro')).toBeInTheDocument();
  });

  it('mostra o valor formatado em reais', async () => {
    obterDetalhesHistorico.mockResolvedValue(DETALHE_BASE);

    renderPagina();

    await screen.findByText('Carona concluída');
    expect(screen.getByText(/R\$\s5,00/)).toBeInTheDocument();
  });

  it('lista os pontos de parada quando existem', async () => {
    obterDetalhesHistorico.mockResolvedValue({
      ...DETALHE_BASE,
      paradas: ['Terminal de Integração', 'Campus II'],
    });

    renderPagina();

    expect(await screen.findByText('Terminal de Integração')).toBeInTheDocument();
    expect(screen.getByText('Campus II')).toBeInTheDocument();
  });

  it('não mostra a seção de paradas quando não há nenhuma', async () => {
    obterDetalhesHistorico.mockResolvedValue(DETALHE_BASE);

    renderPagina();

    await screen.findByText('Carona concluída');
    expect(screen.queryByText('Pontos de parada')).not.toBeInTheDocument();
  });

  it('mostra a contagem e o status das reservas', async () => {
    obterDetalhesHistorico.mockResolvedValue(DETALHE_BASE);

    renderPagina();

    expect(await screen.findByText('Reservas (1)')).toBeInTheDocument();
    expect(screen.getByText('Ana Clara')).toBeInTheDocument();
    expect(screen.getByText('Confirmado')).toBeInTheDocument();
  });
});
