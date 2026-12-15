import { cn } from 'cn';

import { Card, CardContent } from '@/components/ui/card';

export type BarDatum = {
  id: string;
  label: string;
  value: number;
  display: string;
  meta?: string;
};

type BarListProps = {
  titulo: string;
  descricao?: string;
  dados: BarDatum[];
  corDaBarra: string;
  mensagemVazia?: string;
  className?: string;
};

export function BarList({
  titulo,
  descricao,
  dados,
  corDaBarra,
  mensagemVazia = 'Sem dados para este mês.',
  className,
}: BarListProps) {
  const dadosAtivos = dados.filter((item) => item.value > 0);
  const maiorValor = dadosAtivos.reduce(
    (maximo, item) => Math.max(maximo, item.value),
    0,
  );

  return (
    <Card className={cn('h-full border-border/70 shadow-none', className)}>
      <CardContent className="space-y-5 p-5">
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold leading-snug tracking-tight">
            {titulo}
          </h2>
          {descricao ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {descricao}
            </p>
          ) : null}
        </div>

        {dadosAtivos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {mensagemVazia}
          </p>
        ) : (
          <ul className="space-y-4">
            {dadosAtivos.map((item) => {
              const largura =
                maiorValor > 0 && item.value > 0
                  ? Math.max(2, (item.value / maiorValor) * 100)
                  : 0;

              return (
                <li key={item.id} className="space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-0.5">
                      <span
                        className="block truncate text-sm font-medium"
                        title={item.label}
                      >
                        {item.label}
                      </span>
                      {item.meta ? (
                        <p className="text-xs text-muted-foreground">{item.meta}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                      {item.display}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={cn('h-full rounded-full transition-[width]', corDaBarra)}
                      style={{ width: `${largura}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
