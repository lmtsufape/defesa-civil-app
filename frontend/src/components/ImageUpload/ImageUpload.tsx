import { useState } from 'react';
import { useIonActionSheet } from '@ionic/react';
import { Camera, MediaResult } from '@capacitor/camera';
import { cameraOutline, close, imagesOutline } from 'ionicons/icons';
import { compactarImagem } from '@/utils/compactarImagem';
import './ImageUpload.css';

/**
 * Propriedades do componente ImageUpload.
 */
export interface ImageUploadProps {
  /** Label exibida ACIMA da área de upload. */
  label?: string;
  /** Texto principal da área vazia. Default: `Adicionar imagem`. */
  placeholder?: string;
  /** Texto secundário da área vazia. */
  placeholderSub?: string;
  /** Lista de imagens atuais em base64 (data URL) ou URLs remotas. */
  value: string[];
  /** Chamado com a lista atualizada de imagens ao adicionar ou remover. */
  onChange: (imagens: string[]) => void;
  /** Limite máximo de imagens por campo (omitido = ilimitado). */
  maxImages?: number;
  /** Mensagem de erro (texto em vermelho, borda vermelha). */
  error?: string;
  /** Desabilita a seleção e a remoção. */
  disabled?: boolean;
  /** Maior lado (largura ou altura) da imagem final, em px. Default: `1280`. */
  dimensaoMaxima?: number;
  /** Qualidade do JPEG final, de 0 a 1. Default: `0.7`. */
  qualidade?: number;
}

type OrigemImagem = 'camera' | 'galeria';

const ImagePlusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 5h6" />
    <path d="M19 2v6" />
    <path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    <circle cx="9" cy="9" r="2" />
  </svg>
);

const ZoomInIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" x2="16.65" y1="21" y2="16.65" />
    <line x1="11" x2="11" y1="8" y2="14" />
    <line x1="8" x2="14" y1="11" y2="11" />
  </svg>
);

const ZoomOutIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" x2="16.65" y1="21" y2="16.65" />
    <line x1="8" x2="14" y1="11" y2="11" />
  </svg>
);

/** Abre a câmera (1 foto) ou a galeria (seleção múltipla) e devolve as mídias escolhidas. */
const obterMidias = async (
  origem: OrigemImagem,
  limiteRestante?: number
): Promise<MediaResult[]> => {
  if (origem === 'camera') {
    const midia = await Camera.takePhoto({ webUseInput: true });
    return midia ? [midia] : [];
  }
  const { results } = await Camera.chooseFromGallery({
    allowMultipleSelection: true,
    limit: limiteRestante ?? 0,
    webUseInput: true,
  });
  return results ?? [];
};

/** O plugin rejeita a Promise quando o usuário fecha a câmera/galeria sem escolher. */
const foiCancelado = (erro: unknown) =>
  erro instanceof Error && /cancel/i.test(erro.message);

/**
 * Campo de upload para uma ou mais fotos no mesmo campo, com pré-visualização
 * em grade, remoção individual e adição incremental pela câmera ou galeria.
 */
