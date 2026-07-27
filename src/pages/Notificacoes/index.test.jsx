import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../services/notificationService.js', () => ({
  listarNotificacoes: vi.fn(),
  marcarNotificacaoComoLida: vi.fn(),
}));

vi.mock('../../services/chatService.js', () => ({
  listarAlertasChatNaoLidas: vi.fn(() => Promise.resolve([])),
  marcarMensagensComoLidas: vi.fn(),
}));

import Notificacoes from './index.jsx';
import {
  listarNotificacoes,
  marcarNotificacaoComoLida,
} from '../../services/notificationService.js';
import { listarAlertasChatNaoLidas, marcarMensagensComoLidas } from '../../services/chatService.js';

// A contagem de não-lidas fica no <p> do titlebar (ex.: "2 não lidas"); o texto
// é dividido em nós ({total} + rótulo), então casamos pelo textContent do <p>.
const contagemNaoLidas = (texto) => (_conteudo, el) =>
  el?.tagName === 'P' && el.textContent.trim() === texto;

const NOTIFICACOES = [
  {
    id: 1,
    titulo: 'Carona cancelada',
    mensagem: 'Ana cancelou a carona de amanhã 06:45.',
    detalhes: 'A carona foi cancelada pela motorista.',
    dataHora: '2026-07-03T18:20:00-03:00',
    lida: true,
    tipo: 'cancelada',
  },
  {
    id: 2,
    titulo: 'Lembrete de partida',
    mensagem: 'Sua carona com Lucas sai em 30 minutos.',
    detalhes: 'Sua carona com Lucas sai em 30 minutos.',
    dataHora: '2026-07-04T08:00:00-03:00',
    lida: false,
    tipo: 'lembrete',
  },
  {
    id: 3,
    titulo: 'Vaga confirmada',
    mensagem: 'Sua vaga na carona de Marina (07:20) foi confirmada.',
    detalhes: 'Chegue ao ponto de encontro com alguns minutos de antecedência.',
    dataHora: '2026-07-04T08:55:00-03:00',
    lida: false,
    tipo: 'confirmada',
  },
];

function renderPagina() {
  return render(
    <MemoryRouter>
      <Notificacoes />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listarNotificacoes.mockResolvedValue(NOTIFICACOES);
  marcarNotificacaoComoLida.mockResolvedValue({ id: 3, lida: true });
  listarAlertasChatNaoLidas.mockResolvedValue([]);
  marcarMensagensComoLidas.mockResolvedValue();
});

