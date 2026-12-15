import { Dashboard } from '@/components/dashboard/dashboard';
import { Card, CardContent } from '@/components/ui/card';
import { getForecastDoMes, getMesesDisponiveis } from '@/lib/forecast-data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

type HomeProps = {
  searchParams: Promise<{ mes?: string | string[] }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const meses = await getMesesDisponiveis();
  const params = await searchParams;
  const mesSolicitado = Array.isArray(params.mes)
    ? params.mes[0]
    : params.mes;
  const mes =
    mesSolicitado && meses.includes(mesSolicitado)
      ? mesSolicitado
      : (meses[0] ?? '');

  if (!mes) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-12">
        <Card className="w-full border-border/70 shadow-none">
          <CardContent className="space-y-2 py-10 text-center">
            <h1 className="text-2xl font-bold">Forecast da Tecelagem</h1>
            <p className="text-sm text-muted-foreground">
              Nenhum mês cadastrado no banco. Execute o seed para popular o
              planejamento a partir da planilha.
            </p>
            <code className="inline-block rounded-md bg-muted px-2 py-1 text-xs">
              npm.cmd run db:seed
            </code>
          </CardContent>
        </Card>
      </main>
    );
  }

  const data = await getForecastDoMes(mes);

  return <Dashboard key={mes} meses={meses} data={data} />;
}
