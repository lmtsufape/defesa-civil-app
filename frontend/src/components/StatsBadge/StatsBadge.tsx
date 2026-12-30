import { ContagemVistorias } from '@/domain/entities';
import './StatsBadge.css';

export interface StatsBadgeProps {
  contagem: ContagemVistorias;
}

const StatsBadge = ({ contagem }: StatsBadgeProps) => {
  return (
    <div className="stats-badge">
      <div className="stats-badge__item stats-badge__item--pendentes">
        <span className="stats-badge__number">{contagem.pendentes}</span>
        <span className="stats-badge__label">Pendentes</span>
      </div>
      <div className="stats-badge__item stats-badge__item--enviadas">
        <span className="stats-badge__number">{contagem.enviadas}</span>
        <span className="stats-badge__label">A assinar</span>
      </div>
      <div className="stats-badge__item stats-badge__item--assinadas">
        <span className="stats-badge__number">{contagem.assinadas}</span>
        <span className="stats-badge__label">Assinadas</span>
      </div>
    </div>
  );
};

export default StatsBadge;
