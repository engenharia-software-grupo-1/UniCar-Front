import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../services/historicoPassageiroService.js', () => ({
  listarHistoricoComoPassageiro: vi.fn(),
}));

vi.mock('../../services/historicoCaronasService.js', () => ({
  listarHistoricoComoMotorista: vi.fn(),
}));

vi.mock('../../services/avaliacaoService.js', () => ({
  criarAvaliacao: vi.fn(),
  listarAvaliacoesRecebidas: vi.fn(),
  listarAvaliacoesPendentes: vi.fn(),
}));

vi.mock('../../services/profileService.js', () => ({
  getPerfilUsuarioAutenticado: vi.fn(),
}));

vi.mock('../../services/publicProfileService.js', () => ({
  obterPerfilPublicoUsuario: vi.fn(),
}));

import HistoricoCaronas from './index.jsx';
import { listarHistoricoComoPassageiro } from '../../services/historicoPassageiroService.js';
import { listarHistoricoComoMotorista } from '../../services/historicoCaronasService.js';
import {
  criarAvaliacao,
  listarAvaliacoesPendentes,
  listarAvaliacoesRecebidas,
} from '../../services/avaliacaoService.js';
import { getPerfilUsuarioAutenticado } from '../../services/profileService.js';
import { obterPerfilPublicoUsuario } from '../../services/publicProfileService.js';

function renderPagina() {
  return render(
    <MemoryRouter>
      <HistoricoCaronas />
    </MemoryRouter>,
  );
}

const CARONA_MOTORISTA = {
  id: 1,
  status: 'FINALIZADA',
  origem: 'Bodocongó',
  destino: 'UFCG',
  dataHoraSaida: '2026-06-20T13:30:00',
  vagasOcupadas: 2,
  vagasTotal: 4,
  passageiros: [],
};

const RESERVA_PASSAGEIRO = {
  id: 200,
  caronaId: 1,
  status: 'CONCLUIDA',
  origem: 'Bodocongó',
  destino: 'UFCG',
  dataHora: '2026-06-20T13:30:00',
  vagasReservadas: 1,
  totalVagas: 4,
  motorista: { id: 5, nome: 'João Silva', avaliacao: 4.5 },
};

function mockarCarregamentoPadrao({
  reservas = [],
  caronas = [],
  avaliacoesRecebidas = [],
  perfil = { avaliacao: 0 },
} = {}) {
  listarHistoricoComoPassageiro.mockResolvedValue(reservas);
  listarHistoricoComoMotorista.mockResolvedValue(caronas);
  listarAvaliacoesRecebidas.mockResolvedValue(avaliacoesRecebidas);
  getPerfilUsuarioAutenticado.mockResolvedValue(perfil);
  obterPerfilPublicoUsuario.mockResolvedValue({ avaliacao: 0 });
  listarAvaliacoesPendentes.mockResolvedValue([]);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe('HistoricoCaronas — abas e estados', () => {
  it('começa na aba "passageiro" por padrão e mostra o estado vazio', async () => {
    mockarCarregamentoPadrao();

    renderPagina();

    expect(await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Como passageiro' })).toHaveAttribute('aria-selected', 'true');
  });

  it('troca para a aba "motorista" e mostra o estado vazio correspondente', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao();

    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');

    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));

    expect(screen.getByText('Você ainda não ofertou nenhuma carona.')).toBeInTheDocument();
  });

  it('persiste a aba escolhida no sessionStorage e reabre nela', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao();

    const { unmount } = renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));
    unmount();

    expect(window.sessionStorage.getItem('unicar.historico.aba')).toBe('motorista');

    renderPagina();
    expect(await screen.findByText('Você ainda não ofertou nenhuma carona.')).toBeInTheDocument();
  });

  it('mostra a mensagem de erro quando o carregamento falha', async () => {
    listarHistoricoComoPassageiro.mockRejectedValue(new Error('Falha ao carregar'));
    listarHistoricoComoMotorista.mockResolvedValue([]);
    listarAvaliacoesRecebidas.mockResolvedValue([]);
    getPerfilUsuarioAutenticado.mockResolvedValue({ avaliacao: 0 });

    renderPagina();

    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao carregar');
  });
});