describe('Notificacoes', () => {
  it('renderiza notificações carregadas do serviço', async () => {
    renderPagina();

    expect(await screen.findByText('Vaga confirmada')).toBeInTheDocument();
    expect(screen.getByText('Carona cancelada')).toBeInTheDocument();
    expect(
      screen.getByText('Sua vaga na carona de Marina (07:20) foi confirmada.'),
    ).toBeInTheDocument();
  });

  it('exibe notificações em ordem cronológica inversa', async () => {
    renderPagina();

    const lista = await screen.findByRole('list', { name: 'Lista de notificações' });
    const itens = within(lista).getAllByRole('listitem');

    expect(within(itens[0]).getByText('Vaga confirmada')).toBeInTheDocument();
    expect(within(itens[1]).getByText('Lembrete de partida')).toBeInTheDocument();
    expect(within(itens[2]).getByText('Carona cancelada')).toBeInTheDocument();
  });

  it('diferencia notificação não lida de lida', async () => {
    renderPagina();

    const naoLida = await screen.findByText('Vaga confirmada');
    const lida = screen.getByText('Carona cancelada');

    expect(naoLida.closest('li')).toHaveClass('notificacoes-card--nao-lida');
    expect(lida.closest('li')).toHaveClass('notificacoes-card--lida');
    expect(screen.getAllByLabelText('Notificação não lida')).toHaveLength(2);
  });

  it('exibe estado vazio quando não há notificações', async () => {
    listarNotificacoes.mockResolvedValue([]);

    renderPagina();

    expect(await screen.findByText('Nenhuma notificação')).toBeInTheDocument();
  });

  it('inclui a mensagem nova do chat na central de notificações', async () => {
    listarNotificacoes.mockResolvedValue([]);
    listarAlertasChatNaoLidas.mockResolvedValue([{
      id: 'chat-9',
      chatId: 9,
      titulo: 'Nova mensagem de Marina',
      mensagem: 'Estou chegando.',
      detalhes: 'Estou chegando.',
      dataHora: '2026-07-04T08:55:00-03:00',
      lida: false,
      tipo: 'chat',
    }]);

    renderPagina();

    await userEvent.click(await screen.findByRole('button', { name: /Nova mensagem de Marina/ }));
    expect(marcarMensagensComoLidas).toHaveBeenCalledWith(9);
  });

  it('mantém o alerta do chat quando a API geral de notificações falha', async () => {
    listarNotificacoes.mockRejectedValue(new Error('Serviço indisponível.'));
    listarAlertasChatNaoLidas.mockResolvedValue([{
      id: 'chat-9',
      chatId: 9,
      titulo: 'Nova mensagem de Marina',
      mensagem: 'Estou chegando.',
      detalhes: 'Estou chegando.',
      dataHora: '2026-07-04T08:55:00-03:00',
      lida: false,
      tipo: 'chat',
    }]);

    renderPagina();

    expect(await screen.findByText('Nova mensagem de Marina')).toBeInTheDocument();
    expect(screen.queryByText('Serviço indisponível.')).not.toBeInTheDocument();
  });

  it('expande uma notificação não lida, dispara atualização e muda o visual para lida', async () => {
    renderPagina();

    expect(
      await screen.findByText(contagemNaoLidas('2 não lidas')),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Vaga confirmada/ }));

    expect(
      screen.getByText(
        'Sua vaga na carona de Marina (07:20) foi confirmada. Ponto de encontro: Praça da Bandeira, saída às 07:15. Leve o comprovante da matrícula para agilizar o embarque.',
      ),
    ).toBeInTheDocument();
    expect(marcarNotificacaoComoLida).toHaveBeenCalledWith(3);
    const lista = screen.getByRole('list', { name: 'Lista de notificações' });
    expect(within(lista).getByText('Vaga confirmada').closest('li')).toHaveClass(
      'notificacoes-card--lida',
    );
    expect(screen.getByText(contagemNaoLidas('1 não lida'))).toBeInTheDocument();
  });

  it('separa os parágrafos da mensagem detalhada', async () => {
    listarNotificacoes.mockResolvedValue([{
      id: 4,
      titulo: 'Nova solicitação de reserva',
      mensagem: 'Olá!\n\nDetalhes da solicitação\nPassageiro: Oscar\nDestino: UFCG\n\nAcesse o UniCar para analisar a solicitação.',
      detalhes: 'Olá!\n\nDetalhes da solicitação\nPassageiro: Oscar\nDestino: UFCG\n\nAcesse o UniCar para analisar a solicitação.',
      dataHora: '2026-07-04T08:55:00-03:00',
      lida: false,
      tipo: 'sistema',
    }]);

    const user = userEvent.setup();
    renderPagina();

    await user.click(await screen.findByRole('button', { name: /Nova solicitação de reserva/ }));

    const modal = screen.getByRole('dialog');
    expect(within(modal).getByText('Olá!')).toBeInTheDocument();
    expect(within(modal).getByText(/Passageiro: Oscar/)).toBeInTheDocument();
    expect(
      within(modal).getByText('Acesse o UniCar para analisar a solicitação.'),
    ).toBeInTheDocument();
  });

  it('fecha o modal de detalhes ao clicar em "Fechar"', async () => {
    const user = userEvent.setup();
    renderPagina();

    await user.click(await screen.findByRole('button', { name: /Vaga confirmada/ }));
    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('não chama marcarComoLida ao abrir uma notificação já lida', async () => {
    const user = userEvent.setup();
    renderPagina();

    await user.click(await screen.findByRole('button', { name: /Carona cancelada/ }));

    expect(marcarNotificacaoComoLida).not.toHaveBeenCalled();
    expect(marcarMensagensComoLidas).not.toHaveBeenCalled();
  });

  it('mostra o estado de erro e permite tentar de novo quando as duas fontes falham', async () => {
    const user = userEvent.setup();
    listarNotificacoes.mockRejectedValue(new Error('Serviço fora do ar'));
    listarAlertasChatNaoLidas.mockResolvedValue([]);

    renderPagina();

    expect(await screen.findByText('Serviço fora do ar')).toBeInTheDocument();

    listarNotificacoes.mockResolvedValue(NOTIFICACOES);
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Vaga confirmada')).toBeInTheDocument();
  });

  it('mantém o erro quando "Tentar novamente" também falha', async () => {
    const user = userEvent.setup();
    listarNotificacoes.mockRejectedValue(new Error('Serviço fora do ar'));
    listarAlertasChatNaoLidas.mockResolvedValue([]);

    renderPagina();
    await screen.findByText('Serviço fora do ar');

    listarNotificacoes.mockRejectedValue(new Error('Ainda fora do ar'));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Ainda fora do ar')).toBeInTheDocument();
  });

  it('usa a mensagem padrão de erro quando a falha não traz mensagem', async () => {
    listarNotificacoes.mockRejectedValue(new Error());
    listarAlertasChatNaoLidas.mockResolvedValue([]);

    renderPagina();

    expect(
      await screen.findByText('Não foi possível carregar as notificações.'),
    ).toBeInTheDocument();
  });
});

