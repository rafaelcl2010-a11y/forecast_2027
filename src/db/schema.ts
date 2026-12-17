import {
  integer,
  numeric,
  pgTable,
  serial,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const fichaTecnica = pgTable('ficha_tecnica', {
  codigoArtigo: text('codigo_artigo').primaryKey(),
  nomeArtigo: text('nome_artigo'),
  rpmPadrao: integer('rpm_padrao'),
  batidasPorMetro: numeric('batidas_por_metro', { mode: 'number' }),
  fioUrdumeTipo: text('fio_urdume_tipo'),
  consumoUrdumeKgM: numeric('consumo_urdume_kg_m', { mode: 'number' }),
  fioTramaTipo: text('fio_trama_tipo'),
  consumoTramaKgM: numeric('consumo_trama_kg_m', { mode: 'number' }),
  gramatura: numeric('gramatura', { mode: 'number' }),
  perdaPrevistaPct: numeric('perda_prevista_pct', { mode: 'number' }),
});

export const planejamentoMensal = pgTable(
  'planejamento_mensal',
  {
    id: serial('id').primaryKey(),
    mes: text('mes').notNull(), // formato YYYY-MM
    codigoArtigo: text('codigo_artigo')
      .notNull()
      .references(() => fichaTecnica.codigoArtigo),
    qtdTeares: integer('qtd_teares'),
    diasOperacao: integer('dias_operacao'),
    horasNominaisTear: numeric('horas_nominais_tear', { mode: 'number' }),
    horasSetupTotal: numeric('horas_setup_total', { mode: 'number' }),
    eficienciaPrevistaPct: numeric('eficiencia_prevista_pct', { mode: 'number' }),
  },
  (table) => [
    uniqueIndex('planejamento_mensal_mes_codigo_artigo_unique').on(
      table.mes,
      table.codigoArtigo,
    ),
  ],
);

export type FichaTecnica = typeof fichaTecnica.$inferSelect;
export type NewFichaTecnica = typeof fichaTecnica.$inferInsert;
export type PlanejamentoMensal = typeof planejamentoMensal.$inferSelect;
export type NewPlanejamentoMensal = typeof planejamentoMensal.$inferInsert;
