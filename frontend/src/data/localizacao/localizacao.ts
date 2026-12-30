import { Geolocation } from '@capacitor/geolocation';

export interface Coordenadas {
  latitude: number;
  longitude: number;
}

/**
 * Onde o aparelho está agora (registrado junto com a assinatura). Nunca
 * impede a assinatura: sem permissão, com o GPS desligado ou sem sinal em
 * `timeoutMs`, devolve `null` e a assinatura segue sem localização.
 */
export const obterLocalizacaoAtual = async (timeoutMs = 8000): Promise<Coordenadas | null> => {
  try {
    const { coords } = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: timeoutMs,
      // Uma posição de até 1 minuto atrás serve: o agente está no local da vistoria.
      maximumAge: 60_000,
    });
    return { latitude: coords.latitude, longitude: coords.longitude };
  } catch (e) {
    console.warn('Localização indisponível; a assinatura segue sem ela.', e);
    return null;
  }
};
