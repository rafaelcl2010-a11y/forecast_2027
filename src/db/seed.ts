import 'dotenv/config';

import path from 'node:path';
import { and, asc, eq, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as xlsx from 'xlsx';

import { fichaTecnica, planejamentoMensal } from './schema';

const XLSX_PATH = path.resolve(process.cwd(), 'Forecast.xlsx');

/**
 * Normaliza um valor numérico vindo do Excel.
 * - números JS: retorna direto (se finito)
 * - strings: remove espaços, troca vírgula decimal por ponto e parseia;
 *   aceita também formato de hora "HH:MM" (ex.: "18:35" -> 18.5833).
 * - null/undefined/vazio: retorna null.
 */
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const raw = value.trim();
    if (raw === '') return null;

    // Formato HH:MM ou H:MM (ex.: 18:35) -> horas decimais
    const hm = raw.match(/^(\d+):(\d{1,2})$/);
    if (hm) {
      const hours = Number(hm[1]);
      const minutes = Number(hm[2]);
      if (Number.isFinite(hours) && Number.isFinite(minutes) && minutes < 60) {
        return hours + minutes / 60;
      }
    }

    // Número com vírgula decimal (pt-BR) ou ponto.
    // Ex.: "84,5" -> 84.5 ; "1.234,56" -> 1234.56 ; "0.0672" -> 0.0672
    const hasComma = raw.includes(',');
    const hasDot = raw.includes('.');
    let normalized = raw;
    if (hasComma && hasDot) {
      // Assume ponto como milhar e vírgula como decimal (pt-BR)
      normalized = raw.replace(/\./g, '').replace(',', '.');
    } else if (hasComma) {
      normalized = raw.replace(',', '.');
    } else {
      normalized = raw;
    }

    const num = Number(normalized);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

/**
 * Normaliza horas nominais do tear.
 * Além de "HH:MM" e decimais, trata o caso de serial mal formatado na planilha
 * (ex.: 18583333 representando 18.583333 horas = 18h35min).
 */
function toHoras(value: unknown): number | null {
  const n = toNumber(value);
  if (n === null) return null;
  if (n > 0 && n <= 24) return n;
  // Caso típico: 18583333 (display "18,583,333") => 18.583333
  // Também cobre 1835? não - 1835 seria ambíguo; mas 18:35 já é tratado em toNumber.
  if (n > 24) {
    // Tenta reconstruir dividindo por potências de 10 até cair na faixa de horas de um turno.
    // Ex.: 18.583.333 -> 1.858.333 -> 185.833 -> 18.583333.
    let candidate = n;
    while (candidate > 24) {
      candidate = candidate / 10;
    }
    // 18583333 / 1000000 = 18.583333
    if (candidate > 0 && candidate <= 24) return candidate;
    // 1835 (18h35) como inteiro sem separador - improvável, mas trata
    if (Number.isInteger(n) && n >= 100 && n <= 2359) {
      const hours = Math.floor(n / 100);
      const minutes = n % 100;
      if (minutes < 60 && hours <= 24) return hours + minutes / 60;
    }
  }
  return n;
}

function toInt(value: unknown): number | null {
  const n = toNumber(value);
  if (n === null) return null;
  return Math.trunc(n);
}

function toText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const t = value.trim();
    return t === '' ? null : t;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    // Evita notação científica para códigos inteiros (ex.: 21114)
    return Number.isInteger(value) ? String(value) : String(value);
  }
  return String(value);
}

/**
 * Normaliza o campo "mes" para o formato YYYY-MM.
 * Aceita:
 * - string "YYYY-MM" ou "YYYY/MM" ou "MM/YYYY"
 * - número serial do Excel (ex.: 46388 -> 2027-01)
 * - Date
 */
