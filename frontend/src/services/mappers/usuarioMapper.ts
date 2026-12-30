import { Usuario } from '@/domain/entities';

/**
 * Aceita o usuário como a API devolve (`name`, `deve_trocar_senha`) e como o
 * app guarda na sessão do aparelho (`nome`, `deveTrocarSenha`).
 */
type LaravelUserShape = {
  id: number | string;
  name?: string;
  nome?: string;
  email?: string;
  cargo?: string;
  matricula?: string;
  perfil?: string;
  deve_trocar_senha?: boolean;
  deveTrocarSenha?: boolean;
  [key: string]: unknown;
};

export const mapearUsuario = (raw: unknown): Usuario | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<LaravelUserShape>;
  const id = obj.id != null ? String(obj.id) : '';
  const nome = obj.nome ?? obj.name ?? '';
  const email = obj.email ?? '';
  if (!id || !email) return null;
  return {
    id,
    nome,
    email,
    cargo: obj.cargo,
    matricula: obj.matricula,
    // Sessão salva antes de o perfil existir: vale como vistoriador.
    perfil: obj.perfil === 'administrador' ? 'administrador' : 'vistoriador',
    deveTrocarSenha: (obj.deveTrocarSenha ?? obj.deve_trocar_senha) === true,
  };
};
