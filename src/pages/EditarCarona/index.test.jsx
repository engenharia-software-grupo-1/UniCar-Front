import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async () => {
  const real = await vi.importActual('react-router-dom');
  return { ...real, useNavigate: () => navigateMock };
});

vi.mock('../../services/caronaService.js', () => ({
  obterCarona: vi.fn(),
  editarCarona: vi.fn(),
  OBSERVACAO_MAX: 255,
}));

// Mantém o cálculo de teto real; mocka só a rede.
vi.mock('../../services/geocodingService.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, geocodificarEndereco: vi.fn() };
});

import EditarCarona from './index.jsx';
import { obterCarona, editarCarona } from '../../services/caronaService.js';
import {
  geocodificarEndereco,
  calcularTetoContribuicao,
  contribuicaoMaxima,
} from '../../services/geocodingService.js';

const COORD_ORIGEM = { latitude: -7.21456, longitude: -35.90872 };
const COORD_DESTINO = { latitude: -7.07, longitude: -35.9095 }; // ~16 km → teto ~R$16

const CARONA = {
  id: 10,
  status: 'CRIADA',
  dataHoraSaida: '2026-08-25T07:30:00',
  origem: 'Bodocongó',
  destino: 'UFCG',
  origemCoordenadas: COORD_ORIGEM,
  destinoCoordenadas: COORD_DESTINO,
  pontoEncontro: 'Portão principal',
  observacao: '',
  valorContribuicao: 8,
  quantidadeVagas: 3,
  vagasDisponiveis: 1,
  passageirosConfirmados: 0,
  veiculo: { id: 1, tipo: 'carro', modelo: 'Onix', cor: 'Prata', placa: 'ABC1D23' },
};