function toMes(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === 'number' && Number.isFinite(value)) {
    // Seriais Excel > 20000 são quase certamente datas (anos ~1954+)
    if (value > 20000) {
      const d = xlsx.SSF.parse_date_code(value);
      if (d && d.y && d.m) {
        const mm = String(d.m).padStart(2, '0');
        return `${d.y}-${mm}`;
      }
    }
    return null;
  }

  if (typeof value === 'string') {
    const raw = value.trim();
    if (raw === '') return null;
    // YYYY-MM ou YYYY/MM
    const ym = raw.match(/^(\d{4})[-/](\d{1,2})$/);
    if (ym) return `${ym[1]}-${ym[2].padStart(2, '0')}`;
    // MM/YYYY
    const my = raw.match(/^(\d{1,2})[-/](\d{4})$/);
    if (my) return `${my[2]}-${my[1].padStart(2, '0')}`;
    return raw;
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  return null;
}

function isRowEmpty(row: Record<string, unknown>): boolean {
  return Object.values(row).every((v) => {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string' && v.trim() === '') return true;
    return false;
  });
}

function readSheet<T extends Record<string, unknown>>(
  workbook: xlsx.WorkBook,
  sheetName: string,
): T[] {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(
      `Aba "${sheetName}" não encontrada em ${XLSX_PATH}. Abas disponíveis: ${workbook.SheetNames.join(', ')}`,
    );
  }
  const rows = xlsx.utils.sheet_to_json<T>(sheet, {
    defval: null,
    raw: true,
  });
  return rows.filter((r) => !isRowEmpty(r as Record<string, unknown>));
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL não está definida. Preencha o campo DATABASE_URL no arquivo .env e rode novamente: npm run db:seed',
    );
  }

  console.log(`Lendo planilha: ${XLSX_PATH}`);
  const workbook = xlsx.readFile(XLSX_PATH);

  const fichaRows = readSheet<Record<string, unknown>>(workbook, 'ficha_tecnica');
  const planRows = readSheet<Record<string, unknown>>(workbook, 'planejamento_mensal');

  console.log(`ficha_tecnica: ${fichaRows.length} linhas lidas`);
  console.log(`planejamento_mensal: ${planRows.length} linhas lidas`);

  const fichaValues = fichaRows
    .map((r) => {
      const codigoArtigo = toText(r['codigo_artigo']);
      if (!codigoArtigo) return null;
      return {
        codigoArtigo,
        nomeArtigo: toText(r['nome_artigo']),
        rpmPadrao: toInt(r['rpm_padrão'] ?? r['rpm_padrao']),
        batidasPorMetro: toNumber(r['batidas_por_metro']),
        fioUrdumeTipo: toText(r['fio_urdume_tipo']),
        consumoUrdumeKgM: toNumber(r['consumo_urdume_kg_m']),
        fioTramaTipo: toText(r['fio_trama_tipo']),
        consumoTramaKgM: toNumber(r['consumo_trama_kg_m']),
        gramatura: toNumber(r['gramatura'] ?? r['Gramatura'] ?? r['GRAMATURA']),
        perdaPrevistaPct: toNumber(r['perda_prevista_pct']),
      };
    })
    .filter((v): v is NonNullable<typeof v> => v !== null);

  const planValues = planRows
    .map((r) => {
      const mes = toMes(r['mes']);
      const codigoArtigo = toText(r['codigo_artigo']);
      if (!mes || !codigoArtigo) {
        console.warn('Linha de planejamento ignorada (mes/codigo_artigo ausente):', r);
        return null;
      }
      return {
        mes,
        codigoArtigo,
        qtdTeares: toInt(r['qtd_teares']),
        diasOperacao: toInt(r['dias_operação'] ?? r['dias_operacao']),
        horasNominaisTear: toHoras(r['horas_nominais_tear']),
        horasSetupTotal: toNumber(r['horas_setup_total']),
        eficienciaPrevistaPct: toNumber(r['eficiencia_prevista_pct']),
      };
    })
    .filter((v): v is NonNullable<typeof v> => v !== null);

  const mesesPlanilha = Array.from(new Set(planValues.map((item) => item.mes)));
  const planAtivos = planValues.filter((item) => (item.qtdTeares ?? 0) > 0);

  console.log(`ficha_tecnica: ${fichaValues.length} registros válidos para upsert`);
  console.log(`planejamento_mensal: ${planAtivos.length} registros ativos para upsert`);

  const client = postgres(connectionString, { prepare: false, max: 1 });
  const db = drizzle(client);

  try {
    if (fichaValues.length > 0) {
      await db
        .insert(fichaTecnica)
        .values(fichaValues)
        .onConflictDoUpdate({
          target: fichaTecnica.codigoArtigo,
          set: {
            // `excluded.*` são os valores normalizados desta execução.
            // Referenciar a coluna da tabela faria o upsert gravar o valor antigo.
            nomeArtigo: sql`excluded.nome_artigo`,
            rpmPadrao: sql`excluded.rpm_padrao`,
            batidasPorMetro: sql`excluded.batidas_por_metro`,
            fioUrdumeTipo: sql`excluded.fio_urdume_tipo`,
            consumoUrdumeKgM: sql`excluded.consumo_urdume_kg_m`,
            fioTramaTipo: sql`excluded.fio_trama_tipo`,
            consumoTramaKgM: sql`excluded.consumo_trama_kg_m`,
            gramatura: sql`excluded.gramatura`,
            perdaPrevistaPct: sql`excluded.perda_prevista_pct`,
          },
        });
      console.log(`OK ficha_tecnica upsert concluído (${fichaValues.length} registros)`);
    }

    await db.transaction(async (tx) => {
      // A aba é a fonte de verdade somente para os meses que ela contém.
      // Remove artigos que saíram da planilha ou ficaram sem teares ativos,
      // sem tocar no planejamento de outros meses.
      for (const mes of mesesPlanilha) {
        const codigosAtivos = planAtivos
          .filter((item) => item.mes === mes)
          .map((item) => item.codigoArtigo);
        const ausenteDaPlanilha =
          codigosAtivos.length > 0
            ? notInArray(planejamentoMensal.codigoArtigo, codigosAtivos)
            : sql`true`;

        const removidos = await tx
          .delete(planejamentoMensal)
          .where(
            and(
              eq(planejamentoMensal.mes, mes),
              or(
                isNull(planejamentoMensal.qtdTeares),
                lte(planejamentoMensal.qtdTeares, 0),
                ausenteDaPlanilha,
              ),
            ),
          )
          .returning({ codigoArtigo: planejamentoMensal.codigoArtigo });

        console.log(
          `planejamento_mensal ${mes}: ${removidos.length} registro(s) removido(s)`,
        );
      }

      if (planAtivos.length > 0) {
        await tx
          .insert(planejamentoMensal)
          .values(planAtivos)
          .onConflictDoUpdate({
            target: [planejamentoMensal.mes, planejamentoMensal.codigoArtigo],
            set: {
              qtdTeares: sql`excluded.qtd_teares`,
              diasOperacao: sql`excluded.dias_operacao`,
              horasNominaisTear: sql`excluded.horas_nominais_tear`,
              horasSetupTotal: sql`excluded.horas_setup_total`,
              eficienciaPrevistaPct: sql`excluded.eficiencia_prevista_pct`,
            },
          });
      }
    });
    console.log(`OK planejamento_mensal sincronizado (${planAtivos.length} registros ativos)`);

    // Confirmação: lê do banco o que foi realmente gravado (fonte da Vercel).
    for (const mes of mesesPlanilha) {
      const gravados = await db
        .select({
          mes: planejamentoMensal.mes,
          codigoArtigo: planejamentoMensal.codigoArtigo,
          qtdTeares: planejamentoMensal.qtdTeares,
        })
        .from(planejamentoMensal)
        .where(eq(planejamentoMensal.mes, mes))
        .orderBy(asc(planejamentoMensal.codigoArtigo));

      console.log(`\n[CONFIRMAÇÃO DB] ${mes} - ${gravados.length} registro(s) no Neon:`);
      for (const row of gravados) {
        console.log(`  - ${row.codigoArtigo}: ${row.qtdTeares} teares`);
      }
    }
  } finally {
    await client.end({ timeout: 5 });
  }

  console.log('Seed finalizado com sucesso.');
}

main().catch((err) => {
  console.error('Erro no seed:', err);
  process.exit(1);
});
