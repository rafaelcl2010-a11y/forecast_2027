import type { ReactNode } from 'react';
import { cn } from 'cn';

import { Card, CardContent } from '@/components/ui/card';

type KpiCardProps = {
  titulo: string;
  valor: string;
  detalhe?: ReactNode;
  rodape?: ReactNode;
  destaque?: boolean;
  className?: string;
};

export function KpiCard({
  titulo,
  valor,
  detalhe,
  rodape,
  destaque = false,
  className,
}: KpiCardProps) {
  return (
    <Card
      className={cn(
        'h-full border-border/70 shadow-none',
        destaque
          ? 'border-primary/20 bg-primary text-primary-foreground shadow-sm'
          : 'bg-card',
        className,
      )}
    >
      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
        <h3
          className={cn(
            'text-[11px] font-semibold uppercase tracking-[0.14em]',
            destaque ? 'text-primary-foreground/75' : 'text-muted-foreground',
          )}
        >
          {titulo}
        </h3>

        <div className="space-y-2">
          <p
            className={cn(
              'font-semibold leading-none tracking-tight tabular-nums',
              destaque ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-3xl',
            )}
          >
            {valor}
          </p>
          {detalhe ? (
            <div
              className={cn(
                'text-sm leading-relaxed',
                destaque ? 'text-primary-foreground/85' : 'text-muted-foreground',
              )}
            >
              {detalhe}
            </div>
          ) : null}
        </div>

        {rodape ? (
          <div
            className={cn(
              'border-t pt-3',
              destaque ? 'border-primary-foreground/15' : 'border-border/70',
            )}
          >
            {rodape}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
