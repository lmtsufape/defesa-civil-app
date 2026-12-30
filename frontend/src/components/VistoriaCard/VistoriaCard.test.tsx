import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { StatusVistoria, Vistoria } from '@/domain/entities';
import VistoriaCard from './VistoriaCard';

const vistoria = (status: StatusVistoria): Vistoria => ({
  id: '10',
  nomeSolicitante: 'Maria da Silva',
  endereco: 'Rua A, 1',
  protocolo: '2026/00042',
  status,
  dataCriacao: new Date('2026-12-20T10:00:00Z'),
  agenteResponsavelId: '3',
  agenteResponsavelNome: 'Paulo Agente',
});

describe('VistoriaCard', () => {
  it('na própria vistoria: Continuar na fila, Assinar a enviada, sem mostrar o autor', () => {
    const onContinuar = vi.fn();
    const { rerender } = render(<VistoriaCard vistoria={vistoria(StatusVistoria.PENDENTE)} onContinuar={onContinuar} />);
    fireEvent.click(screen.getByRole('button', { name: /Continuar/ }));
    expect(onContinuar).toHaveBeenCalled();

    rerender(<VistoriaCard vistoria={vistoria(StatusVistoria.ENVIADA)} />);
    expect(screen.getByRole('button', { name: /Assinar/ })).toBeInTheDocument();
    expect(screen.queryByText(/Vistoriador:/)).not.toBeInTheDocument();
  });

  it('na vistoria de outro agente: mostra o autor e só oferece Homologar (assinada) ou Ver detalhes', () => {
    const onVerDetalhes = vi.fn();
    const { rerender } = render(
      <VistoriaCard vistoria={vistoria(StatusVistoria.ASSINADA)} deOutroAgente onVerDetalhes={onVerDetalhes} />
    );
    expect(screen.getByText('Vistoriador: Paulo Agente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Homologar/ }));
    expect(onVerDetalhes).toHaveBeenCalledWith(expect.objectContaining({ id: '10' }));

    rerender(<VistoriaCard vistoria={vistoria(StatusVistoria.ENVIADA)} deOutroAgente onVerDetalhes={onVerDetalhes} />);
    expect(screen.getByRole('button', { name: /Ver detalhes/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assinar/ })).not.toBeInTheDocument();
  });
});