const ImageUpload = ({
  label,
  placeholder = 'Adicionar imagens',
  placeholderSub = 'Toque para tirar foto ou escolher uma ou mais da galeria',
  value,
  onChange,
  maxImages,
  error,
  disabled = false,
  dimensaoMaxima = 1280,
  qualidade = 0.7,
}: ImageUploadProps) => {
  const [presentActionSheet] = useIonActionSheet();
  const [erroLeitura, setErroLeitura] = useState('');
  const [processando, setProcessando] = useState(false);
  /** Índice da imagem expandida (exibida inteira, sem corte), ou `null`. */
  const [expandida, setExpandida] = useState<number | null>(null);

  const imagens = Array.isArray(value) ? value.filter(Boolean) : value ? [value] : [];
  const limiteAtingido = maxImages !== undefined && imagens.length >= maxImages;
  const bloqueado = disabled || processando;

  const carregar = async (origem: OrigemImagem) => {
    if (limiteAtingido) return;
    setErroLeitura('');
    try {
      const restante = maxImages !== undefined ? Math.max(0, maxImages - imagens.length) : undefined;
      const midias = (await obterMidias(origem, restante)).filter((m) => !!m.webPath);
      if (midias.length === 0) return;

      const selecionadas = restante !== undefined ? midias.slice(0, restante) : midias;

      setProcessando(true);
      const novasImagens = await Promise.all(
        selecionadas.map(async (midia) => {
          const arquivo = await (await fetch(midia.webPath!)).blob();
          return compactarImagem(arquivo, dimensaoMaxima, qualidade);
        })
      );
      onChange([...imagens, ...novasImagens]);
    } catch (erro) {
      if (!foiCancelado(erro)) {
        setErroLeitura('Não foi possível carregar a(s) imagem(ns)');
      }
    } finally {
      setProcessando(false);
    }
  };

  const abrirOpcoes = () => {
    if (bloqueado || limiteAtingido) return;
    presentActionSheet({
      header: label ?? 'Adicionar imagens',
      buttons: [
        {
          text: 'Tirar foto',
          icon: cameraOutline,
          handler: () => {
            carregar('camera');
          },
        },
        {
          text: 'Escolher da galeria',
          icon: imagesOutline,
          handler: () => {
            carregar('galeria');
          },
        },
        { text: 'Cancelar', icon: close, role: 'cancel' },
      ],
    });
  };

  const removerImagem = (indice: number) => {
    if (bloqueado) return;
    onChange(imagens.filter((_, i) => i !== indice));
    setExpandida((atual) =>
      atual === null || atual === indice ? null : atual > indice ? atual - 1 : atual
    );
  };

  const alternarExpansao = (indice: number) => {
    setExpandida((atual) => (atual === indice ? null : indice));
  };

  const mensagemErro = error || erroLeitura;

  const classes = [
    'app-image-upload',
    mensagemErro ? 'app-image-upload--error' : '',
    disabled ? 'app-image-upload--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      {label && (
        <span className="app-image-upload__label">
          {label}
          {imagens.length > 0 && (
            <span className="app-image-upload__contador">
              {' '}
              ({imagens.length} {imagens.length === 1 ? 'foto' : 'fotos'})
            </span>
          )}
        </span>
      )}

      {imagens.length > 0 ? (
        <div className="app-image-upload__galeria">
          <div
            className={`app-image-upload__grid ${imagens.length === 1 ? 'app-image-upload__grid--unica' : ''
              }`}
          >
            {imagens.map((src, idx) => (
              <div
                key={`${idx}-${src.slice(0, 32)}`}
                className={`app-image-upload__item ${expandida === idx ? 'app-image-upload__item--expandida' : ''
                  }`}
              >
                <div className="app-image-upload__imagem">
                  <img src={src} alt={`${label ?? 'Imagem'} ${idx + 1}`} />
                  <button
                    type="button"
                    className="app-image-upload__lupa"
                    onClick={() => alternarExpansao(idx)}
                    aria-label={expandida === idx ? `Reduzir foto ${idx + 1}` : `Ampliar foto ${idx + 1}`}
                    aria-pressed={expandida === idx}
                  >
                    {expandida === idx ? <ZoomOutIcon /> : <ZoomInIcon />}
                  </button>
                </div>
                <button
                  type="button"
                  className="app-image-upload__remover-item"
                  onClick={() => removerImagem(idx)}
                  disabled={bloqueado}
                  aria-label={`Remover foto ${idx + 1}`}
                >
                  Remover
                </button>
              </div>
            ))}
          </div>

          {!limiteAtingido && (
            <button
              type="button"
              className="app-image-upload__adicionar-mais"
              onClick={abrirOpcoes}
              disabled={bloqueado}
            >
              <ImagePlusIcon />
              <span>{processando ? 'Processando imagens…' : 'Adicionar mais fotos'}</span>
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="app-image-upload__vazio"
          onClick={abrirOpcoes}
          disabled={bloqueado}
        >
          <ImagePlusIcon />
          <span className="app-image-upload__placeholder">
            {processando ? 'Processando imagem…' : placeholder}
          </span>
          {placeholderSub && !processando && (
            <span className="app-image-upload__placeholder-sub">{placeholderSub}</span>
          )}
        </button>
      )}

      {mensagemErro && <span className="app-image-upload__error">{mensagemErro}</span>}
    </div>
  );
};

export default ImageUpload;