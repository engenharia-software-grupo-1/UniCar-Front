import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../services/interesseService.js', () => ({
  listarInteresses: vi.fn(),
  removerInteresse: vi.fn(),
  registrarInteresse: vi.fn(),
}));

import Interesses from './index.jsx';
import {
  listarInteresses,
  registrarInteresse,
  removerInteresse,
} from '../../services/interesseService.js';

function renderPagina({ state } = {}) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/interesses', state }]}>
      <Routes>
        <Route path="/interesses" element={<Interesses />} />
      </Routes>
    </MemoryRouter>,
  );
}

const INTERESSE = {
  id: 1,
  origem: 'Bodocongó',
  destino: 'UFCG',
  horario: '08:00',
  criadoEm: '20/07/2026',
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Interesses — lista', () => {
  it('mostra o estado vazio quando não há alertas', async () => {
    listarInteresses.mockResolvedValue([]);

    renderPagina();

    expect(await screen.findByText('Nenhum alerta ativo')).toBeInTheDocument();
  });

  it('usa o singular quando há exatamente 1 trajeto monitorado', async () => {
    listarInteresses.mockResolvedValue([INTERESSE]);

    renderPagina();

    expect(await screen.findByText('1 trajeto monitorado')).toBeInTheDocument();
  });

  it('usa o plural quando há mais de 1 trajeto monitorado', async () => {
    listarInteresses.mockResolvedValue([INTERESSE, { ...INTERESSE, id: 2 }]);

    renderPagina();

    expect(await screen.findByText('2 trajetos monitorados')).toBeInTheDocument();
    expect(screen.getAllByText('Bodocongó')).toHaveLength(2);
    expect(screen.getAllByText('UFCG')).toHaveLength(2);
  });

  it('alerta quando a listagem falha', async () => {
    listarInteresses.mockRejectedValue(new Error('Eureca fora do ar'));

    renderPagina();

    expect(await screen.findByText('Eureca fora do ar')).toBeInTheDocument();
  });
});

describe('Interesses — remoção', () => {
  it('remove o alerta selecionado e atualiza a lista', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([INTERESSE]);
    removerInteresse.mockResolvedValue();

    renderPagina();
    await screen.findByText('Bodocongó');

    const card = screen.getByRole('article');
    await user.click(within(card).getByRole('button'));
    expect(await screen.findByText('Remover alerta')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(removerInteresse).toHaveBeenCalledWith(1));
    expect(await screen.findByText('Alerta removido com sucesso.')).toBeInTheDocument();
    expect(screen.queryByText('Bodocongó')).not.toBeInTheDocument();
  });

  it('fecha o banner de feedback pelo botão "Fechar mensagem"', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([INTERESSE]);
    removerInteresse.mockResolvedValue();

    renderPagina();
    await screen.findByText('Bodocongó');

    await user.click(within(screen.getByRole('article')).getByRole('button'));
    await screen.findByText('Remover alerta');
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Alerta removido com sucesso.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fechar mensagem' }));

    expect(screen.queryByText('Alerta removido com sucesso.')).not.toBeInTheDocument();
  });

  it('cancela a remoção sem chamar o serviço', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([INTERESSE]);

    renderPagina();
    await screen.findByText('Bodocongó');

    await user.click(within(screen.getByRole('article')).getByRole('button'));
    await screen.findByText('Remover alerta');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByText('Remover alerta')).not.toBeInTheDocument();
    expect(removerInteresse).not.toHaveBeenCalled();
  });

  it('alerta quando a remoção falha', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([INTERESSE]);
    removerInteresse.mockRejectedValue(new Error('Alerta não encontrado'));

    renderPagina();
    await screen.findByText('Bodocongó');

    await user.click(within(screen.getByRole('article')).getByRole('button'));
    await screen.findByText('Remover alerta');
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    expect(await screen.findByText('Alerta não encontrado')).toBeInTheDocument();
  });
});