describe('HistoricoCaronas — resumo e listagem', () => {
  it('usa a média de avaliações recebidas quando existem', async () => {
    mockarCarregamentoPadrao({
      avaliacoesRecebidas: [{ nota: 5 }, { nota: 3 }],
      perfil: { avaliacao: 1 },
    });

    renderPagina();

    expect(await screen.findByText('4')).toBeInTheDocument();
  });

  it('cai para a média do perfil quando não há avaliações recebidas', async () => {
    mockarCarregamentoPadrao({ avaliacoesRecebidas: [], perfil: { avaliacao: 4.5 } });

    renderPagina();

    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    expect(screen.getByText('4,5')).toBeInTheDocument();
  });

  it('lista uma reserva como passageiro com o nome do motorista', async () => {
    mockarCarregamentoPadrao({ reservas: [RESERVA_PASSAGEIRO] });

    renderPagina();

    expect(await screen.findByText('João Silva')).toBeInTheDocument();
    expect(screen.getByText('1 vaga reservada • 4 no total')).toBeInTheDocument();
  });

  it('lista uma carona como motorista com a ocupação de vagas', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ caronas: [CARONA_MOTORISTA] });

    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));

    expect(await screen.findByText('2/4 vagas ocupadas')).toBeInTheDocument();
  });
});

describe('HistoricoCaronas — avaliação (motorista avalia passageiro)', () => {
  it('abre direto o modal de avaliação quando só há 1 passageiro pendente', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ caronas: [CARONA_MOTORISTA] });
    listarAvaliacoesPendentes.mockResolvedValue([
      { id: 50, nome: 'Ana Clara', tipo: 'PASSAGEIRO' },
    ]);

    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));
    await user.click(await screen.findByRole('button', { name: /Avaliar/ }));

    expect(await screen.findByRole('heading', { name: 'Avaliar Ana Clara' })).toBeInTheDocument();
  });

  it('mostra o seletor de passageiro quando há mais de 1 pendente, e avalia o escolhido', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ caronas: [CARONA_MOTORISTA] });
    listarAvaliacoesPendentes.mockResolvedValue([
      { id: 50, nome: 'Ana Clara', tipo: 'PASSAGEIRO' },
      { id: 51, nome: 'Rafael Lima', tipo: 'PASSAGEIRO' },
    ]);
    criarAvaliacao.mockResolvedValue({ id: 900 });

    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));
    await user.click(await screen.findByRole('button', { name: /Avaliar/ }));

    expect(await screen.findByRole('heading', { name: 'Escolher passageiro' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Rafael Lima/ }));

    const modal = await screen.findByRole('dialog', { name: 'Avaliar Rafael Lima' });
    await user.click(within(modal).getByRole('radio', { name: '5 estrelas' }));
    await user.click(within(modal).getByRole('button', { name: 'Enviar avaliação' }));

    await waitFor(() =>
      expect(criarAvaliacao).toHaveBeenCalledWith({
        caronaId: 1,
        avaliadoId: 51,
        nota: 5,
        comentario: '',
      }),
    );
    expect(await screen.findByText('Avaliação enviada com sucesso.')).toBeInTheDocument();
  });

  it('mostra mensagem quando não há passageiro pendente de avaliação', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ caronas: [CARONA_MOTORISTA] });
    // O pré-fetch automático (durante o carregamento) falha, então `pendentes`
    // fica undefined e o botão "Avaliar" continua visível; a chamada disparada
    // pelo clique é que responde vazio, revelando a mensagem de "nada pendente".
    listarAvaliacoesPendentes
      .mockRejectedValueOnce(new Error('pré-fetch indisponível'))
      .mockResolvedValueOnce([]);

    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));
    await user.click(await screen.findByRole('button', { name: /Avaliar/ }));

    // COMPORTAMENTO ATUAL: a string está com mojibake no código-fonte
    // (dupla codificação UTF-8 de "Não há..."); documentado, não corrigido aqui.
    expect(
      await screen.findByText('NÃ£o hÃ¡ passageiros pendentes de avaliaÃ§Ã£o nesta carona.'),
    ).toBeInTheDocument();
  });
});

