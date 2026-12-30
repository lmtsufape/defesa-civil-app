import { FormEvent, useState } from 'react';
import { Button, EmailIcon, Input, LockIcon, RadioGroup, RadioOption } from '@/components';
import { NovaConta, PerfilUsuario, ROTULO_PERFIL, SENHA_MINIMA } from '@/domain/entities';
import { ErrosCadastroConta } from '@/services';
import { validarEmail } from '@/utils/validation';

export interface NovaContaFormProps {
  isLoading?: boolean;
  /** Erros que o servidor devolveu na última tentativa (ex: e-mail já cadastrado). */
  erros?: ErrosCadastroConta;
  onCadastrar: (nova: NovaConta) => void;
}

const PERFIS: PerfilUsuario[] = ['vistoriador', 'administrador'];

/** Nome, e-mail, senha temporária e perfil da conta nova, conferidos antes de ir ao servidor. */
const NovaContaForm = ({ isLoading = false, erros = {}, onCadastrar }: NovaContaFormProps) => {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [perfil, setPerfil] = useState<PerfilUsuario>('vistoriador');
  const [errosLocais, setErrosLocais] = useState<ErrosCadastroConta>({});

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    const encontrados: ErrosCadastroConta = {};
    if (!nome.trim()) encontrados.nome = 'Informe o nome.';
    if (!email.trim()) encontrados.email = 'Informe o e-mail.';
    else if (!validarEmail(email.trim())) encontrados.email = 'O e-mail informado não é válido.';
    if (senha.length < SENHA_MINIMA) {
      encontrados.senha = `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
    }
    setErrosLocais(encontrados);
    if (Object.keys(encontrados).length === 0) {
      onCadastrar({ nome: nome.trim(), email: email.trim(), senha, perfil });
    }
  };

  return (
    <form className="usuarios-form" onSubmit={handleSubmit} noValidate>
      <Input
        label="Nome"
        autoComplete="off"
        value={nome}
        error={errosLocais.nome ?? erros.nome}
        onChange={(e) => setNome(e.target.value)}
        disabled={isLoading}
      />
      <Input
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="off"
        leftIcon={<EmailIcon />}
        value={email}
        error={errosLocais.email ?? erros.email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={isLoading}
      />
      <Input
        label="Senha temporária"
        type="password"
        autoComplete="new-password"
        leftIcon={<LockIcon />}
        showPasswordToggle
        value={senha}
        error={errosLocais.senha ?? erros.senha}
        helperText={`Pelo menos ${SENHA_MINIMA} caracteres. A pessoa troca no primeiro acesso.`}
        onChange={(e) => setSenha(e.target.value)}
        disabled={isLoading}
      />
      <RadioGroup label="Perfil" helperText="O administrador também cadastra usuários, vê todas as vistorias e homologa.">
        {PERFIS.map((p) => (
          <RadioOption
            key={p}
            label={ROTULO_PERFIL[p]}
            value={p}
            checked={perfil === p}
            onChange={() => setPerfil(p)}
            disabled={isLoading}
          />
        ))}
      </RadioGroup>

      {erros.geral && (
        <div className="usuarios-erro" role="alert">
          {erros.geral}
        </div>
      )}

      <Button type="submit" size="lg" fullWidth loading={isLoading}>
        Cadastrar
      </Button>
    </form>
  );
};

export default NovaContaForm;