describe('Interesses — criação a partir da navegação', () => {
  it('mostra o modal de criação quando origem, destino e coordenadas vêm no state', async () => {
    listarInteresses.mockResolvedValue([]);

    renderPagina({
      state: {
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2, longitude: -35.9 },
        destinoCoordenadas: { latitude: -7.21, longitude: -35.91 },
      },
    });

    expect(await screen.findByRole('heading', { name: 'Criar alerta' })).toBeInTheDocument();
  });

  it('não mostra o modal de criação quando falta algum dos quatro campos', async () => {
    listarInteresses.mockResolvedValue([]);

    renderPagina({ state: { origem: 'Bodocongó', destino: 'UFCG' } });

    await screen.findByText('Nenhum alerta ativo');
    expect(screen.queryByText('Criar alerta')).not.toBeInTheDocument();
  });

  it('confirma a criação, recarrega a lista e fecha o modal', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValueOnce([]).mockResolvedValueOnce([INTERESSE]);
    registrarInteresse.mockResolvedValue({});

    renderPagina({
      state: {
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2, longitude: -35.9 },
        destinoCoordenadas: { latitude: -7.21, longitude: -35.91 },
      },
    });

    await screen.findByRole('heading', { name: 'Criar alerta' });
    await user.click(screen.getByRole('button', { name: 'Criar alerta' }));

    await waitFor(() =>
      expect(registrarInteresse).toHaveBeenCalledWith({
        origem: { latitude: -7.2, longitude: -35.9 },
        destino: { latitude: -7.21, longitude: -35.91 },
      }),
    );
    expect(await screen.findByText('Alerta criado com sucesso!')).toBeInTheDocument();
    expect(screen.queryByText('Deseja criar um alerta')).not.toBeInTheDocument();
  });

  it('alerta quando a criação falha', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([]);
    registrarInteresse.mockRejectedValue(new Error('Trajeto inválido.'));

    renderPagina({
      state: {
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2, longitude: -35.9 },
        destinoCoordenadas: { latitude: -7.21, longitude: -35.91 },
      },
    });

    await screen.findByRole('heading', { name: 'Criar alerta' });
    await user.click(screen.getByRole('button', { name: 'Criar alerta' }));

    expect(await screen.findByText('Trajeto inválido.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Criar alerta' })).toBeInTheDocument();
  });
});

describe('Interesses — fechar modais pelo X e pelo fundo', () => {
  it('fecha o modal de remoção ao clicar no fundo (backdrop)', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([INTERESSE]);

    renderPagina();
    await screen.findByText('Bodocongó');
    await user.click(within(screen.getByRole('article')).getByRole('button'));
    await screen.findByText('Remover alerta');

    await user.click(screen.getByText('Remover alerta').closest('.interesse-modal').parentElement);

    expect(screen.queryByText('Remover alerta')).not.toBeInTheDocument();
  });

  it('fecha o modal de remoção pelo botão X, sem chamar o serviço', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([INTERESSE]);

    renderPagina();
    await screen.findByText('Bodocongó');
    await user.click(within(screen.getByRole('article')).getByRole('button'));
    await screen.findByText('Remover alerta');

    const modal = screen.getByText('Remover alerta').closest('.interesse-modal');
    await user.click(within(modal).getAllByRole('button')[0]);

    expect(screen.queryByText('Remover alerta')).not.toBeInTheDocument();
    expect(removerInteresse).not.toHaveBeenCalled();
  });

  it('fecha o modal de criação ao clicar no fundo (backdrop)', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([]);

    renderPagina({
      state: {
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2, longitude: -35.9 },
        destinoCoordenadas: { latitude: -7.21, longitude: -35.91 },
      },
    });

    await screen.findByRole('heading', { name: 'Criar alerta' });
    await user.click(
      screen.getByRole('heading', { name: 'Criar alerta' }).closest('.interesse-modal')
        .parentElement,
    );

    expect(screen.queryByRole('heading', { name: 'Criar alerta' })).not.toBeInTheDocument();
  });

  it('fecha o modal de criação pelo X', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([]);

    renderPagina({
      state: {
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2, longitude: -35.9 },
        destinoCoordenadas: { latitude: -7.21, longitude: -35.91 },
      },
    });

    await screen.findByRole('heading', { name: 'Criar alerta' });
    const modal = screen.getByRole('heading', { name: 'Criar alerta' }).closest('.interesse-modal');
    await user.click(within(modal).getAllByRole('button')[0]);

    expect(screen.queryByRole('heading', { name: 'Criar alerta' })).not.toBeInTheDocument();
  });

  it('cancela a criação do alerta pelo botão "Cancelar"', async () => {
    const user = userEvent.setup();
    listarInteresses.mockResolvedValue([]);

    renderPagina({
      state: {
        origem: 'Bodocongó',
        destino: 'UFCG',
        origemCoordenadas: { latitude: -7.2, longitude: -35.9 },
        destinoCoordenadas: { latitude: -7.21, longitude: -35.91 },
      },
    });

    await screen.findByRole('heading', { name: 'Criar alerta' });
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('heading', { name: 'Criar alerta' })).not.toBeInTheDocument();
    expect(registrarInteresse).not.toHaveBeenCalled();
  });
});
