import { fireEvent, render, screen } from '@testing-library/react';
import { IonApp, IonRouterOutlet } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Route } from 'react-router-dom';
import { vi } from 'vitest';
import { StatusVistoria, Vistoria } from '@/domain/entities';

const state = vi.hoisted(() => ({ listar: vi.fn() }));

vi.mock('@/services', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services')>();
  return { ...original, assinaturaService: { listarPendentesDeHomologacao: state.listar } };
});

const { default: Homologacoes } = await import('./Homologacoes');

const assinada: Vistoria = {
  id: '10',
  nomeSolicitante: 'Maria da Silva',
  endereco: 'Rua A, 1',
  protocolo: '2026/00042',
  status: StatusVistoria.ASSINADA,
  dataCriacao: new Date('2026-12-20T10:00:00Z'),
  agenteResponsavelId: '3',
  agenteResponsavelNome: 'Paulo Agente',
};

const abrir = () =>
  render(
    <IonApp>
      <IonReactRouter>
        <IonRouterOutlet>
          <Route path="/" element={<Homologacoes />} />
          <Route path="/visualizacao-vistoria/:id" element={<p>Documento aberto</p>} />
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );

beforeEach(() => {
  state.listar.mockReset();
  // O teste que abre o documento muda o endereço; os outros começam na lista.
  window.history.replaceState({}, '', '/');
});

describe('Homologacoes', () => {
  it('lista as vistorias assinadas com o autor e abre o documento para homologar', async () => {
    state.listar.mockResolvedValue([assinada]);
    abrir();

    expect(await screen.findByText('Vistoriador: Paulo Agente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Homologar/ }));

    expect(await screen.findByText('Documento aberto')).toBeInTheDocument();
  });

  it('avisa quando não há nada para homologar', async () => {
    state.listar.mockResolvedValue([]);
    abrir();

    expect(await screen.findByText('Nenhuma vistoria aguardando homologação.')).toBeInTheDocument();
  });

  it('sem internet, avisa e deixa tentar de novo', async () => {
    state.listar.mockRejectedValueOnce({ message: 'x', status: 0 }).mockResolvedValueOnce([assinada]);
    abrir();

    expect(await screen.findByRole('alert')).toHaveTextContent(/Sem conexão/);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByText('Maria da Silva')).toBeInTheDocument();
  });
});
