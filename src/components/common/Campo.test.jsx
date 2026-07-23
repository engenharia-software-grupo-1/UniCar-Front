import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Campo from './Campo.jsx';

function IconeFake({ className }) {
  return <svg data-testid="icone-campo" className={className} />;
}

describe('Campo', () => {
  it('renderiza label, placeholder e valor controlado', () => {
    render(
      <Campo
        label="E-mail"
        placeholder="seu@email.com"
        name="email"
        value="marina@ufcg.edu.br"
        onChange={() => {}}
      />,
    );

    expect(screen.getByText('E-mail')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('seu@email.com')).toHaveValue('marina@ufcg.edu.br');
  });

  it('não renderiza ícone quando nenhum é passado', () => {
    render(<Campo label="Nome" value="" onChange={() => {}} />);

    expect(screen.queryByTestId('icone-campo')).not.toBeInTheDocument();
  });

  it('renderiza o ícone quando fornecido', () => {
    render(<Campo label="Nome" icon={IconeFake} value="" onChange={() => {}} />);

    expect(screen.getByTestId('icone-campo')).toBeInTheDocument();
  });

  it('usa type="text" por padrão e repassa o onChange a cada digitação', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<Campo label="Nome" name="nome" value="" onChange={onChange} />);

    const input = screen.getByLabelText('Nome');
    expect(input).toHaveAttribute('type', 'text');

    await user.type(input, 'Ana');

    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('aceita um type explícito (ex.: password)', () => {
    render(<Campo label="Senha" type="password" value="" onChange={() => {}} />);

    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
  });
});
