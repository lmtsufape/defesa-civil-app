import { FormEvent, useState } from 'react';
import { SENHA_MINIMA } from '@/domain/entities';
import Button from '../Button';
import Input from '../Input';
import { LockIcon } from '../icons';
import './TrocaSenhaForm.css';

export interface ErrosTrocaSenhaForm {
  senhaAtual?: string;
  novaSenha?: string;
  geral?: string;
}

export interface TrocaSenhaFormProps {
  /** Ex: "Senha temporária" no primeiro acesso. */
  rotuloSenhaAtual?: string;
  textoBotao?: string;
  isLoading?: boolean;
  /** Erros que o servidor devolveu na última tentativa. */
  erros?: ErrosTrocaSenhaForm;
  onTrocar: (troca: { senhaAtual: string; novaSenha: string; confirmacao: string }) => void;
}

type ErrosLocais = ErrosTrocaSenhaForm & { confirmacao?: string };

/** Senha atual, nova senha e confirmação, conferidas aqui antes de ir ao servidor. */
const TrocaSenhaForm = ({
  rotuloSenhaAtual = 'Senha atual',
  textoBotao = 'Salvar nova senha',
  isLoading = false,
  erros = {},
  onTrocar,
}: TrocaSenhaFormProps) => {
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [errosLocais, setErrosLocais] = useState<ErrosLocais>({});

  const validar = (): ErrosLocais => {
    const encontrados: ErrosLocais = {};
    if (!senhaAtual) encontrados.senhaAtual = `Informe a ${rotuloSenhaAtual.toLowerCase()}.`;
    if (novaSenha.length < SENHA_MINIMA) {
      encontrados.novaSenha = `A nova senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
    } else if (novaSenha === senhaAtual) {
      encontrados.novaSenha = 'A nova senha precisa ser diferente da atual.';
    }
    if (confirmacao !== novaSenha) encontrados.confirmacao = 'A confirmação não confere com a nova senha.';
    return encontrados;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    const encontrados = validar();
    setErrosLocais(encontrados);
    if (Object.keys(encontrados).length === 0) onTrocar({ senhaAtual, novaSenha, confirmacao });
  };

  return (
    <form className="troca-senha-form" onSubmit={handleSubmit} noValidate>
      <Input
        type="password"
        label={rotuloSenhaAtual}
        autoComplete="current-password"
        leftIcon={<LockIcon />}
        showPasswordToggle
        value={senhaAtual}
        error={errosLocais.senhaAtual ?? erros.senhaAtual}
        onChange={(e) => setSenhaAtual(e.target.value)}
        disabled={isLoading}
      />
      <Input
        type="password"
        label="Nova senha"
        autoComplete="new-password"
        leftIcon={<LockIcon />}
        showPasswordToggle
        value={novaSenha}
        error={errosLocais.novaSenha ?? erros.novaSenha}
        helperText={`Pelo menos ${SENHA_MINIMA} caracteres.`}
        onChange={(e) => setNovaSenha(e.target.value)}
        disabled={isLoading}
      />
      <Input
        type="password"
        label="Confirme a nova senha"
        autoComplete="new-password"
        leftIcon={<LockIcon />}
        showPasswordToggle
        value={confirmacao}
        error={errosLocais.confirmacao}
        onChange={(e) => setConfirmacao(e.target.value)}
        disabled={isLoading}
      />

      {erros.geral && (
        <div className="troca-senha-form__erro" role="alert">
          {erros.geral}
        </div>
      )}

      <Button type="submit" size="lg" fullWidth loading={isLoading}>
        {textoBotao}
      </Button>
    </form>
  );
};

export default TrocaSenhaForm;
