import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AvaliarUsuarioModal from './AvaliarUsuarioModal.jsx';

describe('AvaliarUsuarioModal', () => {
  it('usa "usuário" como nome padrão quando userName não é informado', () => {
    render(<AvaliarUsuarioModal onSubmit={() => {}} onClose={() => {}} />);

    expect(screen.getByRole('heading', { name: 'Avaliar usuário' })).toBeInTheDocument();
  });

  it('não permite enviar com nota 0 (fronteira inferior inválida)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<AvaliarUsuarioModal userName="Carlos" onSubmit={onSubmit} onClose={() => {}} />);

    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('permite enviar com nota 1 (mínimo válido) e envia o comentário digitado', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<AvaliarUsuarioModal userName="Carlos" onSubmit={onSubmit} onClose={() => {}} />);

    await user.click(screen.getByRole('radio', { name: '1 estrela' }));
    await user.type(screen.getByPlaceholderText('Comentário (opcional)'), 'Pontual!');
    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }));

    expect(onSubmit).toHaveBeenCalledWith({ nota: 1, comentario: 'Pontual!' });
  });

  it('permite enviar com nota 5 (máximo válido)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<AvaliarUsuarioModal userName="Carlos" onSubmit={onSubmit} onClose={() => {}} />);

    await user.click(screen.getByRole('radio', { name: '5 estrelas' }));
    await user.click(screen.getByRole('button', { name: 'Enviar avaliação' }));

    expect(onSubmit).toHaveBeenCalledWith({ nota: 5, comentario: '' });
  });

  it('desabilita estrelas, textarea e botão de fechar durante o envio (loading)', () => {
    render(
      <AvaliarUsuarioModal userName="Carlos" loading onSubmit={() => {}} onClose={() => {}} />,
    );

    expect(screen.getByRole('radio', { name: '3 estrelas' })).toBeDisabled();
    expect(screen.getByPlaceholderText('Comentário (opcional)')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviando...' })).toBeDisabled();
  });

  it('não fecha ao clicar no overlay enquanto está carregando', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <AvaliarUsuarioModal userName="Carlos" loading onSubmit={() => {}} onClose={onClose} />,
    );

    await user.click(screen.getByRole('dialog').parentElement);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('fecha ao clicar no botão de fechar quando não está carregando', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<AvaliarUsuarioModal userName="Carlos" onSubmit={() => {}} onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
