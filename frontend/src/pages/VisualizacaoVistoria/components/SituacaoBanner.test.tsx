import { render, screen } from '@testing-library/react';
import { SituacaoVistoria, StatusVistoria } from '@/domain/entities';
import { SituacaoBanner } from './SituacaoBanner';

const situacao = (status: StatusVistoria): SituacaoVistoria => ({
  status,
  protocolo: '2026/00042',
  autenticidade: null,
  donoId: '3',
  autorNome: 'Paulo Agente',
});

describe('SituacaoBanner', () => {
  it('para o dono, pede a assinatura dele', () => {
    render(<SituacaoBanner situacao={situacao(StatusVistoria.ENVIADA)} />);
    expect(screen.getByRole('status')).toHaveTextContent('Falta sua assinatura.');
  });

  it('para o administrador vendo a vistoria de outro, diz de quem falta a assinatura', () => {
    render(<SituacaoBanner situacao={situacao(StatusVistoria.ENVIADA)} ehDono={false} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aguardando a assinatura de Paulo Agente.');
  });

  it('avisa o administrador que falta a homologação', () => {
    render(<SituacaoBanner situacao={situacao(StatusVistoria.ASSINADA)} ehDono={false} podeHomologar />);
    expect(screen.getByRole('status')).toHaveTextContent('Falta a homologação.');
  });

  it('não pede homologação a quem não pode homologar', () => {
    render(<SituacaoBanner situacao={situacao(StatusVistoria.ASSINADA)} />);
    expect(screen.getByRole('status')).not.toHaveTextContent('Falta a homologação');
  });
});
