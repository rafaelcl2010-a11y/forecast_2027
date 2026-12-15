'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ForecastItemInput } from '@/lib/forecast-calculator';
import { fmtDec, fmtInt, fmtPct } from '@/lib/format';

export type AjusteSimulacao = Pick<
  ForecastItemInput,
  'qtdTeares' | 'eficienciaPrevistaPct' | 'perdaPrevistaPct' | 'horasNominaisTear'
>;

export type AjustesSimulacao = Record<string, AjusteSimulacao>;

type CampoSimulado = keyof AjusteSimulacao;

type SimulationDialogProps = {
  itens: ForecastItemInput[];
  ajustes: AjustesSimulacao;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAplicar: (ajustes: AjustesSimulacao) => void;
  onRestaurar: () => void;
};

const TURNOS = [
  { label: '2 turnos (18,583 h/dia)', horas: 18.583333 },
  { label: '3 turnos (22,5 h/dia)', horas: 22.5 },
  { label: '3 turnos (24 h/dia)', horas: 24 },
] as const;

function numeroOuZero(valor: string): number {
  const numero = Number(valor.replace(',', '.'));
  return Number.isFinite(numero) ? numero : 0;
}

export function SimulationDialog({
  itens,
  ajustes,
  open,
  onOpenChange,
  onAplicar,
  onRestaurar,
}: SimulationDialogProps) {
  const [rascunho, setRascunho] = useState<AjustesSimulacao>(ajustes);
  const [horasEmMassa, setHorasEmMassa] = useState('18,583');

  // Exibe TODOS os artigos da ficha técnica (inclusive os zerados no mês).
  const itensVisiveis = itens;

  function abrirOuFechar(proximoEstado: boolean) {
    if (proximoEstado) setRascunho(ajustes);
    onOpenChange(proximoEstado);
  }

  function valorAtual(item: ForecastItemInput, campo: CampoSimulado): number {
    return rascunho[item.codigoArtigo]?.[campo] ?? item[campo];
  }

  function alterar(
    codigoArtigo: string,
    campo: CampoSimulado,
    valor: string,
  ) {
    setRascunho((anterior) => {
      const base = itens.find((i) => i.codigoArtigo === codigoArtigo);
      const atual = anterior[codigoArtigo] ?? {
        qtdTeares: base?.qtdTeares ?? 0,
        eficienciaPrevistaPct: base?.eficienciaPrevistaPct ?? 0,
        perdaPrevistaPct: base?.perdaPrevistaPct ?? 0,
        horasNominaisTear: base?.horasNominaisTear ?? 0,
      };
      return {
        ...anterior,
        [codigoArtigo]: {
          ...atual,
          [campo]: numeroOuZero(valor),
        },
      };
    });
  }

  function aplicarHorasEmMassa(horas: number) {
    setHorasEmMassa(String(horas).replace('.', ','));
    setRascunho((anterior) => {
      const proximo = { ...anterior };
      for (const item of itensVisiveis) {
        const atual = proximo[item.codigoArtigo] ?? {
          qtdTeares: item.qtdTeares,
          eficienciaPrevistaPct: item.eficienciaPrevistaPct,
          perdaPrevistaPct: item.perdaPrevistaPct,
          horasNominaisTear: item.horasNominaisTear,
        };
        proximo[item.codigoArtigo] = { ...atual, horasNominaisTear: horas };
      }
      return proximo;
    });
  }

  function aplicar() {
    const proximos: AjustesSimulacao = {};

    for (const item of itensVisiveis) {
      const candidato: AjusteSimulacao = {
        qtdTeares: valorAtual(item, 'qtdTeares'),
        eficienciaPrevistaPct: valorAtual(item, 'eficienciaPrevistaPct'),
        perdaPrevistaPct: valorAtual(item, 'perdaPrevistaPct'),
        horasNominaisTear: valorAtual(item, 'horasNominaisTear'),
      };

      const mudou =
        candidato.qtdTeares !== item.qtdTeares ||
        candidato.eficienciaPrevistaPct !== item.eficienciaPrevistaPct ||
        candidato.perdaPrevistaPct !== item.perdaPrevistaPct ||
        candidato.horasNominaisTear !== item.horasNominaisTear;

      if (mudou) proximos[item.codigoArtigo] = candidato;
    }

    onAplicar(proximos);
    abrirOuFechar(false);
  }

  function restaurar() {
    onRestaurar();
    setRascunho({});
  }

  return (
    <Dialog open={open} onOpenChange={abrirOuFechar}>
      <DialogContent className="max-h-[85vh] w-full overflow-y-auto sm:max-w-5xl">
        <DialogHeader className="space-y-2">
          <DialogTitle>Simular cenário</DialogTitle>
          <DialogDescription>
            Ajuste teares, horas nominais, eficiência e perda por artigo. Artigos
            zerados no mês podem receber teares para simular sua entrada. Os
            cálculos são refeitos apenas na tela — o banco não é alterado.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <Label htmlFor="sim-horas-massa" className="text-xs font-medium">
              Aplicar horas nominais/dia a todos
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="sim-horas-massa"
                type="number"
                min={0}
                step={0.001}
                inputMode="decimal"
                className="h-8 w-28 tabular-nums"
                value={horasEmMassa}
                onChange={(e) => setHorasEmMassa(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => aplicarHorasEmMassa(numeroOuZero(horasEmMassa))}
              >
                Aplicar a todos
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {TURNOS.map((turno) => (
              <Button
                key={turno.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => aplicarHorasEmMassa(turno.horas)}
              >
                {turno.label}
              </Button>
            ))}
          </div>
        </div>

        {itensVisiveis.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            Não há artigos cadastrados na ficha técnica.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="min-w-[860px]">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead scope="col" className="min-w-56">
                    Artigo
                  </TableHead>
                  <TableHead scope="col" className="w-24 text-right">
                    Teares
                  </TableHead>
                  <TableHead scope="col" className="w-36 text-right">
                    Horas nominais/dia
                  </TableHead>
                  <TableHead scope="col" className="w-36 text-right">
                    Eficiência (%)
                  </TableHead>
                  <TableHead scope="col" className="w-32 text-right">
                    Perda (%)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itensVisiveis.map((item, indice) => {
                  const zerado = Number(item.qtdTeares) === 0 && !(rascunho[item.codigoArtigo]?.qtdTeares > 0);
                  return (
                    <TableRow key={item.codigoArtigo} className={zerado ? 'opacity-70' : undefined}>
                      <TableCell>
                        <span className="block text-sm font-medium">
                          {item.codigoArtigo}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.nomeArtigo || 'Sem descrição'}
                          {' · original: '}
                          {fmtInt(item.qtdTeares)} teares, {fmtDec(item.horasNominaisTear, 3)} h/dia,{' '}
                          {fmtPct(item.eficienciaPrevistaPct, 1)}, perda {fmtPct(item.perdaPrevistaPct, 1)}
                          {Number(item.qtdTeares) === 0 ? ' (fora do mês)' : ''}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Label htmlFor={`sim-teares-${indice}`} className="sr-only">
                          Teares de {item.codigoArtigo}
                        </Label>
                        <Input
                          id={`sim-teares-${indice}`}
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          className="h-8 w-20 text-right tabular-nums"
                          value={valorAtual(item, 'qtdTeares')}
                          onChange={(evento) =>
                            alterar(item.codigoArtigo, 'qtdTeares', evento.target.value)
                          }
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Label htmlFor={`sim-horas-${indice}`} className="sr-only">
                          Horas nominais por dia de {item.codigoArtigo}
                        </Label>
                        <Input
                          id={`sim-horas-${indice}`}
                          type="number"
                          min={0}
                          step={0.001}
                          inputMode="decimal"
                          className="h-8 w-28 text-right tabular-nums"
                          value={valorAtual(item, 'horasNominaisTear')}
                          onChange={(evento) =>
                            alterar(item.codigoArtigo, 'horasNominaisTear', evento.target.value)
                          }
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Label htmlFor={`sim-eficiencia-${indice}`} className="sr-only">
                          Eficiência de {item.codigoArtigo}
                        </Label>
                        <Input
                          id={`sim-eficiencia-${indice}`}
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          inputMode="decimal"
                          className="h-8 w-24 text-right tabular-nums"
                          value={valorAtual(item, 'eficienciaPrevistaPct')}
                          onChange={(evento) =>
                            alterar(item.codigoArtigo, 'eficienciaPrevistaPct', evento.target.value)
                          }
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Label htmlFor={`sim-perda-${indice}`} className="sr-only">
                          Perda de {item.codigoArtigo}
                        </Label>
                        <Input
                          id={`sim-perda-${indice}`}
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          inputMode="decimal"
                          className="h-8 w-24 text-right tabular-nums"
                          value={valorAtual(item, 'perdaPrevistaPct')}
                          onChange={(evento) =>
                            alterar(item.codigoArtigo, 'perdaPrevistaPct', evento.target.value)
                          }
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={restaurar}
            disabled={itensVisiveis.length === 0}
          >
            <RotateCcw aria-hidden="true" />
            Restaurar original
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => abrirOuFechar(false)}>
              Cancelar
            </Button>
            <Button type="button" size="sm" onClick={aplicar} disabled={itensVisiveis.length === 0}>
              Aplicar simulação
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
