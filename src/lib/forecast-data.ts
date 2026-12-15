import { and, asc, eq, gt } from 'drizzle-orm';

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
  /** Itens já no formato aceito pelo motor de cálculo (dados puros, serializáveis). */
  itens: ForecastItemInput[];
  /** Consolidação calculada pelo motor. */
  resumo: ForecastSummary;
  /** Indica se não havia registros para o mês. */
  vazio: boolean;
};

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
 */
export async function getForecastDoMes(mes: string): Promise<ForecastData> {
  const rows = await db
    .select({
      // planejamento_mensal
      mesPlanejamento: planejamentoMensal.mes,
      codigoArtigo: planejamentoMensal.codigoArtigo,
      qtdTeares: planejamentoMensal.qtdTeares,
      diasOperacao: planejamentoMensal.diasOperacao,
      horasNominaisTear: planejamentoMensal.horasNominaisTear,
      horasSetupTotal: planejamentoMensal.horasSetupTotal,
      eficienciaPrevistaPct: planejamentoMensal.eficienciaPrevistaPct,
      // ficha_tecnica
      nomeArtigo: fichaTecnica.nomeArtigo,
      rpmPadrao: fichaTecnica.rpmPadrao,
      batidasPorMetro: fichaTecnica.batidasPorMetro,
      fioUrdumeTipo: fichaTecnica.fioUrdumeTipo,
      consumoUrdumeKgM: fichaTecnica.consumoUrdumeKgM,
      fioTramaTipo: fichaTecnica.fioTramaTipo,
      consumoTramaKgM: fichaTecnica.consumoTramaKgM,
      perdaPrevistaPct: fichaTecnica.perdaPrevistaPct,
    })
    .from(planejamentoMensal)
    .innerJoin(
      fichaTecnica,
      eq(planejamentoMensal.codigoArtigo, fichaTecnica.codigoArtigo),
    )
    .where(
      and(
        eq(planejamentoMensal.mes, mes),
        gt(planejamentoMensal.qtdTeares, 0),
      ),
    )
    .orderBy(asc(planejamentoMensal.codigoArtigo));

  const itens = rows.map((row) =>
    fromDbRows(
      {
        codigoArtigo: row.codigoArtigo,
        nomeArtigo: row.nomeArtigo,
        rpmPadrao: row.rpmPadrao,
        batidasPorMetro: row.batidasPorMetro,
        fioUrdumeTipo: row.fioUrdumeTipo,
        consumoUrdumeKgM: row.consumoUrdumeKgM,
        fioTramaTipo: row.fioTramaTipo,
        consumoTramaKgM: row.consumoTramaKgM,
        perdaPrevistaPct: row.perdaPrevistaPct,
      },
      {
        mes: row.mesPlanejamento,
        codigoArtigo: row.codigoArtigo,
        diasOperacao: row.diasOperacao,
        qtdTeares: row.qtdTeares,
        horasNominaisTear: row.horasNominaisTear,
        horasSetupTotal: row.horasSetupTotal,
        eficienciaPrevistaPct: row.eficienciaPrevistaPct,
      },
    ),
  );

  // O motor é puro; reutilizamos a consolidação para manter uma única fonte
  // de verdade entre a página, a simulação e a exportação.
  const resumo = consolidarForecast(itens);

  return { mes, itens, resumo, vazio: itens.length === 0 };
}
