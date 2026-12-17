import { useEffect, useRef, useState } from 'react';
import Input, { InputProps } from '../Input';
import { CalendarIcon } from '../icons';
import { dataBrParaIso, dataIsoParaBr, mascararDataBr } from '@/utils/formatters';
import './DateInput.css';

export interface DateInputProps
  extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'rightIcon' | 'showPasswordToggle'> {
  /** Data no formato `AAAA-MM-DD` (o mesmo enviado para a API). */
  value: string;
  /** Recebe `AAAA-MM-DD`, ou string vazia enquanto a data estiver incompleta/inválida. */
  onChange: (valor: string) => void;
}

/**
 * Campo de data sempre exibido como `DD/MM/AAAA`, independente do idioma do aparelho
 * (o `type="date"` nativo segue o idioma do sistema e pode mostrar MM/DD/AAAA).
 * O ícone de calendário abre o seletor nativo do sistema.
 */
const DateInput = ({ value, onChange, error, disabled, placeholder, ...rest }: DateInputProps) => {
  const [texto, setTexto] = useState(() => dataIsoParaBr(value));
  const nativoRef = useRef<HTMLInputElement>(null);

  // Atualiza o texto quando o valor muda por fora (rascunho carregado, calendário etc.)
  useEffect(() => {
    if (dataBrParaIso(texto) !== value) setTexto(dataIsoParaBr(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleDigitar = (bruto: string) => {
    const mascarado = mascararDataBr(bruto);
    setTexto(mascarado);
    onChange(dataBrParaIso(mascarado));
  };

  const abrirCalendario = () => {
    const nativo = nativoRef.current;
    if (!nativo) return;
    try {
      nativo.showPicker();
    } catch {
      nativo.focus();
      nativo.click();
    }
  };

  const erroData = texto.length === 10 && !dataBrParaIso(texto) ? 'Data inválida' : undefined;

  return (
    <Input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={10}
      placeholder={placeholder ?? 'DD/MM/AAAA'}
      value={texto}
      onChange={(e) => handleDigitar(e.target.value)}
      error={error ?? erroData}
      disabled={disabled}
      rightIcon={
        <button
          type="button"
          className="app-date-input__picker"
          onClick={abrirCalendario}
          disabled={disabled}
          aria-label="Abrir calendário"
          title="Abrir calendário"
        >
          <CalendarIcon />
          <input
            ref={nativoRef}
            type="date"
            className="app-date-input__nativo"
            value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
            onChange={(e) => onChange(e.target.value)}
            tabIndex={-1}
            aria-hidden="true"
          />
        </button>
      }
    />
  );
};

export default DateInput;
