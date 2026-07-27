import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const real = await vi.importActual('react-router-dom');
  return { ...real, useNavigate: () => navigateMock };
});

// Mocka o serviço para isolar o comportamento do componente.
vi.mock('../../services/vehicleService.js', () => ({
  listarVeiculos: vi.fn(),
  criarVeiculo: vi.fn(),
  atualizarVeiculo: vi.fn(),
  deletarVeiculo: vi.fn(),
  obterVeiculo: vi.fn(),
}));

import MeusVeiculos from './index.jsx';
import {
  listarVeiculos,
  criarVeiculo,
  atualizarVeiculo,
  deletarVeiculo,
} from '../../services/vehicleService.js';

const VEICULOS = [
  { id: 1, modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata', tipo: 'carro' },
  { id: 2, modelo: 'CG 160', placa: 'XYZ9A87', cor: 'Preta', tipo: 'moto' },
];

function renderPagina({ state } = {}) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/meus-veiculos', state }]}>
      <MeusVeiculos />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listarVeiculos.mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('carregamento e listagem', () => {
  it('exibe estado de carregando antes de resolver', async () => {
    let resolver;
    listarVeiculos.mockReturnValue(new Promise((resolve) => { resolver = resolve; }));

    renderPagina();

    expect(screen.getByText('Carregando veículos...')).toBeInTheDocument();

    resolver([]);
    await waitFor(() =>
      expect(screen.queryByText('Carregando veículos...')).not.toBeInTheDocument(),
    );
  });

  it('exibe estado vazio quando não há veículos', async () => {
    listarVeiculos.mockResolvedValue([]);

    renderPagina();

    expect(
      await screen.findByText('Você ainda não cadastrou veículos.'),
    ).toBeInTheDocument();
  });

  it('renderiza modelo, placa e cor dos veículos', async () => {
    listarVeiculos.mockResolvedValue(VEICULOS);

    renderPagina();

    expect(await screen.findByText('Onix')).toBeInTheDocument();
    expect(screen.getByText('ABC1D23 · Prata')).toBeInTheDocument();
    expect(screen.getByText('CG 160')).toBeInTheDocument();
    expect(screen.getByText('XYZ9A87 · Preta')).toBeInTheDocument();
  });

  it('exibe o tipo (carro/moto) de cada veículo na lista', async () => {
    listarVeiculos.mockResolvedValue(VEICULOS);

    renderPagina();

    const itens = await screen.findAllByRole('listitem');
    expect(within(itens[0]).getByText('Carro')).toBeInTheDocument();
    expect(within(itens[1]).getByText('Moto')).toBeInTheDocument();
  });

  it('exibe erro e "Tentar novamente" rechama o serviço', async () => {
    listarVeiculos.mockRejectedValueOnce(new Error('Falha ao carregar'));

    renderPagina();

    expect(await screen.findByText('Falha ao carregar')).toBeInTheDocument();

    listarVeiculos.mockResolvedValueOnce(VEICULOS);
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Onix')).toBeInTheDocument();
    expect(listarVeiculos).toHaveBeenCalledTimes(2);
  });
});

describe('erro de carregamento — ação alternativa', () => {
  it('"Voltar para o perfil" navega para /perfil', async () => {
    const user = userEvent.setup();
    listarVeiculos.mockRejectedValue(new Error('Falha ao carregar'));

    renderPagina();

    await user.click(await screen.findByRole('button', { name: 'Voltar para o perfil' }));

    expect(navigateMock).toHaveBeenCalledWith('/perfil');
  });
});

describe('abertura automática do cadastro via navegação', () => {
  it('abre o formulário de cadastro quando o state pede abrirCadastro', async () => {
    listarVeiculos.mockResolvedValue([]);

    renderPagina({ state: { abrirCadastro: true } });

    expect(await screen.findByRole('heading', { name: 'Cadastrar veículo' })).toBeInTheDocument();
  });
});

describe('validação do formulário', () => {
  it('bloqueia submit com campo vazio e não chama o serviço', async () => {
    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(screen.getByText('Preencha modelo, placa e cor.')).toBeInTheDocument();
    expect(criarVeiculo).not.toHaveBeenCalled();
  });

  it('bloqueia placa inválida pelo regex', async () => {
    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await preencherForm({ modelo: 'Onix', placa: 'INVALIDO', cor: 'Prata' });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(
      screen.getByText(/Informe uma placa válida/),
    ).toBeInTheDocument();
    expect(criarVeiculo).not.toHaveBeenCalled();
  });
});

describe('criação e edição', () => {
  it('cria veículo e volta para a lista', async () => {
    criarVeiculo.mockResolvedValue({ id: 3, modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' });

    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await preencherForm({ modelo: 'Onix', placa: 'abc1d23', cor: 'Prata' });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(criarVeiculo).toHaveBeenCalledWith({
        modelo: 'Onix',
        placa: 'ABC1D23',
        cor: 'Prata',
        tipo: 'carro',
      }),
    );
    expect(
      await screen.findByRole('button', { name: 'Cadastrar veículo' }),
    ).toBeInTheDocument();
  });

  it('cria veículo do tipo moto quando "Moto" é selecionado', async () => {
    criarVeiculo.mockResolvedValue({
      id: 3,
      modelo: 'CG 160',
      placa: 'MOT9A11',
      cor: 'Preta',
      tipo: 'moto',
    });

    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Moto' }));
    await preencherForm({ modelo: 'CG 160', placa: 'mot9a11', cor: 'Preta' });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(criarVeiculo).toHaveBeenCalledWith({
        modelo: 'CG 160',
        placa: 'MOT9A11',
        cor: 'Preta',
        tipo: 'moto',
      }),
    );
  });

  it('edita veículo com formulário pré-preenchido', async () => {
    listarVeiculos.mockResolvedValue(VEICULOS);
    atualizarVeiculo.mockResolvedValue({ ...VEICULOS[0], cor: 'Preto' });

    renderPagina();

    const [editar] = await screen.findAllByRole('button', { name: 'Editar' });
    await userEvent.click(editar);

    expect(screen.getByDisplayValue('Onix')).toBeInTheDocument();
    expect(screen.getByDisplayValue('ABC1D23')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(atualizarVeiculo).toHaveBeenCalledWith(1, {
        modelo: 'Onix',
        placa: 'ABC1D23',
        cor: 'Prata',
        tipo: 'carro',
      }),
    );
  });

  it('exibe erro do serviço no submit do formulário', async () => {
    criarVeiculo.mockRejectedValue(new Error('Placa já cadastrada'));

    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await preencherForm({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Placa já cadastrada')).toBeInTheDocument();
  });

  it('alterna de volta para "Carro" depois de escolher "Moto"', async () => {
    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Moto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Carro' }));

    expect(screen.getByRole('button', { name: 'Carro' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('ao voltar para a lista com "retorno" no state (sem edição), navega de volta com o rascunho', async () => {
    listarVeiculos.mockResolvedValue([]);

    renderPagina({
      state: { retorno: '/ofertar-carona', ofertaRascunho: { passo: 1 } },
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(navigateMock).toHaveBeenCalledWith('/ofertar-carona', {
      state: { ofertaRascunho: { passo: 1 } },
    });
  });

  it('ao cadastrar com "retorno" no state, navega de volta com o rascunho atualizado', async () => {
    listarVeiculos.mockResolvedValue([]);
    criarVeiculo.mockResolvedValue({ id: 9, modelo: 'Onix', placa: 'ABC1D23', tipo: 'carro' });

    renderPagina({
      state: { retorno: '/ofertar-carona', ofertaRascunho: { passo: 1 } },
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Cadastrar veículo' }));
    await preencherForm({ modelo: 'Onix', placa: 'ABC1D23', cor: 'Prata' });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith('/ofertar-carona', {
        replace: true,
        state: {
          ofertaRascunho: {
            passo: 2,
            tipoVeiculo: 'carro',
            veiculoId: '9',
          },
        },
      }),
    );
  });
});

describe('exclusão', () => {
  it('confirma exclusão e chama deletarVeiculo', async () => {
    listarVeiculos.mockResolvedValue(VEICULOS);
    deletarVeiculo.mockResolvedValue(undefined);

    renderPagina();

    const [excluir] = await screen.findAllByRole('button', { name: 'Excluir' });
    await userEvent.click(excluir);

    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(deletarVeiculo).toHaveBeenCalledWith(1));
  });

  it('cancelar o diálogo não chama deletarVeiculo', async () => {
    listarVeiculos.mockResolvedValue(VEICULOS);

    renderPagina();

    const [excluir] = await screen.findAllByRole('button', { name: 'Excluir' });
    await userEvent.click(excluir);

    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(deletarVeiculo).not.toHaveBeenCalled();
  });

  it('mostra o erro quando a exclusão falha', async () => {
    listarVeiculos.mockResolvedValue(VEICULOS);
    deletarVeiculo.mockRejectedValue(new Error('Veículo vinculado a uma carona.'));

    renderPagina();

    const [excluir] = await screen.findAllByRole('button', { name: 'Excluir' });
    await userEvent.click(excluir);

    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('Veículo vinculado a uma carona.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

async function preencherForm({ modelo, placa, cor }) {
  await userEvent.type(screen.getByPlaceholderText('Ex.: Honda Civic'), modelo);
  await userEvent.type(screen.getByPlaceholderText('Ex.: ABC1D23'), placa);
  await userEvent.type(screen.getByPlaceholderText('Ex.: Preto'), cor);
}
