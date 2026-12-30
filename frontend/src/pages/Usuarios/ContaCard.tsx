import { ContaUsuario, ROTULO_PERFIL } from '@/domain/entities';

export interface ContaCardProps {
  conta: ContaUsuario;
  /** A conta de quem está logado: sem ações (não se desativa nem se redefine a si mesmo). */
  ehVoce: boolean;
  onDesativar: (conta: ContaUsuario) => void;
  onReativar: (conta: ContaUsuario) => void;
  onRedefinirSenha: (conta: ContaUsuario) => void;
}

const ContaCard = ({ conta, ehVoce, onDesativar, onReativar, onRedefinirSenha }: ContaCardProps) => (
  <article className={`conta-card ${conta.ativo ? '' : 'conta-card--desativada'}`}>
    <div className="conta-card__dados">
      <h3 className="conta-card__nome">
        {conta.nome}
        {ehVoce && <span className="conta-card__voce"> (você)</span>}
      </h3>
      <p className="conta-card__email">{conta.email}</p>
      <div className="conta-card__etiquetas">
        <span className={`conta-card__etiqueta conta-card__etiqueta--${conta.perfil}`}>{ROTULO_PERFIL[conta.perfil]}</span>
        {!conta.ativo && <span className="conta-card__etiqueta conta-card__etiqueta--desativada">Desativada</span>}
        {conta.ativo && conta.deveTrocarSenha && (
          <span className="conta-card__etiqueta conta-card__etiqueta--temporaria">Senha temporária</span>
        )}
      </div>
    </div>

    {!ehVoce && (
      <div className="conta-card__acoes">
        {conta.ativo ? (
          <>
            <button type="button" className="conta-card__acao" onClick={() => onRedefinirSenha(conta)}>
              Redefinir senha
            </button>
            <button type="button" className="conta-card__acao conta-card__acao--perigo" onClick={() => onDesativar(conta)}>
              Desativar
            </button>
          </>
        ) : (
          <button type="button" className="conta-card__acao" onClick={() => onReativar(conta)}>
            Reativar
          </button>
        )}
      </div>
    )}
  </article>
);

export default ContaCard;