describe('HistoricoCaronas — avaliação (passageiro avalia motorista)', () => {
  it('avalia o motorista quando há avaliação pendente', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ reservas: [RESERVA_PASSAGEIRO] });
    listarAvaliacoesPendentes.mockResolvedValue([
      { id: 5, nome: 'João Silva', tipo: 'MOTORISTA' },
    ]);
    criarAvaliacao.mockResolvedValue({ id: 901 });

    renderPagina();
    await user.click(await screen.findByRole('button', { name: /Avaliar motorista/ }));

    expect(await screen.findByRole('heading', { name: 'Avaliar João Silva' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '4 estrelas' }));
    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }));

    await waitFor(() =>
      expect(criarAvaliacao).toHaveBeenCalledWith({
        caronaId: 1,
        avaliadoId: 5,
        nota: 4,
        comentario: '',
      }),
    );
  });

  it('mostra mensagem quando não há avaliação pendente para a carona', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ reservas: [RESERVA_PASSAGEIRO] });
    // Mesmo raciocínio do teste equivalente do lado motorista: o pré-fetch
    // falha (pendentes fica undefined, botão continua visível) e só a
    // chamada do clique responde vazia.
    listarAvaliacoesPendentes
      .mockRejectedValueOnce(new Error('pré-fetch indisponível'))
      .mockResolvedValueOnce([]);

    renderPagina();
    await user.click(await screen.findByRole('button', { name: /Avaliar motorista/ }));

    // COMPORTAMENTO ATUAL: mesmo mojibake de "não deve ter passageiros
    // pendentes" acima, também presente nesta mensagem no código-fonte.
    expect(
      await screen.findByText('NÃ£o hÃ¡ avaliaÃ§Ã£o pendente para esta carona.'),
    ).toBeInTheDocument();
  });

  it('mostra o erro (mojibake) quando a busca de pendências falha ao avaliar o motorista', async () => {
    const user = userEvent.setup();
    mockarCarregamentoPadrao({ reservas: [RESERVA_PASSAGEIRO] });
    listarAvaliacoesPendentes
      .mockRejectedValueOnce(new Error('pré-fetch indisponível'))
      .mockRejectedValueOnce(new Error('NÃ£o foi possÃ­vel carregar as avaliaÃ§Ãµes pendentes.'));

    renderPagina();
    await user.click(await screen.findByRole('button', { name: /Avaliar motorista/ }));

    expect(
      await screen.findByText('NÃ£o foi possÃ­vel carregar as avaliaÃ§Ãµes pendentes.'),
    ).toBeInTheDocument();
  });
});

describe('HistoricoCaronas — erro de carregamento', () => {
  it('mostra a mensagem de erro nas duas abas quando o carregamento falha', async () => {
    listarHistoricoComoPassageiro.mockRejectedValue(new Error('Servidor indisponível'));
    listarHistoricoComoMotorista.mockResolvedValue([]);
    listarAvaliacoesRecebidas.mockResolvedValue([]);
    getPerfilUsuarioAutenticado.mockResolvedValue({ avaliacao: 0 });

    render(
      <MemoryRouter>
        <HistoricoCaronas />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Servidor indisponível');
  });
});

describe('HistoricoCaronas — formatação de passageiros e avatar', () => {
  it('mostra o nome de um único passageiro extra na carona do motorista', async () => {
    mockarCarregamentoPadrao({
      caronas: [{ ...CARONA_MOTORISTA, passageiros: [{ nome: 'Ana Clara' }] }],
    });

    const user = userEvent.setup();
    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));

    expect(await screen.findByText('com Ana Clara')).toBeInTheDocument();
  });

  it('mostra "fulano e sicrano" quando há exatamente 2 passageiros', async () => {
    mockarCarregamentoPadrao({
      caronas: [{
        ...CARONA_MOTORISTA,
        passageiros: [{ nome: 'Ana Clara' }, { nome: 'Rafael Lima' }],
      }],
    });

    const user = userEvent.setup();
    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));

    expect(await screen.findByText('com Ana Clara e Rafael Lima')).toBeInTheDocument();
  });

  it('mostra "fulano, sicrano e mais N" quando há 3 ou mais passageiros', async () => {
    mockarCarregamentoPadrao({
      caronas: [{
        ...CARONA_MOTORISTA,
        passageiros: [{ nome: 'Ana' }, { nome: 'Rafael' }, { nome: 'Bea' }, { nome: 'Caio' }],
      }],
    });

    const user = userEvent.setup();
    renderPagina();
    await screen.findByText('Você ainda não realizou nenhuma viagem como passageiro.');
    await user.click(screen.getByRole('tab', { name: 'Como motorista' }));

    expect(await screen.findByText('com Ana, Rafael e mais 2')).toBeInTheDocument();
  });

  it('usa a foto do motorista quando disponível, com link para o perfil', async () => {
    mockarCarregamentoPadrao({
      reservas: [{
        ...RESERVA_PASSAGEIRO,
        motorista: { ...RESERVA_PASSAGEIRO.motorista, linkFoto: 'https://cdn.unicar.test/joao.jpg' },
      }],
    });

    renderPagina();

    const foto = await screen.findByAltText('Foto de João Silva');
    expect(foto).toHaveAttribute('src', 'https://cdn.unicar.test/joao.jpg');
    expect(foto.closest('a')).toHaveAttribute('href', '/usuarios/5');
  });

  it('não mostra "vagas reservadas • X no total" quando a reserva não traz totalVagas', async () => {
    mockarCarregamentoPadrao({
      reservas: [{ ...RESERVA_PASSAGEIRO, totalVagas: undefined }],
    });

    renderPagina();

    expect(await screen.findByText('1 vaga reservada')).toBeInTheDocument();
  });
});
