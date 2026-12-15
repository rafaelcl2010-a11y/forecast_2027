import type { FichaTecnica, PlanejamentoMensal } from '@/db/schema';

/**
 * Capacidade nominal total da fÃ¡brica (nÃºmero de teares disponÃ­veis).
 * Usado para comparar alocaÃ§Ã£o vs. capacidade.
 */
export const CAPACIDADE_TOTAL_TEARES = 43;

export type ForecastItemInput = {
  /** Identificador do artigo (cÃ³digo). */
  codigoArtigo: string;
  /** Nome legÃ­vel do artigo (opcional, para exibiÃ§Ã£o). */
  nomeArtigo?: string | null;
  /** MÃªs de planejamento no formato YYYY-MM (opcional, para contexto). */
  mes?: string | null;
  /** Dias de operação no período (dias úteis do mês). */
  diasOperacao?: number | null;

  // Planejamento
  qtdTeares: number;
  /** Horas nominais por dia por tear (ex.: 18,583333 h/dia = 18h35min). */
  horasNominaisTear: number;
  horasSetupTotal: number; // horas de setup totais do conjunto (jÃ¡ no perÃ­odo)
  eficienciaPrevistaPct: number; // 0-100

  // Ficha tÃ©cnica
  rpmPadrao: number;
  batidasPorMetro: number;
  fioUrdumeTipo?: string | null;
  consumoUrdumeKgM: number; // kg por metro
  fioTramaTipo?: string | null;
  consumoTramaKgM: number; // kg por metro
  perdaPrevistaPct: number; // % aplicado sobre o consumo de fio
};

export type ForecastItemResult = ForecastItemInput & {
  /** Horas nominais totais do mÃªs (qtdTeares * diasOperacao * horasNominaisTear). */
  horasNominaisTotal: number;
  /** Horas efetivamente trabalhadas (nunca negativas). */
  horasTrabalhadas: number;
  /** Pontos (batidas) previstos no perÃ­odo. */
  pontosPrevistos: number;
  /** Metros de tecido previstos no perÃ­odo. */
  metrosPrevistos: number;
  /** Consumo de fio de urdume em kg (jÃ¡ com perda). */
  consumoUrdumeKg: number;
  /** Consumo de fio de trama em kg (jÃ¡ com perda). */
  consumoTramaKg: number;
  /** Consumo total de fios em kg (urdume + trama). */
  consumoTotalFioKg: number;
  /** Avisos de consistÃªncia detectados no cÃ¡lculo (nÃ£o lanÃ§am exceÃ§Ã£o). */
  avisos: string[];
};

export type ConsumoPorTipoFio = {
  tipoFio: string;
  /** Posição do fio na tecelagem; urdume e trama permanecem separados. */
  origem: 'urdume' | 'trama';
  consumoKg: number;
};

