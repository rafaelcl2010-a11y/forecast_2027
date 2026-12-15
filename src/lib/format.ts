/** Formatação pt-BR compartilhada pelo dashboard e pela exportação. */

const inteiro = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
});

function decimalFormat(digitos: number): Intl.NumberFormat {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: digitos,
    maximumFractionDigits: digitos,
  });
}

export function fmtInt(valor: number): string {
  return inteiro.format(Number.isFinite(valor) ? valor : 0);
}

export function fmtDec(
  valor: number | null | undefined,
  digitos = 1,
): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) {
    return '—';
  }
  return decimalFormat(digitos).format(valor);
}

export function fmtPct(
  valor: number | null | undefined,
  digitos = 1,
): string {
  const texto = fmtDec(valor, digitos);
  return texto === '—' ? texto : `${texto}%`;
}

export function fmtMes(mes: string): string {
  const [ano, mesNum] = mes.split('-');
  if (!ano || !mesNum) return mes || '—';

  const data = new Date(Date.UTC(Number(ano), Number(mesNum) - 1, 1));
  if (Number.isNaN(data.getTime())) return mes;

  const texto = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(data);

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Número sem agrupamento de milhar e com vírgula decimal, ideal para CSV. */
export function csvNumero(valor: number, digitos = 6): string {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return new Intl.NumberFormat('pt-BR', {
    useGrouping: false,
    minimumFractionDigits: digitos,
    maximumFractionDigits: digitos,
  }).format(seguro);
}

/** Escapa uma célula CSV (separador `;`), incluindo aspas duplas. */
export function csvTexto(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return `"${texto.replace(/"/g, '""')}"`;
}
