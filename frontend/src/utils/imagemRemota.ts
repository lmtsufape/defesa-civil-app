import { getDevHeaders } from '@/data/api/env';

/**
 * Converte uma URL de imagem remota em data:URL base64.
 *
 * A requisição é feita via `fetch` para poder enviar os cabeçalhos de dev
 * (ex.: `ngrok-skip-browser-warning`). Um `<img src>` comum não envia esses
 * cabeçalhos, e no celular o ngrok responde com a página de aviso HTML em vez
 * da imagem.
 *
 * Retorna null silenciosamente em caso de falha.
 */
export const urlParaBase64 = async (src: string): Promise<string | null> => {
  try {
    const response = await fetch(src, {
      mode: 'cors',
      headers: getDevHeaders(),
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) return null;
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.warn('[imagemRemota] Falha ao converter imagem para base64:', src, e);
    return null;
  }
};
