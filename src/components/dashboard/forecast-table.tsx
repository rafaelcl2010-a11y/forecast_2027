import { AlertTriangle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type {
  ForecastItemResult,
  ForecastSummary,
} from '@/lib/forecast-calculator';
import { fmtDec, fmtInt, fmtPct } from '@/lib/format';

type ForecastTableProps = {
  itens: ForecastItemResult[];
  resumo: ForecastSummary;
};

export function ForecastTable({ itens, resumo }: ForecastTableProps) {
  const itensAtivos = itens.filter((item) => item.qtdTeares > 0);

  return (
    <Card className="border-border/70 shadow-none">
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold leading-snug">
            Analítica por artigo
          </h2>
          <p className="text-xs text-muted-foreground">
            Valores do mês selecionado, já recalculados conforme a simulação
            ativa.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <Table className="min-w-[1180px]">
            <TableCaption className="sr-only">
              Indicadores de produção e consumo de fios por artigo.
            </TableCaption>
            <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur">
              <TableRow>
                <TableHead scope="col" className="min-w-56">
                  Artigo
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Teares
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Dias
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Horas nominais
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Setup (h)
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Horas trabalhadas
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Eficiência
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Pontos previstos
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Metros previstos
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Urdume (kg)
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Trama (kg)
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Total fios (kg)
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itensAtivos.map((item) => (
                <TableRow key={item.codigoArtigo} className="hover:bg-muted/30">
                  <TableCell>
                    <span className="block text-sm font-medium">
                      {item.codigoArtigo}
                    </span>
                    <span className="block max-w-64 truncate text-xs text-muted-foreground">
                      {item.nomeArtigo || 'Sem descrição'}
                    </span>
                    {item.avisos.length > 0 ? (
                      <span className="mt-1 inline-flex items-center gap-1">
                        <Badge variant="destructive" title={item.avisos.join(' ')}>
                          <AlertTriangle aria-hidden="true" />
                          {item.avisos.length} aviso
                          {item.avisos.length > 1 ? 's' : ''}
                        </Badge>
                        <span className="sr-only">
                          {item.avisos.join(' ')}
                        </span>
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtInt(item.qtdTeares)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.diasOperacao === null || item.diasOperacao === undefined
                      ? '—'
                      : fmtInt(item.diasOperacao)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDec(item.horasNominaisTotal, 1)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDec(item.horasSetupTotal, 1)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDec(item.horasTrabalhadas, 1)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtPct(item.eficienciaPrevistaPct, 1)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtInt(item.pontosPrevistos)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtInt(item.metrosPrevistos)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDec(item.consumoUrdumeKg, 1)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtDec(item.consumoTramaKg, 1)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {fmtDec(item.consumoTotalFioKg, 1)}
                  </TableCell>
                </TableRow>
              ))}
              {itensAtivos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-24 text-center text-muted-foreground">
                    Nenhum artigo cadastrado para este mês.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableHead scope="row">Total</TableHead>
                <TableCell className="text-right tabular-nums">
                  {fmtInt(resumo.tearesAlocados)}
                </TableCell>
                <TableCell className="text-right tabular-nums">—</TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtDec(resumo.totalHorasNominais, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtDec(resumo.totalHorasSetup, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtDec(resumo.totalHorasTrabalhadas, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtPct(resumo.eficienciaMediaPonderadaPorPontosPct, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtInt(resumo.totalPontosPrevistos)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtInt(resumo.totalMetrosPrevistos)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtDec(resumo.totalConsumoUrdumeKg, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fmtDec(resumo.totalConsumoTramaKg, 1)}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {fmtDec(resumo.totalConsumoFioKg, 1)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
