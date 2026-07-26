export function mascararCpf(cpf) {
  if (!cpf || cpf === 'Não informado') return cpf || 'Não informado';

  const digitos = String(cpf).replace(/\D/g, '');

  if (digitos.length !== 11) return 'CPF protegido';

  return `***.***.***-${digitos.slice(-2)}`;
}
