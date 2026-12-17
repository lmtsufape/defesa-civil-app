import { FormEvent, useEffect, useState } from 'react';
import { IonContent, IonPage, useIonRouter } from '@ionic/react';
import { Button, EmailIcon, Input, Loading, LockIcon, PhoneIcon } from '@/components';
import { useAuthStore } from '@/store/useAuthStore';
import { isApiError } from '@/data';
import { validarEmail } from '@/utils/validation';
import './Login.css';

const LOGOS_PARCEIROS = [
  { src: '/logo-prefeitura-de-garanhuns.png', alt: 'Prefeitura de Garanhuns' },
  { src: '/logo-defesa-civil.png', alt: 'Defesa Civil Garanhuns' },
  { src: '/Brasao-ufape.png', alt: 'UFAPE' },
  { src: '/Logo LMTS em Rede Multicolorida.png', alt: 'LMTS - Laboratório Multidisciplinar de Tecnologias Sociais' },
];

const Login = () => {
  const router = useIonRouter();
  const { login, isLoading, isAutenticado } = useAuthStore();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<{ email?: string; senha?: string; geral?: string }>({});

  useEffect(() => {
    if (isAutenticado) {
      router.push('/home', 'root', 'replace');
    }
  }, [isAutenticado, router]);

  const validar = () => {
    const novosErros: typeof erros = {};
    if (!email.trim()) {
      novosErros.email = 'Informe seu e-mail';
    } else if (!validarEmail(email)) {
      novosErros.email = 'E-mail inválido';
    }
    if (!senha.trim()) {
      novosErros.senha = 'Informe sua senha';
    } else if (senha.length < 6) {
      novosErros.senha = 'Senha deve ter no mínimo 6 caracteres';
    }
    setErros(novosErros);
    return Object.keys(novosErros).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validar()) return;
    try {
      setErros({});
      await login({ email, senha });
    } catch (err) {
      let mensagem = 'Falha ao entrar. Verifique suas credenciais.';
      if (isApiError(err)) {
        if (err.code === 'OFFLINE_SEM_CREDENCIAL') {
          mensagem = 'Primeiro acesso: conecte-se à internet para validar seu login neste dispositivo.';
        } else if (err.code === 'OFFLINE_SENHA_INVALIDA') {
          mensagem = 'Senha incorreta.';
        } else if (err.status === 0) {
          mensagem = 'Não foi possível conectar. Verifique sua internet e tente novamente.';
        }
      }
      setErros({ geral: mensagem });
    }
  };

  return (
    <IonPage className="login-page">
      <IonContent scrollY className="login-content">
        <div className="login-scroll">
          <header className="login-topo">
            <div className="login-logo">
              <img
                src="/logo-defesa-civil.png"
                alt="Defesa Civil Garanhuns-PE"
                draggable={false}
              />
            </div>
            <h1 className="login-title">Vistoria de Campo</h1>
            <div className="login-contato">
              <p className="login-contato__texto">
                Entre em contato para dúvidas ou solicitações de vistoria
              </p>
              <a className="login-contato__telefone" href="tel:+5587933005723">
                <PhoneIcon />
                (87) 93300-5723
              </a>
            </div>
          </header>

          <main className="login-painel">
            <div className="login-wrapper">
              <div className="login-cabecalho">
                <h2 className="login-cabecalho__titulo">Login</h2>
                <p className="login-subtitle">
                  Acesso restrito a agentes credenciados para vistorias técnicas
                </p>
              </div>

              <form className="login-form" onSubmit={handleSubmit} noValidate>
                <Input
                  label="E-mail"
                  type="email"
                  placeholder="Digite seu e-mail"
                  autoComplete="email"
                  inputMode="email"
                  leftIcon={<EmailIcon />}
                  value={email}
                  error={erros.email}
                  onChange={(e) => setEmail(e.target.value)}
                />

                <Input
                  label="Senha"
                  type="password"
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                  leftIcon={<LockIcon />}
                  showPasswordToggle
                  value={senha}
                  error={erros.senha}
                  onChange={(e) => setSenha(e.target.value)}
                />

                {erros.geral && <div className="login-error-msg">{erros.geral}</div>}

                <div className="login-actions">
                  <Button type="submit" size="xl" fullWidth loading={isLoading}>
                    Entrar
                  </Button>
                </div>
              </form>

              {isLoading && (
                <div className="login-loading">
                  <Loading label="Autenticando..." size="md" color="orange" />
                </div>
              )}
            </div>

            <footer className="login-footer">
              <h3 className="login-parceiros__titulo">Parceiros</h3>
              <div className="login-parceiros">
                {LOGOS_PARCEIROS.map((logo) => (
                  <img
                    key={logo.src}
                    src={encodeURI(logo.src)}
                    alt={logo.alt}
                    className="login-parceiros__logo"
                    draggable={false}
                  />
                ))}
              </div>
              <span className="login-footer__versao">Sistema Municipal de Proteção Civil v1.0</span>
            </footer>
          </main>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Login;