export type ForecastSummary = {
  capacidadeTotalTeares: number;
  tearesAlocados: number;
  /** tearesAlocados - capacidadeTotalTeares (positivo = acima da capacidade). */
  saldoTeares: number;
  /** Percentual de ocupaÃ§Ã£o da capacidade (tearesAlocados / capacidade * 100). */
  ocupacaoCapacidadePct: number;

  totalHorasNominais: number;
  totalHorasSetup: number;
  totalHorasTrabalhadas: number;

  totalPontosPrevistos: number;
  totalMetrosPrevistos: number;

  totalConsumoUrdumeKg: number;
  totalConsumoTramaKg: number;
  totalConsumoFioKg: number;

  /**
   * EficiÃªncia mÃ©dia ponderada por PONTOS previstos.
   * (soma(pontos_i * eficiencia_i) / soma(pontos_i)) â€” reflete o mix real de produÃ§Ã£o.
   * null quando nÃ£o hÃ¡ pontos previstos.
   */
  eficienciaMediaPonderadaPorPontosPct: number | null;
  /**
   * EficiÃªncia mÃ©dia ponderada por HORAS trabalhadas.
   * (soma(horasTrab_i * eficiencia_i) / soma(horasTrab_i)).
   * null quando nÃ£o hÃ¡ horas trabalhadas.
   */
  eficienciaMediaPonderadaPorHorasPct: number | null;

  /** Consumo agregado por tipo de fio e posição (urdume/trama separados). */
  consumoPorTipoFio: ConsumoPorTipoFio[];

  itens: ForecastItemResult[];
};

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function round(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Calcula os indicadores de forecast para um Ãºnico item/artigo no mÃªs.
 * FunÃ§Ã£o pura: nÃ£o acessa banco nem UI.
 */
export function calcularItemForecast(input: ForecastItemInput): ForecastItemResult {
  const avisos: string[] = [];

  const qtdTeares = Math.max(0, toFiniteNumber(input.qtdTeares));
  const horasNominaisTear = Math.max(0, toFiniteNumber(input.horasNominaisTear));
  const horasSetupTotal = Math.max(0, toFiniteNumber(input.horasSetupTotal));
  const eficienciaPrevistaPctRaw = toFiniteNumber(input.eficienciaPrevistaPct);
  const rpmPadrao = Math.max(0, toFiniteNumber(input.rpmPadrao));
  const batidasPorMetro = toFiniteNumber(input.batidasPorMetro);
  const consumoUrdumeKgM = Math.max(0, toFiniteNumber(input.consumoUrdumeKgM));
  const consumoTramaKgM = Math.max(0, toFiniteNumber(input.consumoTramaKgM));
  const perdaPrevistaPctRaw = toFiniteNumber(input.perdaPrevistaPct);

  // Contrato: eficiÃªncia e perda sÃ£o porcentagens (0-100). Valores acima de
  // 100 sÃ£o limitados a 100 e sinalizados, para nÃ£o distorcer o forecast.
  const eficienciaPrevistaPct = Math.min(100, Math.max(0, eficienciaPrevistaPctRaw));
  const perdaPrevistaPct = Math.min(100, Math.max(0, perdaPrevistaPctRaw));
  if (eficienciaPrevistaPctRaw > 100) {
    avisos.push('EficiÃªncia prevista acima de 100%: valor limitado a 100%.');
  }
  if (perdaPrevistaPctRaw > 100) {
    avisos.push('Perda prevista acima de 100%: valor limitado a 100%.');
  }

  // diasOperacao: dias Ãºteis do mÃªs. Quando nÃ£o informado/invÃ¡lido (<= 0),
  // as horas nominais ficam zeradas para nÃ£o inventar produÃ§Ã£o.
  const diasOperacaoRaw =
    input.diasOperacao === null || input.diasOperacao === undefined
      ? null
      : toFiniteNumber(input.diasOperacao);
  const diasOperacao = diasOperacaoRaw !== null && diasOperacaoRaw > 0 ? diasOperacaoRaw : 0;
  if (qtdTeares > 0 && diasOperacao === 0) {
    avisos.push(
      'Dias de operação não informados ou inválidos (<= 0): horas nominais zeradas.',
    );
  }

  // Horas nominais mensais = teares * dias Ãºteis * horas por dia por tear.
  const horasNominaisTotal = qtdTeares * diasOperacao * horasNominaisTear;
  const horasTrabalhadas = Math.max(0, horasNominaisTotal - horasSetupTotal);

  if (horasSetupTotal >= horasNominaisTotal && horasSetupTotal > 0) {
    avisos.push('Setup maior ou igual Ã s horas nominais: horas trabalhadas zeradas.');
  }

  // Batidas (picks) totais no perÃ­odo.
  const batidasPrevistas = horasTrabalhadas * 60 * rpmPadrao * (eficienciaPrevistaPct / 100);

  // "Pontos" no padrÃ£o da tecelagem (contador/leitura de produÃ§Ã£o): 1 ponto = 100 batidas.
  // MantÃ©m metros coerentes: metros = batidas / batidasPorMetro.
  const pontosPrevistos = batidasPrevistas / 100;

  let metrosPrevistos = 0;
  if (batidasPorMetro > 0) {
    metrosPrevistos = batidasPrevistas / batidasPorMetro;
  } else {
    if (batidasPrevistas > 0) {
      avisos.push(
        'batidasPorMetro invÃ¡lido (<= 0): metros previstos definidos como 0 para evitar divisÃ£o por zero.',
      );
    }
    metrosPrevistos = 0;
  }

  const fatorPerda = 1 + perdaPrevistaPct / 100;
  const consumoUrdumeKg = metrosPrevistos * consumoUrdumeKgM * fatorPerda;
  const consumoTramaKg = metrosPrevistos * consumoTramaKgM * fatorPerda;
  const consumoTotalFioKg = consumoUrdumeKg + consumoTramaKg;

  return {
    ...input,
    diasOperacao: input.diasOperacao ?? null,
    qtdTeares,
    horasNominaisTear,
    horasSetupTotal,
    eficienciaPrevistaPct,
    rpmPadrao,
    batidasPorMetro,
    consumoUrdumeKgM,
    consumoTramaKgM,
    perdaPrevistaPct,
    horasNominaisTotal: round(horasNominaisTotal),
    horasTrabalhadas: round(horasTrabalhadas),
    pontosPrevistos: round(pontosPrevistos),
    metrosPrevistos: round(metrosPrevistos),
    consumoUrdumeKg: round(consumoUrdumeKg),
    consumoTramaKg: round(consumoTramaKg),
    consumoTotalFioKg: round(consumoTotalFioKg),
    avisos,
  };
}

/**
 * Agrega consumo por tipo de fio e posição. O mesmo fio usado como urdume e
 * trama gera duas entradas distintas; apenas consumos da mesma posição são
 * somados entre os artigos.
 */
export function agregarConsumoPorTipoFio(
  itens: Pick<ForecastItemResult, 'fioUrdumeTipo' | 'fioTramaTipo' | 'consumoUrdumeKg' | 'consumoTramaKg'>[],
): ConsumoPorTipoFio[] {
  const map = new Map<string, ConsumoPorTipoFio>();

  const add = (tipoFioRaw: string | null | undefined, origem: 'urdume' | 'trama', kg: number) => {
    const tipoFio = (tipoFioRaw ?? '').trim();
    if (!tipoFio) return;
    if (!Number.isFinite(kg) || kg === 0) return;

    const chave = `${tipoFio}|${origem}`;
    const current = map.get(chave);
    if (!current) {
      map.set(chave, { tipoFio, origem, consumoKg: kg });
      return;
    }
    current.consumoKg += kg;
  };

  for (const item of itens) {
    add(item.fioUrdumeTipo, 'urdume', item.consumoUrdumeKg);
    add(item.fioTramaTipo, 'trama', item.consumoTramaKg);
  }

  return Array.from(map.values())
    .map((r) => ({ ...r, consumoKg: round(r.consumoKg) }))
    .sort(
      (a, b) =>
        a.tipoFio.localeCompare(b.tipoFio, 'pt-BR', { numeric: true }) ||
        (a.origem === b.origem ? 0 : a.origem === 'urdume' ? -1 : 1),
    );
}

/**
 * Consolida um conjunto de itens (ex.: todos os artigos de um mÃªs) em um resumo.
 * FunÃ§Ã£o pura.
 */
export function consolidarForecast(
  itens: ForecastItemInput[],
  capacidadeTotalTeares: number = CAPACIDADE_TOTAL_TEARES,
): ForecastSummary {
  // O planejamento ativo considera somente artigos com teares produzindo.
  // Itens zerados não entram nos totais nem retornam na lista consolidada.
  const resultados = itens
    .filter((item) => toFiniteNumber(item.qtdTeares) > 0)
    .map(calcularItemForecast);

  const sum = (sel: (r: ForecastItemResult) => number) =>
    resultados.reduce((acc, r) => acc + sel(r), 0);

  const tearesAlocados = sum((r) => r.qtdTeares);
  const totalHorasNominais = sum((r) => r.horasNominaisTotal);
  const totalHorasSetup = sum((r) => r.horasSetupTotal);
  const totalHorasTrabalhadas = sum((r) => r.horasTrabalhadas);
  const totalPontosPrevistos = sum((r) => r.pontosPrevistos);
  const totalMetrosPrevistos = sum((r) => r.metrosPrevistos);
  const totalConsumoUrdumeKg = sum((r) => r.consumoUrdumeKg);
  const totalConsumoTramaKg = sum((r) => r.consumoTramaKg);
  const totalConsumoFioKg = sum((r) => r.consumoTotalFioKg);

  const eficienciaMediaPonderadaPorPontosPct =
    totalPontosPrevistos > 0
      ? sum((r) => r.eficienciaPrevistaPct * r.pontosPrevistos) / totalPontosPrevistos
      : null;

  const eficienciaMediaPonderadaPorHorasPct =
    totalHorasTrabalhadas > 0
      ? sum((r) => r.eficienciaPrevistaPct * r.horasTrabalhadas) / totalHorasTrabalhadas
      : null;

  const saldoTeares = tearesAlocados - capacidadeTotalTeares;
  const ocupacaoCapacidadePct =
    capacidadeTotalTeares > 0 ? (tearesAlocados / capacidadeTotalTeares) * 100 : 0;

  return {
    capacidadeTotalTeares,
    tearesAlocados: round(tearesAlocados),
    saldoTeares: round(saldoTeares),
    ocupacaoCapacidadePct: round(ocupacaoCapacidadePct),

    totalHorasNominais: round(totalHorasNominais),
    totalHorasSetup: round(totalHorasSetup),
    totalHorasTrabalhadas: round(totalHorasTrabalhadas),

    totalPontosPrevistos: round(totalPontosPrevistos),
    totalMetrosPrevistos: round(totalMetrosPrevistos),

    totalConsumoUrdumeKg: round(totalConsumoUrdumeKg),
    totalConsumoTramaKg: round(totalConsumoTramaKg),
    totalConsumoFioKg: round(totalConsumoFioKg),

    eficienciaMediaPonderadaPorPontosPct:
      eficienciaMediaPonderadaPorPontosPct === null
        ? null
        : round(eficienciaMediaPonderadaPorPontosPct),
    eficienciaMediaPonderadaPorHorasPct:
      eficienciaMediaPonderadaPorHorasPct === null
        ? null
        : round(eficienciaMediaPonderadaPorHorasPct),

    consumoPorTipoFio: agregarConsumoPorTipoFio(resultados),
    itens: resultados,
  };
}

/**
 * Helper: monta o input do cÃ¡lculo a partir das linhas do banco (Drizzle schema).
 * NÃ£o consulta o banco â€” apenas adapta os tipos.
 */
export function fromDbRows(
  ficha: Pick<
    FichaTecnica,
    | 'codigoArtigo'
    | 'nomeArtigo'
    | 'rpmPadrao'
    | 'batidasPorMetro'
    | 'fioUrdumeTipo'
    | 'consumoUrdumeKgM'
    | 'fioTramaTipo'
    | 'consumoTramaKgM'
    | 'perdaPrevistaPct'
  >,
  plan: Pick<
    PlanejamentoMensal,
    | 'mes'
    | 'codigoArtigo'
    | 'diasOperacao'
    | 'qtdTeares'
    | 'horasNominaisTear'
    | 'horasSetupTotal'
    | 'eficienciaPrevistaPct'
  >,
): ForecastItemInput {
  return {
    codigoArtigo: plan.codigoArtigo,
    nomeArtigo: ficha.nomeArtigo ?? null,
    mes: plan.mes,
    diasOperacao: plan.diasOperacao ?? null,
    qtdTeares: toFiniteNumber(plan.qtdTeares),
    horasNominaisTear: toFiniteNumber(plan.horasNominaisTear),
    horasSetupTotal: toFiniteNumber(plan.horasSetupTotal),
    eficienciaPrevistaPct: toFiniteNumber(plan.eficienciaPrevistaPct),
    rpmPadrao: toFiniteNumber(ficha.rpmPadrao),
    batidasPorMetro: toFiniteNumber(ficha.batidasPorMetro),
    fioUrdumeTipo: ficha.fioUrdumeTipo ?? null,
    consumoUrdumeKgM: toFiniteNumber(ficha.consumoUrdumeKgM),
    fioTramaTipo: ficha.fioTramaTipo ?? null,
    consumoTramaKgM: toFiniteNumber(ficha.consumoTramaKgM),
    perdaPrevistaPct: toFiniteNumber(ficha.perdaPrevistaPct),
  };
}
