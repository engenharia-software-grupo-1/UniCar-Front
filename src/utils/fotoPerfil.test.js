import { describe, expect, it } from 'vitest';
import { obterFotoPerfil } from './fotoPerfil.js';

describe('obterFotoPerfil', () => {
  it('aceita os nomes de campo usados pelas respostas da API', () => {
    expect(obterFotoPerfil({ linkFoto: 'https://cdn.unicar.test/ana.jpg' })).toBe(
      'https://cdn.unicar.test/ana.jpg',
    );
    expect(obterFotoPerfil({ fotoPerfil: 'data:image/png;base64,abc' })).toBe(
      'data:image/png;base64,abc',
    );
  });

  it('não interpreta iniciais como se fossem uma imagem', () => {
    expect(obterFotoPerfil({ avatar: 'MA' })).toBe('');
  });

  it('encontra a foto em objetos aninhados retornados pela API', () => {
    expect(obterFotoPerfil({
      usuario: { fotoPerfilUrl: 'https://cdn.unicar.test/usuario.jpg' },
    })).toBe('https://cdn.unicar.test/usuario.jpg');
  });

  it('aceita URLs blob usadas no preview da foto', () => {
    expect(obterFotoPerfil({ imagemPerfil: 'blob:http://localhost/foto' }))
      .toBe('blob:http://localhost/foto');
  });
});