describe('formatarDataAmigavel (via a data exibida no card)', () => {
  // Datas relativas a "agora" (tempo real, sem mockar o relógio) — evita a
  // interação instável entre fake timers e o polling assíncrono do RTL.
  async function renderComData(dataHora) {
    listarNotificacoes.mockResolvedValue([{
      id: 1, titulo: 'Teste', mensagem: 'msg', detalhes: 'msg', dataHora, lida: false, tipo: 'lembrete',
    }]);
    renderPagina();
    await screen.findByText('Teste');
  }

  it('mostra "agora" para menos de 1 minuto atrás', async () => {
    await renderComData(new Date().toISOString());
    expect(screen.getByText('agora')).toBeInTheDocument();
  });

  it('mostra "há N min" dentro da mesma hora', async () => {
    await renderComData(new Date(Date.now() - 15 * 60000).toISOString());
    expect(screen.getByText('há 15 min')).toBeInTheDocument();
  });

  it('mostra "há N h" no mesmo dia', async () => {
    const agora = new Date();
    const horasAtras = agora.getHours() >= 4 ? 4 : 1;
    await renderComData(new Date(agora.getTime() - horasAtras * 3600000).toISOString());
    expect(screen.getByText(`há ${horasAtras} h`)).toBeInTheDocument();
  });

  it('mostra "ontem" quando a data é o dia anterior', async () => {
    const ontem = new Date();
    ontem.setDate(ontem.getDate() - 1);
    await renderComData(ontem.toISOString());
    expect(screen.getByText('ontem')).toBeInTheDocument();
  });

  it('mostra "N dias" dentro da mesma semana', async () => {
    const tresDiasAtras = new Date();
    tresDiasAtras.setDate(tresDiasAtras.getDate() - 3);
    await renderComData(tresDiasAtras.toISOString());
    expect(screen.getByText('3 dias')).toBeInTheDocument();
  });

  it('mostra a data completa quando é mais antiga que uma semana', async () => {
    await renderComData('2020-06-01T10:00:00-03:00');
    expect(screen.getByText('01/06/2020, 10:00')).toBeInTheDocument();
  });

  it('mostra "Data não informada" para uma data inválida', async () => {
    await renderComData('não-é-uma-data');
    expect(screen.getByText('Data não informada')).toBeInTheDocument();
  });

  it('mostra "Hoje, HH:mm" para um horário futuro no mesmo dia (fora da janela de minutos/horas)', async () => {
    const daquiA2Minutos = new Date(Date.now() + 2 * 60000);
    await renderComData(daquiA2Minutos.toISOString());

    const horaEsperada = new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(daquiA2Minutos);
    expect(screen.getByText(`Hoje, ${horaEsperada}`)).toBeInTheDocument();
  });
});
