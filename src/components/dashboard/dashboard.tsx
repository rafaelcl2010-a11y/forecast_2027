'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CalendarDays,
  Download,
  Gauge,
  Package,
  Printer,
  SlidersHorizontal,
  Weight,
} from 'lucide-react';

import { BarList, type BarDatum } from '@/components/dashboard/bar-list';
import { ForecastTable } from '@/components/dashboard/forecast-table';
import { KpiCard } from '@/components/dashboard/kpi-card';
import {
  SimulationDialog,
  type AjustesSimulacao,
} from '@/components/dashboard/simulation-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ForecastData } from '@/lib/forecast-data';
import {
  consolidarForecast,
  type ForecastItemInput,
} from '@/lib/forecast-calculator';
import {
  csvNumero,
  csvTexto,
  fmtDec,
  fmtInt,
  fmtMes,
  fmtPct,
} from '@/lib/format';

type DashboardProps = {
  meses: string[];
  data: ForecastData;
};

const origemFio: Record<'urdume' | 'trama', string> = {
  urdume: 'Urdume',
  trama: 'Trama',
};

const origemFioClasse: Record<'urdume' | 'trama', string> = {
  urdume: 'bg-sky-50 text-sky-700 border-sky-200',
  trama: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function Dashboard({ meses, data }: DashboardProps) {
  const router = useRouter();
  const [ajustes, setAjustes] = useState<AjustesSimulacao>({});
  const [simulacaoAberta, setSimulacaoAberta] = useState(false);
  const [mensagem, setMensagem] = useState('');

  // Itens base para simulação: catálogo completo da ficha técnica (inclui zerados no mês).
  const itensBase = data.itens;

  const itensAjustados: ForecastItemInput[] = useMemo(
    () =>
      itensBase.map((item) => ({
        ...item,
        ...(ajustes[item.codigoArtigo] ?? {}),
      })),
    [itensBase, ajustes],
  );

  const resumo = useMemo(
    () => consolidarForecast(itensAjustados),
    [itensAjustados],
  );

  // Itens ativos originais (para rótulos como turno do mês).
  const itensAtivosOriginais = useMemo(
    () => data.itens.filter((item) => Number(item.qtdTeares) > 0),
    [data.itens],
  );

  const temSimulacao = Object.keys(ajustes).length > 0;
  const totalAvisos = resumo.itens.reduce(
    (total, item) => total + item.avisos.length,
    0,
  );

  const dadosTeares: BarDatum[] = useMemo(
    () =>
      resumo.itens.map((item) => ({
        id: item.codigoArtigo,
        label:
          item.codigoArtigo + (item.nomeArtigo ? ` · ${item.nomeArtigo}` : ''),
        value: item.qtdTeares,
        display: `${fmtInt(item.qtdTeares)} teares`,
        meta: `${fmtInt(item.metrosPrevistos)} m previstos`,
      })),
    [resumo.itens],
  );

  const dadosMetros: BarDatum[] = useMemo(
    () =>
      resumo.itens.map((item) => ({
        id: item.codigoArtigo,
        label:
          item.codigoArtigo + (item.nomeArtigo ? ` · ${item.nomeArtigo}` : ''),
        value: item.metrosPrevistos,
        display: `${fmtInt(item.metrosPrevistos)} m`,
        meta: `${fmtInt(item.pontosPrevistos)} pontos previstos`,
      })),
    [resumo.itens],
  );

  const maiorConsumoFio = useMemo(
    () =>
      resumo.consumoPorTipoFio.reduce(
        (maximo, item) => Math.max(maximo, item.consumoKg),
        0,
      ),
    [resumo.consumoPorTipoFio],
  );

  const turnoMes = useMemo(() => {
    const turnos = new Map<
      string,
      { horasDiarias: number; diasOperacao: number; teares: number }
    >();

    for (const item of itensAtivosOriginais) {
      const horasDiarias = Number(item.horasNominaisTear);
      const diasOperacao = Number(item.diasOperacao);
      const teares = Number(item.qtdTeares);

      if (
        !Number.isFinite(horasDiarias) ||
        horasDiarias <= 0 ||
        !Number.isFinite(diasOperacao) ||
        diasOperacao <= 0
      ) {
        continue;
      }

      const chave = `${horasDiarias}|${diasOperacao}`;
      const turno = turnos.get(chave) ?? {
        horasDiarias,
        diasOperacao,
        teares: 0,
      };
      turno.teares += Number.isFinite(teares) ? Math.max(0, teares) : 0;
      turnos.set(chave, turno);
    }

    return (
      Array.from(turnos.values()).sort(
        (a, b) =>
          b.teares - a.teares ||
          b.horasDiarias * b.diasOperacao -
            a.horasDiarias * a.diasOperacao,
      )[0] ?? null
    );
  }, [itensAtivosOriginais]);

  const exportarCsv = useCallback(() => {
    const cabecalho = [
      'Mês',
      'Código do artigo',
      'Artigo',
      'Teares',
      'Dias de operação',
      'Horas nominais/dia (tear)',
      'Horas nominais totais',
      'Setup (h)',
      'Horas trabalhadas',
      'Eficiência (%)',
      'Pontos previstos',
      'Metros previstos',
      'Urdume (kg)',
      'Trama (kg)',
      'Total de fios (kg)',
    ].map(csvTexto);

    const linhas = resumo.itens.map((item) =>
      [
        csvTexto(data.mes),
        csvTexto(item.codigoArtigo),
        csvTexto(item.nomeArtigo ?? ''),
        csvNumero(item.qtdTeares, 0),
        item.diasOperacao === null || item.diasOperacao === undefined
          ? csvTexto('')
          : csvNumero(item.diasOperacao, 0),
        csvNumero(item.horasNominaisTear, 6),
        csvNumero(item.horasNominaisTotal, 6),
        csvNumero(item.horasSetupTotal, 6),
        csvNumero(item.horasTrabalhadas, 6),
        csvNumero(item.eficienciaPrevistaPct, 2),
        csvNumero(item.pontosPrevistos, 6),
        csvNumero(item.metrosPrevistos, 6),
        csvNumero(item.consumoUrdumeKg, 6),
        csvNumero(item.consumoTramaKg, 6),
        csvNumero(item.consumoTotalFioKg, 6),
      ].join(';'),
    );

    const total = [
      csvTexto('TOTAL'),
      csvTexto(''),
      csvTexto(''),
      csvNumero(resumo.tearesAlocados, 0),
      csvTexto(''),
      csvTexto(''),
      csvNumero(resumo.totalHorasNominais, 6),
      csvNumero(resumo.totalHorasSetup, 6),
      csvNumero(resumo.totalHorasTrabalhadas, 6),
      csvNumero(resumo.eficienciaMediaPonderadaPorPontosPct ?? 0, 2),
      csvNumero(resumo.totalPontosPrevistos, 6),
      csvNumero(resumo.totalMetrosPrevistos, 6),
      csvNumero(resumo.totalConsumoUrdumeKg, 6),
      csvNumero(resumo.totalConsumoTramaKg, 6),
      csvNumero(resumo.totalConsumoFioKg, 6),
    ].join(';');

    const conteudo = `\uFEFF${[cabecalho.join(';'), ...linhas, total].join('\r\n')}`;
    const blob = new Blob([conteudo], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `forecast-${data.mes}${temSimulacao ? '-simulado' : ''}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setMensagem('CSV gerado com os dados exibidos na tela.');
  }, [resumo, data.mes, temSimulacao]);

  const exportarPdf = useCallback(() => {
    const esc = (valor: unknown) =>
      String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const linhas = resumo.itens
      .map(
        (item) => `
        <tr>
          <td>${esc(item.codigoArtigo)}</td>
          <td>${esc(item.nomeArtigo ?? '')}</td>
          <td class="num">${esc(fmtInt(item.qtdTeares))}</td>
          <td class="num">${esc(item.diasOperacao ?? '')}</td>
          <td class="num">${esc(fmtDec(item.horasNominaisTear, 3))}</td>
          <td class="num">${esc(fmtDec(item.horasNominaisTotal, 1))}</td>
          <td class="num">${esc(fmtDec(item.horasSetupTotal, 1))}</td>
          <td class="num">${esc(fmtDec(item.horasTrabalhadas, 1))}</td>
          <td class="num">${esc(fmtPct(item.eficienciaPrevistaPct, 1))}</td>
          <td class="num">${esc(fmtInt(item.pontosPrevistos))}</td>
          <td class="num">${esc(fmtInt(item.metrosPrevistos))}</td>
          <td class="num">${esc(fmtDec(item.consumoUrdumeKg, 1))}</td>
          <td class="num">${esc(fmtDec(item.consumoTramaKg, 1))}</td>
          <td class="num">${esc(fmtDec(item.consumoTotalFioKg, 1))}</td>
        </tr>`,
      )
      .join('');

    const consumoFios = resumo.consumoPorTipoFio
      .map(
        (item) => `
        <tr>
          <td>Fio ${esc(item.tipoFio)}</td>
          <td>${esc(item.origem === 'urdume' ? 'Urdume' : 'Trama')}</td>
          <td class="num">${esc(fmtDec(item.consumoKg, 1))} kg</td>
        </tr>`,
      )
      .join('');

    const titulo = `Forecast da Tecelagem - ${fmtMes(data.mes)}${temSimulacao ? ' (cenário simulado)' : ''}`;
    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${esc(titulo)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; margin: 24px; color: #111; font-size: 11px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    p.sub { margin: 0 0 16px; color: #555; }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 16px 0; }
    .kpi { border: 1px solid #d9d9d9; border-radius: 8px; padding: 10px; }
    .kpi .label { font-size: 10px; color: #666; text-transform: uppercase; letter-spacing: .04em; }
    .kpi .value { font-size: 18px; font-weight: 700; margin-top: 4px; }
    .kpi .detail { font-size: 10px; color: #555; margin-top: 4px; }
    h2 { font-size: 14px; margin: 18px 0 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #d9d9d9; padding: 5px 6px; vertical-align: top; }
    th { background: #f5f5f5; text-align: left; font-size: 10px; }
    td.num, th.num { text-align: right; white-space: nowrap; }
    tfoot td { font-weight: 700; background: #fafafa; }
    .foot { margin-top: 14px; color: #666; font-size: 10px; }
    @media print { body { margin: 10mm; } .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  </style>
</head>
<body>
  <h1>${esc(titulo)}</h1>
  <p class="sub">Escala seg–sex, 18h35/dia (18,583 h) · Capacidade ${esc(fmtInt(resumo.capacidadeTotalTeares))} teares · Gerado em ${esc(new Date().toLocaleString('pt-BR'))}</p>

  <div class="kpis">
    <div class="kpi"><div class="label">Produção prevista</div><div class="value">${esc(fmtInt(resumo.totalMetrosPrevistos))} m</div><div class="detail">${esc(fmtInt(resumo.totalPontosPrevistos))} pontos</div></div>
    <div class="kpi"><div class="label">Teares alocados</div><div class="value">${esc(fmtInt(resumo.tearesAlocados))} / ${esc(fmtInt(resumo.capacidadeTotalTeares))}</div><div class="detail">Ocupação ${esc(fmtPct(resumo.ocupacaoCapacidadePct, 1))}</div></div>
    <div class="kpi"><div class="label">Horas trabalhadas</div><div class="value">${esc(fmtDec(resumo.totalHorasTrabalhadas, 1))} h</div><div class="detail">Nominais ${esc(fmtDec(resumo.totalHorasNominais, 1))} h · Setup ${esc(fmtDec(resumo.totalHorasSetup, 1))} h</div></div>
    <div class="kpi"><div class="label">Consumo total de fios</div><div class="value">${esc(fmtDec(resumo.totalConsumoFioKg, 1))} kg</div><div class="detail">Urdume ${esc(fmtDec(resumo.totalConsumoUrdumeKg, 1))} kg · Trama ${esc(fmtDec(resumo.totalConsumoTramaKg, 1))} kg</div></div>
  </div>

  <h2>Detalhamento por artigo</h2>
  <table>
    <thead>
      <tr>
        <th>Código</th><th>Artigo</th><th class="num">Teares</th><th class="num">Dias</th><th class="num">h/dia</th><th class="num">h nominais</th><th class="num">Setup</th><th class="num">h trab.</th><th class="num">Efic.</th><th class="num">Pontos</th><th class="num">Metros</th><th class="num">Urdume kg</th><th class="num">Trama kg</th><th class="num">Total kg</th>
      </tr>
    </thead>
    <tbody>${linhas || '<tr><td colspan="14">Nenhum item.</td></tr>'}</tbody>
    <tfoot>
      <tr>
        <td colspan="2">TOTAL</td>
        <td class="num">${esc(fmtInt(resumo.tearesAlocados))}</td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num">${esc(fmtDec(resumo.totalHorasNominais, 1))}</td>
        <td class="num">${esc(fmtDec(resumo.totalHorasSetup, 1))}</td>
        <td class="num">${esc(fmtDec(resumo.totalHorasTrabalhadas, 1))}</td>
        <td class="num">${esc(fmtPct(resumo.eficienciaMediaPonderadaPorPontosPct, 1))}</td>
        <td class="num">${esc(fmtInt(resumo.totalPontosPrevistos))}</td>
        <td class="num">${esc(fmtInt(resumo.totalMetrosPrevistos))}</td>
        <td class="num">${esc(fmtDec(resumo.totalConsumoUrdumeKg, 1))}</td>
        <td class="num">${esc(fmtDec(resumo.totalConsumoTramaKg, 1))}</td>
        <td class="num">${esc(fmtDec(resumo.totalConsumoFioKg, 1))}</td>
      </tr>
    </tfoot>
  </table>

  <h2>Consumo por tipo de fio</h2>
  <table>
    <thead><tr><th>Tipo de fio</th><th>Origem</th><th class="num">Consumo total</th></tr></thead>
    <tbody>${consumoFios || '<tr><td colspan="3">Nenhum consumo.</td></tr>'}</tbody>
  </table>

  <p class="foot">Fonte: dados exibidos no dashboard (Neon/Postgres)${temSimulacao ? ' · Este PDF reflete um cenário simulado, não salvo no banco.' : ''}.</p>
</body>
</html>`;

    const janela = window.open('', '_blank');
    if (!janela) {
      setMensagem('Não foi possível abrir a janela de impressão. Permita pop-ups para exportar em PDF.');
      return;
    }
    janela.document.open();
    janela.document.write(html);
    janela.document.close();
    janela.focus();
    // Dá tempo do conteúdo renderizar antes de imprimir.
    setTimeout(() => {
      janela.print();
    }, 250);

    setMensagem('PDF preparado. Use "Salvar como PDF" na janela de impressão.');
  }, [resumo, data.mes, temSimulacao]);

  const saldo = resumo.saldoTeares;
  const situacaoTeares =
    saldo > 0
      ? `Acima da capacidade em ${fmtInt(saldo)} tear(es)`
      : saldo < 0
        ? `${fmtInt(Math.abs(saldo))} tear(es) ocioso(s)`
        : 'Capacidade totalmente utilizada';

  return (
    <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-6 bg-muted/20 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-5 rounded-2xl border border-border/70 bg-background px-5 py-5 shadow-none sm:px-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Planejamento industrial
            </p>
            {temSimulacao ? (
              <Badge variant="secondary" className="rounded-full px-2.5">
                Cenário simulado
              </Badge>
            ) : (
              <Badge variant="outline" className="rounded-full px-2.5">
                Dados do banco
              </Badge>
            )}
          </div>
          <div className="space-y-1.5">
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Forecast da Tecelagem
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {fmtMes(data.mes)} <span className="mx-1.5 text-border">·</span> Escala seg–sex, 18h35min/dia
              (18,583333 h) <span className="mx-1.5 text-border">·</span> Capacidade de{' '}
              {fmtInt(resumo.capacidadeTotalTeares)} teares
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <span
              id="rotulo-mes"
              className="text-xs font-medium text-muted-foreground"
            >
              Mês cadastrado
            </span>
            <Select
              value={data.mes}
              onValueChange={(valor) => {
                const proximoMes = valor ? String(valor) : '';
                if (proximoMes && proximoMes !== data.mes) {
                  router.push(`/?mes=${encodeURIComponent(proximoMes)}`);
                }
              }}
            >
              <SelectTrigger
                aria-labelledby="rotulo-mes"
                aria-label="Selecionar mês cadastrado"
                className="h-10 w-[220px] bg-background"
              >
                <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
                <SelectValue placeholder="Selecione o mês" />
              </SelectTrigger>
              <SelectContent>
                {meses.map((mes) => (
                  <SelectItem key={mes} value={mes}>
                    {fmtMes(mes)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            className="h-10"
            onClick={() => {
              setSimulacaoAberta(true);
            }}
          >
            <SlidersHorizontal aria-hidden="true" />
            Simular cenário
          </Button>
          <Button type="button" variant="outline" className="h-10" onClick={exportarCsv}>
            <Download aria-hidden="true" />
            Exportar CSV
          </Button>
          <Button type="button" variant="outline" className="h-10" onClick={exportarPdf}>
            <Printer aria-hidden="true" />
            Exportar PDF
          </Button>
        </div>
      </header>

      {mensagem ? (
        <p
          role="status"
          className="rounded-xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground shadow-none"
        >
          {mensagem}
        </p>
      ) : null}

      {totalAvisos > 0 ? (
        <p
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {totalAvisos} aviso(s) de cálculo neste cenário. Consulte os detalhes na tabela analítica.
          </span>
        </p>
      ) : null}

      <section
        aria-label="Indicadores do mês"
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-12"
      >
        <KpiCard
          titulo="Produção prevista"
          valor={`${fmtInt(resumo.totalMetrosPrevistos)} m`}
          destaque
          className="md:col-span-2 xl:col-span-4"
          detalhe={
            <div className="space-y-3">
              <p className="text-sm font-medium text-primary-foreground/90">
                Metros previstos no mês
              </p>
              <div className="rounded-xl border border-primary-foreground/15 bg-primary-foreground/10 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-foreground/70">
                  Total de pontos do mês
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-primary-foreground sm:text-3xl">
                  {fmtInt(resumo.totalPontosPrevistos)}
                </p>
                <p className="mt-1 text-xs text-primary-foreground/75">
                  pontos/batidas previstos
                </p>
              </div>
            </div>
          }
          rodape={
            <div className="flex items-center gap-2 text-xs text-primary-foreground/75">
              <Gauge aria-hidden="true" className="size-3.5" />
              <span>Base de cálculo: horas trabalhadas × RPM × eficiência</span>
            </div>
          }
        />

        <KpiCard
          titulo="Teares alocados"
          valor={`${fmtInt(resumo.tearesAlocados)} / ${fmtInt(resumo.capacidadeTotalTeares)}`}
          detalhe={situacaoTeares}
          className="xl:col-span-2"
          rodape={
            <p className="text-xs text-muted-foreground tabular-nums">
              Ocupação da capacidade: {fmtPct(resumo.ocupacaoCapacidadePct, 1)}
            </p>
          }
        />

        <KpiCard
          titulo="Horas do mês por tear"
          valor={
            turnoMes
              ? `${fmtDec(turnoMes.horasDiarias * turnoMes.diasOperacao, 1)} h`
              : '—'
          }
          detalhe={
            turnoMes
              ? `${fmtDec(turnoMes.horasDiarias, 3)} h × ${fmtInt(turnoMes.diasOperacao)} dias por tear`
              : 'Nenhum turno válido cadastrado neste mês'
          }
          className="xl:col-span-2"
          rodape={
            <div className="space-y-1 text-xs text-muted-foreground tabular-nums">
              <p>
                Parque: {fmtDec(resumo.totalHorasTrabalhadas, 1)} h trabalhadas
              </p>
              <p>
                Nominais {fmtDec(resumo.totalHorasNominais, 1)} h · Setup
                descontado {fmtDec(resumo.totalHorasSetup, 1)} h
              </p>
            </div>
          }
        />

        <KpiCard
          titulo="Eficiência média"
          valor={fmtPct(resumo.eficienciaMediaPonderadaPorPontosPct, 1)}
          detalhe="Ponderada por pontos previstos"
          className="xl:col-span-2"
          rodape={
            <p className="text-xs text-muted-foreground tabular-nums">
              Por horas trabalhadas: {fmtPct(resumo.eficienciaMediaPonderadaPorHorasPct, 1)}
            </p>
          }
        />

        <KpiCard
          titulo="Consumo total de fios"
          valor={`${fmtDec(resumo.totalConsumoFioKg, 1)} kg`}
          detalhe={`Urdume ${fmtDec(resumo.totalConsumoUrdumeKg, 1)} kg · Trama ${fmtDec(resumo.totalConsumoTramaKg, 1)} kg`}
          className="xl:col-span-2"
          rodape={
            <p className="text-xs text-muted-foreground">
              Inclui perda prevista aplicada no cálculo
            </p>
          }
        />
      </section>

      <section aria-label="Consumo por tipo de fio" className="grid gap-4 xl:grid-cols-12">
        <Card className="border-border/70 shadow-none xl:col-span-7">
          <CardContent className="space-y-5 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Weight aria-hidden="true" className="size-4" />
                  </div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Consumo por tipo de fio
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Totais consolidados do mês por tipo de fio e posição. Urdume e trama permanecem em linhas separadas, mesmo quando utilizam o mesmo fio.
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3 sm:min-w-[220px]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Total consolidado
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                  {fmtDec(resumo.totalConsumoFioKg, 1)} kg
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {resumo.consumoPorTipoFio.length} entrada(s) por posição
                </p>
              </div>
            </div>

            {resumo.consumoPorTipoFio.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhum consumo de fio registrado neste mês.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table className="min-w-[560px]">
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead scope="col">Tipo de fio</TableHead>
                      <TableHead scope="col">Origem</TableHead>
                      <TableHead scope="col" className="text-right">Consumo total</TableHead>
                      <TableHead scope="col" className="text-right">Participação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resumo.consumoPorTipoFio.map((item) => {
                      const participacao =
                        resumo.totalConsumoFioKg > 0
                          ? (item.consumoKg / resumo.totalConsumoFioKg) * 100
                          : 0;
                      const largura =
                        maiorConsumoFio > 0
                          ? Math.max(2, (item.consumoKg / maiorConsumoFio) * 100)
                          : 0;

                      return (
                        <TableRow key={`${item.tipoFio}-${item.origem}`}>
                          <TableCell>
                            <div className="space-y-2">
                              <span className="font-medium">Fio {item.tipoFio}</span>
                              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full rounded-full bg-chart-1"
                                  style={{ width: `${largura}%` }}
                                />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${origemFioClasse[item.origem]}`}
                            >
                              {origemFio[item.origem]}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {fmtDec(item.consumoKg, 1)} kg
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {fmtPct(participacao, 1)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="xl:col-span-5">
          <Card className="h-full border-border/70 shadow-none">
            <CardContent className="flex h-full flex-col gap-5 p-5">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Package aria-hidden="true" className="size-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-tight">Resumo de consumo</h2>
                  <p className="text-sm text-muted-foreground">Visão executiva do mês</p>
                </div>
              </div>

              <div className="grid flex-1 gap-3 sm:grid-cols-3 xl:grid-cols-1">
                <div className="flex flex-col justify-center rounded-xl border border-border/70 bg-muted/20 px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Urdume</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{fmtDec(resumo.totalConsumoUrdumeKg, 1)} kg</p>
                </div>
                <div className="flex flex-col justify-center rounded-xl border border-border/70 bg-muted/20 px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Trama</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{fmtDec(resumo.totalConsumoTramaKg, 1)} kg</p>
                </div>
                <div className="flex flex-col justify-center rounded-xl border border-primary/15 bg-primary/5 px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Total de fios</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{fmtDec(resumo.totalConsumoFioKg, 1)} kg</p>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </section>

      <section aria-label="Distribuição de produção" className="grid gap-4 lg:grid-cols-2">
        <BarList
          titulo="Teares por artigo"
          descricao="Alocação de teares no mês selecionado."
          dados={dadosTeares}
          corDaBarra="bg-chart-2"
          mensagemVazia="Nenhum artigo alocado neste mês."
        />
        <BarList
          titulo="Metros previstos por artigo"
          descricao="Volume de produção após setup e eficiência."
          dados={dadosMetros}
          corDaBarra="bg-chart-3"
          mensagemVazia="Nenhuma produção prevista neste mês."
        />
      </section>

      <ForecastTable itens={resumo.itens} resumo={resumo} />

      <SimulationDialog
        itens={itensBase}
        ajustes={ajustes}
        open={simulacaoAberta}
        onOpenChange={setSimulacaoAberta}
        onAplicar={(proximos) => {
          setAjustes(proximos);
          setMensagem(
            Object.keys(proximos).length > 0
              ? 'Simulação aplicada à tela. O banco não foi alterado.'
              : 'Cenário original restaurado.',
          );
        }}
        onRestaurar={() => {
          setAjustes({});
          setMensagem('Cenário original restaurado.');
        }}
      />
    </main>
  );
}
