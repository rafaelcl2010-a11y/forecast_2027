import { asc, eq, gt } from 'drizzle-orm';

import { db } from '@/db';
import { fichaTecnica, planejamentoMensal } from '@/db/schema';
import {
  consolidarForecast,
  fromDbRows,
  type ForecastItemInput,
  type ForecastSummary,
} from '@/lib/forecast-calculator';

export type ForecastData = {
  /** Mês consultado (YYYY-MM). */
  mes: string;
  /** Itens no formato aceito pelo motor de cálculo (dados puros, serializáveis). */
  itens: ForecastItemInput[];
  /** Consolidação calculada pelo motor. */
  resumo: ForecastSummary;
  /** Indica se não havia registros para o mês. */
  vazio: boolean;
};

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/**
 * Meses disponíveis no banco, ordenados (YYYY-MM).
 * Usado para montar o seletor — nunca inclui meses vazios ou futuros.
 */
export async function getMesesDisponiveis(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ mes: planejamentoMensal.mes })
    .from(planejamentoMensal)
    .where(gt(planejamentoMensal.qtdTeares, 0))
    .orderBy(asc(planejamentoMensal.mes));

  return rows.map((row) => row.mes).filter((mes): mes is string => Boolean(mes));
}

/**
 * Busca o planejamento do mês cruzado com a ficha técnica e passa os dados
 * pelo motor de cálculo puro. Consulta executada apenas no servidor.
 *
 * Inclui TODOS os artigos da ficha_tecnica: os que não têm planejamento no mês
 * entram com qtdTeares=0 e defaults do mês (permitindo simular sua entrada).
 */
export async function getForecastDoMes(mes: string): Promise<ForecastData> {
  const [fichas, planosMes] = await Promise.all([
    db
      .select({
        codigoArtigo: fichaTecnica.codigoArtigo,
        nomeArtigo: fichaTecnica.nomeArtigo,
        rpmPadrao: fichaTecnica.rpmPadrao,
        batidasPorMetro: fichaTecnica.batidasPorMetro,
        fioUrdumeTipo: fichaTecnica.fioUrdumeTipo,
        consumoUrdumeKgM: fichaTecnica.consumoUrdumeKgM,
        fioTramaTipo: fichaTecnica.fioTramaTipo,
        consumoTramaKgM: fichaTecnica.consumoTramaKgM,
        perdaPrevistaPct: fichaTecnica.perdaPrevistaPct,
      })
      .from(fichaTecnica)
      .orderBy(asc(fichaTecnica.codigoArtigo)),
    db
      .select({
        mes: planejamentoMensal.mes,
        codigoArtigo: planejamentoMensal.codigoArtigo,
        qtdTeares: planejamentoMensal.qtdTeares,
        diasOperacao: planejamentoMensal.diasOperacao,
        horasNominaisTear: planejamentoMensal.horasNominaisTear,
        horasSetupTotal: planejamentoMensal.horasSetupTotal,
        eficienciaPrevistaPct: planejamentoMensal.eficienciaPrevistaPct,
      })
      .from(planejamentoMensal)
      .where(eq(planejamentoMensal.mes, mes)),
  ]);

  const planoPorArtigo = new Map(planosMes.map((p) => [p.codigoArtigo, p]));

  // Defaults do mês derivados dos registros existentes (para artigos sem plano).
  const planosAtivos = planosMes.filter((p) => toFiniteNumber(p.qtdTeares) > 0);
  const basePlanos = planosAtivos.length > 0 ? planosAtivos : planosMes;
  const defaultDiasOperacao =
    basePlanos.find((p) => p.diasOperacao !== null && p.diasOperacao !== undefined)
      ?.diasOperacao ?? null;
  const defaultHorasNominaisTear =
    basePlanos.find((p) => p.horasNominaisTear !== null && p.horasNominaisTear !== undefined)
      ?.horasNominaisTear ?? 18.583333;
  const defaultHorasSetupTotal = 0;
  const defaultEficienciaPrevistaPct =
    basePlanos.find(
      (p) => p.eficienciaPrevistaPct !== null && p.eficienciaPrevistaPct !== undefined,
    )?.eficienciaPrevistaPct ?? 0;

  const itens: ForecastItemInput[] = fichas.map((ficha) => {
    const plan = planoPorArtigo.get(ficha.codigoArtigo);
    if (plan) {
      return fromDbRows(
        {
          codigoArtigo: ficha.codigoArtigo,
          nomeArtigo: ficha.nomeArtigo,
          rpmPadrao: ficha.rpmPadrao,
          batidasPorMetro: ficha.batidasPorMetro,
          fioUrdumeTipo: ficha.fioUrdumeTipo,
          consumoUrdumeKgM: ficha.consumoUrdumeKgM,
          fioTramaTipo: ficha.fioTramaTipo,
          consumoTramaKgM: ficha.consumoTramaKgM,
          perdaPrevistaPct: ficha.perdaPrevistaPct,
        },
        {
          mes,
          codigoArtigo: ficha.codigoArtigo,
          diasOperacao: plan.diasOperacao,
          qtdTeares: plan.qtdTeares,
          horasNominaisTear: plan.horasNominaisTear,
          horasSetupTotal: plan.horasSetupTotal,
          eficienciaPrevistaPct: plan.eficienciaPrevistaPct,
        },
      );
    }

    // Artigo da ficha técnica sem planejamento no mês: entra zerado para simulação.
    return {
      codigoArtigo: ficha.codigoArtigo,
      nomeArtigo: ficha.nomeArtigo ?? null,
      mes,
      diasOperacao: defaultDiasOperacao,
      qtdTeares: 0,
      horasNominaisTear: toFiniteNumber(defaultHorasNominaisTear, 18.583333),
      horasSetupTotal: toFiniteNumber(defaultHorasSetupTotal, 0),
      eficienciaPrevistaPct: toFiniteNumber(defaultEficienciaPrevistaPct, 0),
      rpmPadrao: toFiniteNumber(ficha.rpmPadrao),
      batidasPorMetro: toFiniteNumber(ficha.batidasPorMetro),
      fioUrdumeTipo: ficha.fioUrdumeTipo ?? null,
      consumoUrdumeKgM: toFiniteNumber(ficha.consumoUrdumeKgM),
      fioTramaTipo: ficha.fioTramaTipo ?? null,
      consumoTramaKgM: toFiniteNumber(ficha.consumoTramaKgM),
      perdaPrevistaPct: toFiniteNumber(ficha.perdaPrevistaPct),
    };
  });

  // O motor é puro; a consolidação filtra qtdTeares>0 internamente.
  const resumo = consolidarForecast(itens);

  return { mes, itens, resumo, vazio: resumo.itens.length === 0 };
}