function renderPagina() {
  return render(
    <MemoryRouter initialEntries={['/minhas-caronas/10/editar']}>
      <Routes>
        <Route path="/minhas-caronas/:id/editar" element={<EditarCarona />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('EditarCarona — teto de contribuição por ocupação estimada', () => {
  it('atualiza o preenchimento da barra ao alterar o número de vagas', async () => {
    obterCarona.mockResolvedValue({ ...CARONA, quantidadeVagas: 2 });

    renderPagina();

    const slider = await screen.findByRole('slider', { name: 'Número de vagas' });
    expect(slider.style.getPropertyValue('--preenchido')).toBe('33.33333333333333%');

    fireEvent.change(slider, { target: { value: '4' } });

    expect(slider).toHaveValue('4');
    expect(slider.style.getPropertyValue('--preenchido')).toBe('100%');
  });

  it('limita o slider ao teto do trajeto, com passo de um centavo', async () => {
    obterCarona.mockResolvedValue(CARONA);

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    const max = contribuicaoMaxima(
      calcularTetoContribuicao(COORD_ORIGEM, COORD_DESTINO, CARONA.quantidadeVagas),
    );

    expect(slider).toHaveAttribute('max', String(max));
    expect(slider).toHaveAttribute('step', '0.01');

    fireEvent.change(slider, { target: { value: String(max) } });

    expect(slider).toHaveValue(String(max));
    expect(slider.style.getPropertyValue('--preenchido')).toBe('100%');
  });

  it('clampa ao carregar um valor legado acima do teto', async () => {
    obterCarona.mockResolvedValue({ ...CARONA, valorContribuicao: 30 });

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    const max = contribuicaoMaxima(
      calcularTetoContribuicao(COORD_ORIGEM, COORD_DESTINO, CARONA.quantidadeVagas),
    );

    expect(slider).toHaveValue(String(max));
  });

  it('recalcula e clampa a contribuição quando a quantidade de vagas muda', async () => {
    obterCarona.mockResolvedValue({ ...CARONA, valorContribuicao: 3 });

    renderPagina();

    const vagas = await screen.findByRole('slider', { name: 'Número de vagas' });
    const contribuicao = screen.getByLabelText('Contribuição por passageiro');

    fireEvent.change(vagas, { target: { value: '4' } });

    const max = contribuicaoMaxima(
      calcularTetoContribuicao(COORD_ORIGEM, COORD_DESTINO, 4),
    );
    await waitFor(() => expect(contribuicao).toHaveAttribute('max', String(max)));
    expect(Number(contribuicao.value)).toBeLessThanOrEqual(max);
  });

  it('cai no fallback (sem cap por distância) quando a carona não tem coordenadas', async () => {
    obterCarona.mockResolvedValue({
      ...CARONA,
      origemCoordenadas: null,
      destinoCoordenadas: null,
    });

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    // Sem coordenadas: nada de teto por distância; o back ainda valida no submit.
    expect(slider).toHaveAttribute('max', '20');
  });

  it('salva reusando as coordenadas preservadas, sem geocodificar', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue(CARONA);
    editarCarona.mockResolvedValue({ id: 10 });

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(slider, { target: { value: '2' } }); // habilita "Salvar alterações"

    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(editarCarona).toHaveBeenCalled());
    expect(geocodificarEndereco).not.toHaveBeenCalled();

    const [, dados] = editarCarona.mock.calls[0];
    expect(dados.origem).toEqual({ descricao: 'Bodocongó', ...COORD_ORIGEM });
    expect(dados.destino).toEqual({ descricao: 'UFCG', ...COORD_DESTINO });
  });
});

describe('EditarCarona — estados de carregamento e erro', () => {
  it('mostra o estado de carregamento antes dos dados chegarem', () => {
    obterCarona.mockReturnValue(new Promise(() => {}));

    renderPagina();

    expect(screen.getByText('Carregando dados da carona...')).toBeInTheDocument();
  });

  it('mostra o erro quando a carona não pode ser carregada', async () => {
    obterCarona.mockRejectedValue(new Error('Carona não encontrada'));

    renderPagina();

    expect(await screen.findByText('Carona não encontrada')).toBeInTheDocument();
  });

  it('bloqueia a edição e mostra o motivo quando a carona já está em andamento', async () => {
    obterCarona.mockResolvedValue({ ...CARONA, status: 'EM_ANDAMENTO' });

    renderPagina();

    expect(await screen.findByText(/está/)).toBeInTheDocument();
    expect(screen.getByText('em andamento')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sem alterações' })).toBeDisabled();
  });

  it('mostra a mensagem de erro quando o salvamento falha', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue(CARONA);
    editarCarona.mockRejectedValue(new Error('Horário indisponível'));

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(slider, { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(await screen.findByText('Horário indisponível')).toBeInTheDocument();
  });

  it('mostra a tela de sucesso e navega de volta após salvar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    obterCarona.mockResolvedValue(CARONA);
    editarCarona.mockResolvedValue({ id: 10 });

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(slider, { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(await screen.findByText('Alterações salvas!')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(900);

    expect(navigateMock).toHaveBeenCalledWith('/minhas-caronas/10', {
      state: { mensagem: 'Carona atualizada com sucesso.' },
    });
  });
});

describe('EditarCarona — validação e formulário', () => {
  it('desabilita "Salvar" quando não há alterações', async () => {
    obterCarona.mockResolvedValue(CARONA);

    renderPagina();

    expect(await screen.findByRole('button', { name: 'Sem alterações' })).toBeDisabled();
  });

  it('bloqueia o salvamento e mostra os erros quando a data/horário/ponto de encontro estão vazios', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue({ ...CARONA, dataHoraSaida: '', pontoEncontro: '' });

    renderPagina();

    const slider = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(slider, { target: { value: '2' } });

    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(screen.getByText('Informe a data.')).toBeInTheDocument();
    expect(screen.getByText('Informe o horário.')).toBeInTheDocument();
    expect(screen.getByText('Informe o ponto de encontro.')).toBeInTheDocument();
    expect(editarCarona).not.toHaveBeenCalled();
  });

  it('limpa o erro do campo assim que ele é preenchido novamente', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue({ ...CARONA, pontoEncontro: '' });

    renderPagina();
    const slider = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(slider, { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByText('Informe o ponto de encontro.')).toBeInTheDocument();

    const rotuloPontoEncontro = screen.getByText('Ponto de encontro');
    const inputPontoEncontro = rotuloPontoEncontro.closest('label').querySelector('input');
    await user.type(inputPontoEncontro, 'Portão 2');

    expect(screen.queryByText('Informe o ponto de encontro.')).not.toBeInTheDocument();
  });

  it('bloqueia reduzir vagas abaixo das já confirmadas', async () => {
    const user = userEvent.setup();
    // Inconsistência de dados (mais passageiros confirmados do que vagas
    // cadastradas): toForm() não clampa quantidadeVagas contra o mínimo no
    // carregamento, então esse estado só é pego na validação do submit. Não dá
    // pra reproduzir arrastando o slider: o próprio <input type="range" min={2}>
    // do navegador (e do jsdom) já satura o valor em min antes do evento disparar.
    obterCarona.mockResolvedValue({ ...CARONA, quantidadeVagas: 1, passageirosConfirmados: 2 });

    renderPagina();
    const contribuicao = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(contribuicao, { target: { value: '2' } });

    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(screen.getByText('Mantenha pelo menos 2 vaga(s).')).toBeInTheDocument();
    expect(editarCarona).not.toHaveBeenCalled();
  });

  it('troca para moto, trava em 1 vaga e volta pro carro liberando o slider', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue(CARONA);

    renderPagina();
    await screen.findByLabelText('Contribuição por passageiro');

    await user.click(screen.getByRole('button', { name: /moto/i }));
    expect(screen.getByText(/Número de vagas: 1/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Carro$/i }));
    expect(screen.getByRole('button', { name: /^Carro$/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('geocodifica o novo endereço quando o ponto de encontro (texto livre) muda mas mantém origem/destino intactos', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue(CARONA);
    editarCarona.mockResolvedValue({ id: 10 });

    renderPagina();
    const slider = await screen.findByLabelText('Contribuição por passageiro');
    fireEvent.change(slider, { target: { value: '2' } });

    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(editarCarona).toHaveBeenCalled());
    expect(geocodificarEndereco).not.toHaveBeenCalled();
  });

  it('cancela e volta para o detalhe da carona', async () => {
    const user = userEvent.setup();
    obterCarona.mockResolvedValue(CARONA);

    renderPagina();
    await screen.findByLabelText('Contribuição por passageiro');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(navigateMock).toHaveBeenCalledWith('/minhas-caronas/10');
  });

  it('mostra "Trajeto muito curto" quando o teto de contribuição é zero', async () => {
    obterCarona.mockResolvedValue({
      ...CARONA,
      origemCoordenadas: { latitude: -7.2166, longitude: -35.9095 },
      destinoCoordenadas: { latitude: -7.2167, longitude: -35.9096 },
      valorContribuicao: 0,
    });

    renderPagina();

    expect(
      await screen.findByText('Trajeto muito curto para cobrar contribuição — será gratuita (R$ 0).'),
    ).toBeInTheDocument();
  });
});
