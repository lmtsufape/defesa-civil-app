import { mapearUsuario } from './usuarioMapper';

describe('mapearUsuario', () => {
  it('lê o perfil e a troca de senha pendente como a API devolve', () => {
    expect(
      mapearUsuario({ id: 7, name: 'Ana', email: 'ana@dc.gov.br', perfil: 'administrador', deve_trocar_senha: true })
    ).toMatchObject({ id: '7', nome: 'Ana', perfil: 'administrador', deveTrocarSenha: true });
  });

  it('lê a sessão como o app guarda no aparelho', () => {
    expect(
      mapearUsuario({ id: '7', nome: 'Ana', email: 'ana@dc.gov.br', perfil: 'vistoriador', deveTrocarSenha: false })
    ).toMatchObject({ perfil: 'vistoriador', deveTrocarSenha: false });
  });

  it('sessão salva antes de o perfil existir vale como vistoriador sem troca pendente', () => {
    expect(mapearUsuario({ id: '7', nome: 'Ana', email: 'ana@dc.gov.br' })).toMatchObject({
      perfil: 'vistoriador',
      deveTrocarSenha: false,
    });
  });

  it('perfil desconhecido não vira administrador', () => {
    expect(mapearUsuario({ id: 7, name: 'Ana', email: 'ana@dc.gov.br', perfil: 'chefe' })?.perfil).toBe('vistoriador');
  });
});
