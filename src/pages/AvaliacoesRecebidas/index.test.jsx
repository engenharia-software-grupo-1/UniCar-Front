import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../services/avaliacaoService.js', () => ({
  criarAvaliacao: vi.fn(),
  listarAvaliacoesPendentes: vi.fn(),
  listarAvaliacoesRecebidas: vi.fn(),
}));

vi.mock('../../services/historicoCaronasService.js', () => ({
  listarHistoricoComoMotorista: vi.fn(),
}));

vi.mock('../../services/historicoPassageiroService.js', () => ({
  listarHistoricoComoPassageiro: vi.fn(),
}));

import AvaliacoesRecebidas from './index.jsx';
import {
  criarAvaliacao,
  listarAvaliacoesPendentes,
  listarAvaliacoesRecebidas,
} from '../../services/avaliacaoService.js';
import { listarHistoricoComoMotorista } from '../../services/historicoCaronasService.js';
import { listarHistoricoComoPassageiro } from '../../services/historicoPassageiroService.js';

const AVALIACOES = [
  {
    id: 1,
    from: 'Mariana',
    nota: 5,
    comentario: 'Pontual e muito educada.',
    dataAvaliacao: '2026-06-15',
  },
  {
    id: 2,
    from: 'Carlos',
    nota: 4,
    comentario: 'Boa comunicação antes da carona.',
    dataAvaliacao: '2026-06-02',
  },
];

function renderPagina() {
  return render(
    <MemoryRouter>
      <AvaliacoesRecebidas />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listarAvaliacoesRecebidas.mockResolvedValue([]);
  listarHistoricoComoMotorista.mockResolvedValue([]);
  listarHistoricoComoPassageiro.mockResolvedValue([]);
  listarAvaliacoesPendentes.mockResolvedValue([]);
  criarAvaliacao.mockResolvedValue({ id: 100 });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AvaliacoesRecebidas', () => {
  it('exibe estado de carregamento antes de resolver', async () => {
    let resolver;
    listarAvaliacoesRecebidas.mockReturnValue(
      new Promise((resolve) => {
        resolver = resolve;
      }),
    );

    renderPagina();

    expect(screen.getByText('Carregando avaliações...')).toBeInTheDocument();

    resolver([]);

    await waitFor(() =>
      expect(screen.queryByText('Carregando avaliações...')).not.toBeInTheDocument(),
    );
  });

  it('renderiza nota, comentário, data, média e total', async () => {
    listarAvaliacoesRecebidas.mockResolvedValue(AVALIACOES);

    renderPagina();

    expect(await screen.findByText('Minhas avaliações')).toBeInTheDocument();
    expect(screen.getByText('Mariana')).toBeInTheDocument();
    expect(screen.getByText('Carlos')).toBeInTheDocument();
    expect(await screen.findByText('Pontual e muito educada.')).toBeInTheDocument();
    expect(screen.getByText('Boa comunicação antes da carona.')).toBeInTheDocument();
    expect(screen.getByText('15/06/2026')).toBeInTheDocument();
    expect(screen.getByText('02/06/2026')).toBeInTheDocument();

    const resumo = screen.getByLabelText('Resumo das avaliações');
    expect(within(resumo).getByText('4.5')).toBeInTheDocument();
    expect(within(resumo).getByText('2')).toBeInTheDocument();
    expect(within(resumo).getByText('Comentários')).toBeInTheDocument();
  });

  it('exibe estado vazio com média zero e total zero', async () => {
    listarAvaliacoesRecebidas.mockResolvedValue([]);

    renderPagina();

    expect(
      await screen.findByText('Nenhuma avaliação ainda'),
    ).toBeInTheDocument();

    const resumo = screen.getByLabelText('Resumo das avaliações');
    expect(within(resumo).getByText('0.0')).toBeInTheDocument();
    expect(within(resumo).getByText('0')).toBeInTheDocument();
  });

  it('exibe erro e permite tentar novamente', async () => {
    listarAvaliacoesRecebidas.mockRejectedValueOnce(new Error('Falha ao carregar'));

    renderPagina();

    expect(await screen.findByText('Falha ao carregar')).toBeInTheDocument();

    listarAvaliacoesRecebidas.mockResolvedValueOnce(AVALIACOES);
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Pontual e muito educada.')).toBeInTheDocument();
    expect(listarAvaliacoesRecebidas).toHaveBeenCalledTimes(2);
  });

  it('mantém o erro quando o "Tentar novamente" também falha', async () => {
    listarAvaliacoesRecebidas.mockRejectedValueOnce(new Error('Falha ao carregar'));

    renderPagina();
    await screen.findByText('Falha ao carregar');

    listarAvaliacoesRecebidas.mockRejectedValueOnce(new Error('Ainda sem conexão'));
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Ainda sem conexão')).toBeInTheDocument();
  });
});

