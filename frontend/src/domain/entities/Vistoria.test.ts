import { acoesDaVistoria, StatusVistoria } from './Vistoria';

const dono = { ehDono: true, ehAdministrador: false };
const adminVendoOutro = { ehDono: false, ehAdministrador: true };

describe('acoesDaVistoria', () => {
  it('o dono corrige até assinar e assina a enviada', () => {
    expect(acoesDaVistoria(StatusVistoria.PENDENTE, dono)).toEqual({
      podeCorrigir: true,
      podeAssinar: false,
      podeHomologar: false,
    });
    expect(acoesDaVistoria(StatusVistoria.ENVIADA, dono)).toEqual({
      podeCorrigir: true,
      podeAssinar: true,
      podeHomologar: false,
    });
    expect(acoesDaVistoria(StatusVistoria.ASSINADA, dono)).toEqual({
      podeCorrigir: false,
      podeAssinar: false,
      podeHomologar: false,
    });
  });

  it('o administrador nunca homologa a própria vistoria', () => {
    expect(acoesDaVistoria(StatusVistoria.ASSINADA, { ehDono: true, ehAdministrador: true }).podeHomologar).toBe(false);
  });

  it('na vistoria de outro, o administrador só homologa a assinada e não altera nada', () => {
    expect(acoesDaVistoria(StatusVistoria.ASSINADA, adminVendoOutro)).toEqual({
      podeCorrigir: false,
      podeAssinar: false,
      podeHomologar: true,
    });
    expect(acoesDaVistoria(StatusVistoria.ENVIADA, adminVendoOutro)).toEqual({
      podeCorrigir: false,
      podeAssinar: false,
      podeHomologar: false,
    });
    expect(acoesDaVistoria(StatusVistoria.HOMOLOGADA, adminVendoOutro).podeHomologar).toBe(false);
  });

  it('vistoriador vendo a vistoria de outro não tem ação nenhuma', () => {
    expect(acoesDaVistoria(StatusVistoria.ASSINADA, { ehDono: false, ehAdministrador: false })).toEqual({
      podeCorrigir: false,
      podeAssinar: false,
      podeHomologar: false,
    });
  });

  it('situação desconhecida não libera nada', () => {
    expect(acoesDaVistoria(null, dono)).toEqual({ podeCorrigir: false, podeAssinar: false, podeHomologar: false });
  });
});
