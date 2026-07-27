// As respostas da API variam entre fotoUrl, linkFoto e fotoPerfil. Centralizar
// essa compatibilidade garante que todos os avatares mostrem a mesma foto.
export function obterFotoPerfil(usuario = {}) {
  const pessoas = [
    usuario,
    usuario.usuario,
    usuario.avaliador,
    usuario.autor,
    usuario.motorista,
    usuario.passageiro,
    usuario.participante,
  ].filter(Boolean);

  const foto = pessoas
    .flatMap((pessoa) => [
      pessoa.fotoUrl,
      pessoa.linkFoto,
      pessoa.fotoPerfil,
      pessoa.fotoPerfilUrl,
      pessoa.avatarUrl,
      pessoa.urlImagem,
      pessoa.profileImage,
      pessoa.imagemPerfil,
    ])
    .find((valor) => {
      const url = String(valor || '').trim();
      return /^(?:data:image\/|blob:|https?:\/\/)\S+$/i.test(url);
    });

  return String(foto || '').trim();
}