describe('AvaliacoesRecebidas — formatarData', () => {
  it('"Data não informada" quando ausente ou inválida', async () => {
    listarAvaliacoesRecebidas.mockResolvedValue([
      { id: 1, from: 'Sem data', nota: 5, comentario: 'x', dataAvaliacao: '' },
      { id: 2, from: 'Data inválida', nota: 5, comentario: 'y', dataAvaliacao: 'não-é-uma-data' },
    ]);

    renderPagina();

    await screen.findByText('Sem data');
    expect(screen.getAllByText('Data não informada')).toHaveLength(2);
  });

  it('usa Intl.DateTimeFormat para datas completas (não apenas YYYY-MM-DD)', async () => {
    listarAvaliacoesRecebidas.mockResolvedValue([
      { id: 1, from: 'Com hora', nota: 5, comentario: 'z', dataAvaliacao: '2026-06-15T10:30:00' },
    ]);

    renderPagina();

    await screen.findByText('Com hora');
    const esperado = new Intl.DateTimeFormat('pt-BR').format(new Date('2026-06-15T10:30:00'));
    expect(screen.getByText(esperado)).toBeInTheDocument();
  });
});

describe('AvaliacoesRecebidas — avaliações pendentes', () => {
  it('lista avaliações pendentes e envia a nota sem recarregar', async () => {
    listarHistoricoComoPassageiro.mockResolvedValue([{
      id: 8,
      caronaId: 44,
      dataHora: '2026-05-28T07:20:00',
      origem: 'Centenário',
      destino: 'UFCG • Campus Sede',
    }]);
    listarAvaliacoesPendentes.mockResolvedValue([{
      id: 9,
      nome: 'Marina Souza',
      tipo: 'MOTORISTA',
      fotoUrl: '',
    }]);

    renderPagina();

    expect(await screen.findByText('Marina Souza')).toBeInTheDocument();
    expect(screen.getByText('Centenário')).toBeInTheDocument();
    expect(screen.getByText('UFCG • Campus Sede')).toBeInTheDocument();

    const grupo = screen.getByRole('group', { name: 'Avaliar Marina Souza' });
    await userEvent.click(within(grupo).getByRole('button', { name: '5 estrelas' }));

    await waitFor(() => expect(criarAvaliacao).toHaveBeenCalledWith({
      caronaId: 44,
      avaliadoId: 9,
      nota: 5,
    }));
    expect(await screen.findByText('Avaliação de Marina Souza enviada com sucesso.')).toBeInTheDocument();
    expect(screen.queryByText('Marina Souza')).not.toBeInTheDocument();
  });

  it('lista avaliações pendentes de caronas em que o usuário foi motorista', async () => {
    listarHistoricoComoMotorista.mockResolvedValue([{
      id: 55,
      dataHoraSaida: '2026-05-20T08:00:00',
      origem: 'UFCG',
      destino: 'Prata',
    }]);
    listarAvaliacoesPendentes.mockResolvedValue([{
      id: 12,
      nome: 'Bruno Alves',
      tipo: 'PASSAGEIRO',
      fotoUrl: '',
    }]);

    renderPagina();

    expect(await screen.findByText('Bruno Alves')).toBeInTheDocument();
    expect(listarAvaliacoesPendentes).toHaveBeenCalledWith(55);
  });

  it('mantém as pendências do passageiro quando o histórico como motorista falha', async () => {
    listarHistoricoComoMotorista.mockRejectedValue(new Error('Falha ao buscar histórico'));
    listarHistoricoComoPassageiro.mockResolvedValue([{
      id: 8,
      caronaId: 44,
      dataHora: '2026-05-28T07:20:00',
      origem: 'Centenário',
      destino: 'UFCG • Campus Sede',
    }]);
    listarAvaliacoesPendentes.mockResolvedValue([{
      id: 9,
      nome: 'Marina Souza',
      tipo: 'MOTORISTA',
      fotoUrl: '',
    }]);

    renderPagina();

    expect(await screen.findByText('Marina Souza')).toBeInTheDocument();
  });

  it('mostra erro ao carregar pendentes sem afetar a lista de avaliações recebidas', async () => {
    listarAvaliacoesRecebidas.mockResolvedValue(AVALIACOES);
    listarHistoricoComoPassageiro.mockResolvedValue([{
      id: 8,
      caronaId: 44,
      dataHora: '2026-05-28T07:20:00',
      origem: 'Centenário',
      destino: 'UFCG • Campus Sede',
    }]);
    listarAvaliacoesPendentes.mockRejectedValue(new Error('Erro de rede'));

    renderPagina();

    expect(
      await screen.findByText('Não foi possível carregar as avaliações pendentes.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Pontual e muito educada.')).toBeInTheDocument();
  });

  it('mostra erro no card quando enviar a avaliação falha, sem remover a pendência', async () => {
    const user = userEvent.setup();
    listarHistoricoComoPassageiro.mockResolvedValue([{
      id: 8,
      caronaId: 44,
      dataHora: '2026-05-28T07:20:00',
      origem: 'Centenário',
      destino: 'UFCG • Campus Sede',
    }]);
    listarAvaliacoesPendentes.mockResolvedValue([{
      id: 9,
      nome: 'Marina Souza',
      tipo: 'MOTORISTA',
      fotoUrl: '',
    }]);
    criarAvaliacao.mockRejectedValue(new Error('Não foi possível enviar agora.'));

    renderPagina();

    const grupo = await screen.findByRole('group', { name: 'Avaliar Marina Souza' });
    await user.click(within(grupo).getByRole('button', { name: '5 estrelas' }));

    expect(await screen.findByText('Não foi possível enviar agora.')).toBeInTheDocument();
    expect(screen.getByText('Marina Souza')).toBeInTheDocument();
  });
});
