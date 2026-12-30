import './UserHeader.css';

export interface UserHeaderProps {
  nome: string;
  avatarInicial?: string;
  prefixo?: string;
  /** Com `onClick`, vira um botão (ex: abrir o perfil). */
  onClick?: () => void;
  ariaLabel?: string;
}

const UserHeader = ({
  nome,
  avatarInicial,
  prefixo = 'Agen.',
  onClick,
  ariaLabel,
}: UserHeaderProps) => {
  const inicial = avatarInicial ?? nome.charAt(0).toUpperCase();
  const conteudo = (
    <>
      <span className="user-header__avatar">{inicial}</span>
      <span className="user-header__nome">
        {prefixo} {nome}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button type="button" className="user-header user-header--botao" onClick={onClick} aria-label={ariaLabel}>
        {conteudo}
      </button>
    );
  }

  return <div className="user-header">{conteudo}</div>;
};

export default UserHeader;
