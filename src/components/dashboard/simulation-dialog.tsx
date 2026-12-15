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
import { fmtInt, fmtPct } from '@/lib/format';

export type AjusteSimulacao = Pick<
  ForecastItemInput,
  'qtdTeares' | 'eficienciaPrevistaPct' | 'perdaPrevistaPct'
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
  const itensAtivos = itens.filter((item) => Number(item.qtdTeares) > 0);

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
    setRascunho((anterior) => ({
      ...anterior,
      [codigoArtigo]: {
        ...(anterior[codigoArtigo] ?? {}),
        [campo]: numeroOuZero(valor),
      },
    }));
  }

  function aplicar() {
    const proximos: AjustesSimulacao = {};

    for (const item of itensAtivos) {
      const candidato: AjusteSimulacao = {
        qtdTeares: valorAtual(item, 'qtdTeares'),
        eficienciaPrevistaPct: valorAtual(item, 'eficienciaPrevistaPct'),
        perdaPrevistaPct: valorAtual(item, 'perdaPrevistaPct'),
      };

      const mudou =
        candidato.qtdTeares !== item.qtdTeares ||
        candidato.eficienciaPrevistaPct !== item.eficienciaPrevistaPct ||
        candidato.perdaPrevistaPct !== item.perdaPrevistaPct;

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
      <DialogContent className="max-h-[85vh] w-full overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="space-y-2">
          <DialogTitle>Simular cenário</DialogTitle>
          <DialogDescription>
            Ajuste teares, eficiência e perda por artigo. Os cálculos são
            refeitos apenas na tela — o banco não é alterado.
          </DialogDescription>
        </DialogHeader>

        {itensAtivos.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            Não há artigos para simular neste mês.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table className="min-w-[640px]">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead scope="col" className="min-w-56">
                    Artigo
                  </TableHead>
                  <TableHead scope="col" className="w-28 text-right">
                    Teares
                  </TableHead>
                  <TableHead scope="col" className="w-40 text-right">
                    Eficiência (%)
                  </TableHead>
                  <TableHead scope="col" className="w-36 text-right">
                    Perda (%)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itensAtivos.map((item, indice) => (
                  <TableRow key={item.codigoArtigo}>
                    <TableCell>
                      <span className="block text-sm font-medium">
                        {item.codigoArtigo}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.nomeArtigo || 'Sem descrição'} · original:{' '}
                        {fmtInt(item.qtdTeares)} teares,{' '}
                        {fmtPct(item.eficienciaPrevistaPct, 1)}, perda{' '}
                        {fmtPct(item.perdaPrevistaPct, 1)}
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
                          alterar(
                            item.codigoArtigo,
                            'qtdTeares',
                            evento.target.value,
                          )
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
                          alterar(
                            item.codigoArtigo,
                            'eficienciaPrevistaPct',
                            evento.target.value,
                          )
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
                          alterar(
                            item.codigoArtigo,
                            'perdaPrevistaPct',
                            evento.target.value,
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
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
            disabled={itensAtivos.length === 0}
          >
            <RotateCcw aria-hidden="true" />
            Restaurar original
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => abrirOuFechar(false)}
            >
              Cancelar
            </Button>
            <Button type="button" size="sm" onClick={aplicar} disabled={itensAtivos.length === 0}>
              Aplicar simulação
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
