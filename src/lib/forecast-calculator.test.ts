import { describe, expect, it } from 'vitest';

import {
  CAPACIDADE_TOTAL_TEARES,
  agregarConsumoPorTipoFio,
  calcularItemForecast,
  consolidarForecast,
  type ForecastItemInput,
} from './forecast-calculator';

const baseItem: ForecastItemInput = {
  codigoArtigo: 'F1000',
  nomeArtigo: 'FORRO',
  mes: '2027-01',
  qtdTeares: 2,
  diasOperacao: 20,
  horasNominaisTear: 18.583333, // horas por dia por tear (seg-sex, 18h35/dia)
  horasSetupTotal: 8,
  eficienciaPrevistaPct: 84.5,
  rpmPadrao: 650,
  batidasPorMetro: 13,
  fioUrdumeTipo: '150',
  consumoUrdumeKgM: 0.0672,
  fioTramaTipo: '46038',
  consumoTramaKgM: 0.0819,
  perdaPrevistaPct: 4,
};

describe('calcularItemForecast', () => {
  it('calcula cenário mensal padrão (diasOperacao=20, 18.583333h/dia) com setup, eficiência e perda', () => {
    const r = calcularItemForecast(baseItem);

    // horasNominaisTotal = 2 teares * 20 dias * 18.583333 h/dia = 743.33332
    expect(r.horasNominaisTotal).toBeCloseTo(743.33332, 4);

    // horasTrabalhadas = 743.33332 - 8 = 735.33332
    expect(r.horasTrabalhadas).toBeCloseTo(735.33332, 4);

    // batidas = horasTrabalhadas * 60 * 650 * 0.845; pontos = batidas/100
    const expectedPontos = (735.33332 * 60 * 650 * (84.5 / 100)) / 100;
    expect(r.pontosPrevistos).toBeCloseTo(expectedPontos, 2);

    // metrosPrevistos = batidasPrevistas / batidasPorMetro
    const expectedMetros = (expectedPontos * 100) / 13;
    expect(r.metrosPrevistos).toBeCloseTo(expectedMetros, 2);

    // consumos com perda de 4%
    const fatorPerda = 1 + 4 / 100;
    expect(r.consumoUrdumeKg).toBeCloseTo(expectedMetros * 0.0672 * fatorPerda, 4);
    expect(r.consumoTramaKg).toBeCloseTo(expectedMetros * 0.0819 * fatorPerda, 4);
    expect(r.consumoTotalFioKg).toBeCloseTo(r.consumoUrdumeKg + r.consumoTramaKg, 6);
    expect(r.avisos).toEqual([]);
  });

  it('calcula cenário diário com diasOperacao=1 (sem multiplicar por dias extras)', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 1,
      diasOperacao: 1,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 100,
      rpmPadrao: 100,
      batidasPorMetro: 10,
      consumoUrdumeKgM: 1,
      consumoTramaKgM: 0,
      perdaPrevistaPct: 0,
    });

    expect(r.horasNominaisTotal).toBeCloseTo(18.583333, 5);
    expect(r.horasTrabalhadas).toBeCloseTo(18.583333, 5);
    expect(r.pontosPrevistos).toBeCloseTo((18.583333 * 60 * 100) / 100, 1);
    expect(r.metrosPrevistos).toBeCloseTo((18.583333 * 60 * 100) / 10, 2);
    expect(r.avisos).toEqual([]);
  });

  it('calcula cenário mensal completo com diasOperacao=21', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 2,
      diasOperacao: 21,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 100,
      rpmPadrao: 100,
      batidasPorMetro: 10,
      consumoUrdumeKgM: 0,
      consumoTramaKgM: 0,
      perdaPrevistaPct: 0,
    });

    const esperadoNominal = 2 * 21 * 18.583333;
    expect(r.horasNominaisTotal).toBeCloseTo(esperadoNominal, 4);
    expect(r.horasTrabalhadas).toBeCloseTo(esperadoNominal, 4);
    expect(r.pontosPrevistos).toBeCloseTo((esperadoNominal * 60 * 100) / 100, 0);
    expect(r.metrosPrevistos).toBeCloseTo((esperadoNominal * 60 * 100) / 10, 1);
  });

  it('não gera horas negativas quando setup >= horas nominais (zera produção)', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 1,
      diasOperacao: 5,
      horasNominaisTear: 20,
      horasSetupTotal: 120, // maior que nominal (1*5*20=100)
    });
    expect(r.horasNominaisTotal).toBe(100);
    expect(r.horasTrabalhadas).toBe(0);
    expect(r.pontosPrevistos).toBe(0);
    expect(r.metrosPrevistos).toBe(0);
    expect(r.consumoUrdumeKg).toBe(0);
    expect(r.consumoTramaKg).toBe(0);
    expect(r.consumoTotalFioKg).toBe(0);
    expect(r.avisos.some((a) => a.includes('Setup maior ou igual'))).toBe(true);
  });

  it('zera horas e avisa quando setup é exatamente igual às horas nominais', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 2,
      diasOperacao: 5,
      horasNominaisTear: 10,
      horasSetupTotal: 100, // == 2*5*10
    });
    expect(r.horasNominaisTotal).toBe(100);
    expect(r.horasTrabalhadas).toBe(0);
    expect(r.pontosPrevistos).toBe(0);
    expect(r.avisos.some((a) => a.includes('Setup maior ou igual'))).toBe(true);
  });

  it('zera horas nominais e avisa quando diasOperacao é 0 com teares alocados', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 2,
      diasOperacao: 0,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
    });
    expect(r.horasNominaisTotal).toBe(0);
    expect(r.horasTrabalhadas).toBe(0);
    expect(r.pontosPrevistos).toBe(0);
    expect(r.metrosPrevistos).toBe(0);
    expect(
      r.avisos.some((a) => a.toLowerCase().includes('dias de operação')),
    ).toBe(true);
  });

  it('zera horas nominais e avisa quando diasOperacao não é informado com teares alocados', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 1,
      diasOperacao: undefined,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
    });
    expect(r.horasNominaisTotal).toBe(0);
    expect(r.horasTrabalhadas).toBe(0);
    expect(
      r.avisos.some((a) => a.toLowerCase().includes('dias de operação')),
    ).toBe(true);
  });

  it('não avisa sobre dias=0 quando não há teares alocados', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 0,
      diasOperacao: 0,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
    });
    expect(r.horasNominaisTotal).toBe(0);
    expect(r.horasTrabalhadas).toBe(0);
    expect(r.avisos).toEqual([]);
  });

  it('avisa quando há setup órfão (zero teares / zero horas nominais)', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 0,
      diasOperacao: 20,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 10,
    });
    expect(r.horasNominaisTotal).toBe(0);
    expect(r.horasTrabalhadas).toBe(0);
    expect(r.avisos.some((a) => a.includes('Setup maior ou igual'))).toBe(true);
  });

  it('protege divisão por zero quando batidasPorMetro é 0', () => {
    const r = calcularItemForecast({ ...baseItem, batidasPorMetro: 0 });
    expect(r.metrosPrevistos).toBe(0);
    expect(r.consumoTotalFioKg).toBe(0);
    expect(Number.isFinite(r.metrosPrevistos)).toBe(true);
    expect(r.avisos.some((a) => a.toLowerCase().includes('batidaspormetro'))).toBe(true);
  });

  it('trata batidasPorMetro negativa como inválida (não divide)', () => {
    const r = calcularItemForecast({ ...baseItem, batidasPorMetro: -5 });
    expect(r.metrosPrevistos).toBe(0);
    expect(r.avisos.some((a) => a.toLowerCase().includes('batidaspormetro'))).toBe(true);
  });

  it('limita a 100% eficiência e perda acima do contrato e avisa', () => {
    const r = calcularItemForecast({
      ...baseItem,
      eficienciaPrevistaPct: 150,
      perdaPrevistaPct: 300,
    });
    expect(r.eficienciaPrevistaPct).toBe(100);
    expect(r.perdaPrevistaPct).toBe(100);
    expect(r.avisos.some((a) => a.includes('prevista acima de 100%'))).toBe(true);
    expect(r.avisos.some((a) => a.includes('Perda prevista acima de 100%'))).toBe(true);
  });

  it('lida com valores nulos/strings numéricas sem quebrar', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: '3' as unknown as number,
      diasOperacao: '20' as unknown as number,
      eficienciaPrevistaPct: '84,5' as unknown as number,
      consumoUrdumeKgM: '0,0672' as unknown as number,
    });
    expect(r.qtdTeares).toBe(3);
    expect(r.eficienciaPrevistaPct).toBe(84.5);
    expect(r.consumoUrdumeKgM).toBe(0.0672);
    expect(r.horasNominaisTotal).toBeCloseTo(3 * 20 * 18.583333, 4);
    expect(r.pontosPrevistos).toBeGreaterThan(0);
  });

  it('trata nulls explícitos como zero sem NaN', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: null as unknown as number,
      diasOperacao: null as unknown as number,
      horasNominaisTear: null as unknown as number,
      horasSetupTotal: null as unknown as number,
      eficienciaPrevistaPct: null as unknown as number,
      batidasPorMetro: null as unknown as number,
    });
    expect(Number.isNaN(r.pontosPrevistos)).toBe(false);
    expect(Number.isNaN(r.metrosPrevistos)).toBe(false);
    expect(Number.isNaN(r.horasNominaisTotal)).toBe(false);
    expect(r.horasTrabalhadas).toBe(0);
  });

  it('simula artigo da ficha técnica antes zerado ao alocar teares (entrada no mês)', () => {
    const r = calcularItemForecast({
      ...baseItem,
      codigoArtigo: 'NOVO',
      qtdTeares: 1, // antes era 0 no mês, agora simulado
      diasOperacao: 20,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 80,
      rpmPadrao: 500,
      batidasPorMetro: 10,
      consumoUrdumeKgM: 0.1,
      consumoTramaKgM: 0.2,
      perdaPrevistaPct: 5,
    });

    expect(r.horasNominaisTotal).toBeCloseTo(1 * 20 * 18.583333, 4);
    expect(r.horasTrabalhadas).toBeCloseTo(1 * 20 * 18.583333, 4);
    expect(r.metrosPrevistos).toBeGreaterThan(0);
    expect(r.consumoTotalFioKg).toBeGreaterThan(0);
    expect(r.avisos).toEqual([]);
  });

  it('recalcula corretamente ao mudar horas nominais para 3 turnos (24 h/dia)', () => {
    const base = calcularItemForecast({
      ...baseItem,
      qtdTeares: 1,
      diasOperacao: 20,
      horasNominaisTear: 18.583333,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 100,
      rpmPadrao: 100,
      batidasPorMetro: 10,
      consumoUrdumeKgM: 1,
      consumoTramaKgM: 1,
      perdaPrevistaPct: 0,
    });
    const tresTurnos = calcularItemForecast({
      ...baseItem,
      qtdTeares: 1,
      diasOperacao: 20,
      horasNominaisTear: 24,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 100,
      rpmPadrao: 100,
      batidasPorMetro: 10,
      consumoUrdumeKgM: 1,
      consumoTramaKgM: 1,
      perdaPrevistaPct: 0,
    });

    expect(base.horasNominaisTotal).toBeCloseTo(20 * 18.583333, 4);
    expect(tresTurnos.horasNominaisTotal).toBeCloseTo(20 * 24, 4);
    expect(tresTurnos.horasTrabalhadas).toBeCloseTo(480, 4);
    expect(tresTurnos.metrosPrevistos).toBeGreaterThan(base.metrosPrevistos);
    expect(tresTurnos.metrosPrevistos).toBeCloseTo((480 * 60 * 100) / 10, 2);
    expect(tresTurnos.consumoTotalFioKg).toBeCloseTo(tresTurnos.metrosPrevistos * 2, 2);
    expect(tresTurnos.avisos).toEqual([]);
  });

  it('não gera NaN/negativos com horas nominais decimais e setup alto em 3 turnos', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 2,
      diasOperacao: 22,
      horasNominaisTear: 22.5,
      horasSetupTotal: 10,
      eficienciaPrevistaPct: 90,
    });
    expect(Number.isFinite(r.horasNominaisTotal)).toBe(true);
    expect(Number.isFinite(r.horasTrabalhadas)).toBe(true);
    expect(Number.isFinite(r.metrosPrevistos)).toBe(true);
    expect(Number.isFinite(r.consumoTotalFioKg)).toBe(true);
    expect(r.horasNominaisTotal).toBeCloseTo(2 * 22 * 22.5, 4);
    expect(r.horasTrabalhadas).toBeCloseTo(2 * 22 * 22.5 - 10, 4);
    expect(r.horasTrabalhadas).toBeGreaterThanOrEqual(0);
  });
});

describe('agregarConsumoPorTipoFio', () => {
  it('agrupa por tipo somando urdume e trama quando o mesmo tipo aparece em artigos diferentes', () => {
    const result = agregarConsumoPorTipoFio([
      {
        fioUrdumeTipo: '150',
        fioTramaTipo: '46038',
        consumoUrdumeKg: 100,
        consumoTramaKg: 200,
      },
      {
        fioUrdumeTipo: '150', // mesmo tipo de urdume em outro artigo
        fioTramaTipo: '46038', // mesmo tipo de trama
        consumoUrdumeKg: 50,
        consumoTramaKg: 80,
      },
      {
        fioUrdumeTipo: '75',
        fioTramaTipo: '46038',
        consumoUrdumeKg: 30,
        consumoTramaKg: 20,
      },
    ]);

    const byTipo = Object.fromEntries(result.map((r) => [r.tipoFio, r]));
    expect(byTipo['150'].consumoKg).toBeCloseTo(150, 6);
    expect(byTipo['150'].origem).toBe('urdume');
    expect(byTipo['46038'].consumoKg).toBeCloseTo(300, 6);
    expect(byTipo['46038'].origem).toBe('trama');
    expect(byTipo['75'].consumoKg).toBeCloseTo(30, 6);
  });

  it('separa urdume e trama quando o mesmo tipo aparece nas duas posições', () => {
    const result = agregarConsumoPorTipoFio([
      { fioUrdumeTipo: '150', fioTramaTipo: '150', consumoUrdumeKg: 10, consumoTramaKg: 5 },
    ]);

    expect(result).toHaveLength(2);
    expect(result).toEqual([
      { tipoFio: '150', origem: 'urdume', consumoKg: 10 },
      { tipoFio: '150', origem: 'trama', consumoKg: 5 },
    ]);
    expect(result.reduce((total, item) => total + item.consumoKg, 0)).toBe(15);
  });

  it('separa o mesmo tipo quando usado como urdume e trama em artigos diferentes', () => {
    const result = agregarConsumoPorTipoFio([
      { fioUrdumeTipo: '150', fioTramaTipo: '46038', consumoUrdumeKg: 10, consumoTramaKg: 0 },
      { fioUrdumeTipo: '75', fioTramaTipo: '150', consumoUrdumeKg: 2, consumoTramaKg: 5 },
    ]);

    expect(result).toHaveLength(3);
    expect(result).toContainEqual({ tipoFio: '150', origem: 'urdume', consumoKg: 10 });
    expect(result).toContainEqual({ tipoFio: '150', origem: 'trama', consumoKg: 5 });
    expect(result).toContainEqual({ tipoFio: '75', origem: 'urdume', consumoKg: 2 });
  });

  it('ignora tipos vazios/nulos e consumos zero', () => {
    const result = agregarConsumoPorTipoFio([
      { fioUrdumeTipo: null, fioTramaTipo: '', consumoUrdumeKg: 10, consumoTramaKg: 5 },
      { fioUrdumeTipo: '150', fioTramaTipo: '46038', consumoUrdumeKg: 0, consumoTramaKg: 0 },
    ]);
    expect(result).toHaveLength(0);
  });
});

describe('consolidarForecast', () => {
  it('consolida múltiplos artigos, compara com capacidade de 43 teares e calcula eficiência ponderada', () => {
    const itens: ForecastItemInput[] = [
      { ...baseItem, codigoArtigo: 'A', qtdTeares: 10, diasOperacao: 20, horasNominaisTear: 5, horasSetupTotal: 0, eficienciaPrevistaPct: 80, rpmPadrao: 100, batidasPorMetro: 10, consumoUrdumeKgM: 1, consumoTramaKgM: 1, perdaPrevistaPct: 0 },
      { ...baseItem, codigoArtigo: 'B', qtdTeares: 20, diasOperacao: 20, horasNominaisTear: 5, horasSetupTotal: 0, eficienciaPrevistaPct: 90, rpmPadrao: 100, batidasPorMetro: 10, consumoUrdumeKgM: 1, consumoTramaKgM: 1, perdaPrevistaPct: 0 },
      { ...baseItem, codigoArtigo: 'C', qtdTeares: 15, diasOperacao: 20, horasNominaisTear: 5, horasSetupTotal: 0, eficienciaPrevistaPct: 70, rpmPadrao: 100, batidasPorMetro: 10, consumoUrdumeKgM: 1, consumoTramaKgM: 1, perdaPrevistaPct: 0 },
    ];

    const resumo = consolidarForecast(itens, CAPACIDADE_TOTAL_TEARES);

    expect(resumo.capacidadeTotalTeares).toBe(43);
    expect(resumo.tearesAlocados).toBe(45);
    expect(resumo.saldoTeares).toBe(2); // 45 - 43
    expect(resumo.ocupacaoCapacidadePct).toBeCloseTo((45 / 43) * 100, 4);

    expect(resumo.totalHorasNominais).toBe(4500); // (10+20+15) * 20 dias * 5 h/dia
    expect(resumo.totalHorasSetup).toBe(0);
    expect(resumo.totalHorasTrabalhadas).toBe(4500);

    // Batidas = horasTrab*60*rpm*ef; pontos = batidas/100 (1 ponto = 100 batidas)
    // Batidas A: 1000*60*100*0.8 = 4_800_000; pontos = /100
    // B: 10_800_000/100 = 108_000
    // C: 6_300_000/100 = 63_000
    expect(resumo.totalPontosPrevistos).toBeCloseTo(219_000, 0);

    // Eficiência média ponderada por PONTOS (não é a média simples)
    const expectedPondPontos = (80 * 4_800_000 + 90 * 10_800_000 + 70 * 6_300_000) / 21_900_000;
    expect(resumo.eficienciaMediaPonderadaPorPontosPct).toBeCloseTo(expectedPondPontos, 6);

    // Ponderada por horas: (80*1000 + 90*2000 + 70*1500) / 4500
    const expectedPondHoras = (80 * 1000 + 90 * 2000 + 70 * 1500) / 4500;
    expect(resumo.eficienciaMediaPonderadaPorHorasPct).toBeCloseTo(expectedPondHoras, 6);

    // Metros = pontos/10
    expect(resumo.totalMetrosPrevistos).toBeCloseTo(2_190_000, 0);

    // Consumo: metros * (1+1) * (1+0) por item -> total = 2_190_000*2 = 4_380_000 kg
    expect(resumo.totalConsumoUrdumeKg).toBeCloseTo(2_190_000, 0);
    expect(resumo.totalConsumoTramaKg).toBeCloseTo(2_190_000, 0);
    expect(resumo.totalConsumoFioKg).toBeCloseTo(4_380_000, 0);

    expect(resumo.itens).toHaveLength(3);
  });

  it('usa capacidade customizada (inclusive zero) sem dividir por zero', () => {
    const resumoZero = consolidarForecast(
      [{ ...baseItem, qtdTeares: 4 }],
      0,
    );
    expect(resumoZero.capacidadeTotalTeares).toBe(0);
    expect(resumoZero.ocupacaoCapacidadePct).toBe(0);
    expect(resumoZero.saldoTeares).toBe(4);

    const resumoCustom = consolidarForecast([{ ...baseItem, qtdTeares: 4 }], 10);
    expect(resumoCustom.capacidadeTotalTeares).toBe(10);
    expect(resumoCustom.saldoTeares).toBe(-6);
  });

  it('mantém precisão de 6 casas decimais nos resultados', () => {
    const r = calcularItemForecast({
      ...baseItem,
      qtdTeares: 1,
      diasOperacao: 1,
      horasNominaisTear: 1 / 7,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 100,
      rpmPadrao: 1,
      batidasPorMetro: 1 / 7,
      consumoUrdumeKgM: 1 / 7,
      consumoTramaKgM: 0,
      perdaPrevistaPct: 0,
    });
    // horas = 1/7 arredondado a 6 casas; metrosPrevistos = 60 ( taxa cancela )
    expect(r.horasNominaisTotal).toBeCloseTo(0.142857, 6);
    expect(r.horasTrabalhadas).toBeCloseTo(0.142857, 6);
    expect(r.metrosPrevistos).toBeCloseTo(60, 4);
    expect(r.consumoUrdumeKg).toBeCloseTo((60 * 1) / 7, 4);
  });

  it('ignora artigos zerados sem alterar os totais dos artigos ativos', () => {
    const ativo: ForecastItemInput = {
      ...baseItem,
      codigoArtigo: 'ATIVO',
      qtdTeares: 2,
      horasSetupTotal: 8,
    };
    const zerado: ForecastItemInput = {
      ...baseItem,
      codigoArtigo: 'ZERADO',
      qtdTeares: 0,
      horasSetupTotal: 999,
      consumoUrdumeKgM: 999,
      consumoTramaKgM: 999,
    };

    const apenasAtivo = consolidarForecast([ativo]);
    const comZerado = consolidarForecast([ativo, zerado]);

    expect(comZerado.itens.map((item) => item.codigoArtigo)).toEqual(['ATIVO']);
    expect(comZerado.tearesAlocados).toBe(apenasAtivo.tearesAlocados);
    expect(comZerado.totalHorasNominais).toBe(apenasAtivo.totalHorasNominais);
    expect(comZerado.totalHorasSetup).toBe(apenasAtivo.totalHorasSetup);
    expect(comZerado.totalHorasTrabalhadas).toBe(apenasAtivo.totalHorasTrabalhadas);
    expect(comZerado.totalMetrosPrevistos).toBe(apenasAtivo.totalMetrosPrevistos);
    expect(comZerado.totalPontosPrevistos).toBe(apenasAtivo.totalPontosPrevistos);
    expect(comZerado.totalConsumoFioKg).toBe(apenasAtivo.totalConsumoFioKg);
    expect(comZerado.consumoPorTipoFio).toEqual(apenasAtivo.consumoPorTipoFio);
  });

  it('inclui artigo antes zerado quando simulado com teares > 0 (catálogo ficha técnica)', () => {
    const ativo: ForecastItemInput = { ...baseItem, codigoArtigo: 'ATIVO', qtdTeares: 2 };
    const antesZeradoAgoraSimulado: ForecastItemInput = {
      ...baseItem,
      codigoArtigo: 'NOVO-DA-FICHA',
      qtdTeares: 3,
      diasOperacao: 20,
      horasNominaisTear: 24,
      horasSetupTotal: 0,
      eficienciaPrevistaPct: 85,
    };

    const resumo = consolidarForecast([ativo, antesZeradoAgoraSimulado]);
    expect(resumo.itens.map((i) => i.codigoArtigo).sort()).toEqual(['ATIVO', 'NOVO-DA-FICHA']);
    expect(resumo.tearesAlocados).toBe(5);
    // horas do novo: 3 * 20 * 24 = 1440
    const novo = resumo.itens.find((i) => i.codigoArtigo === 'NOVO-DA-FICHA');
    expect(novo?.horasNominaisTotal).toBeCloseTo(1440, 4);
    expect(novo?.horasTrabalhadas).toBeCloseTo(1440, 4);
  });

  it('retorna planejamento vazio quando todos os artigos estão zerados', () => {
    const resumo = consolidarForecast([
      { ...baseItem, codigoArtigo: 'ZERADO-A', qtdTeares: 0, horasSetupTotal: 8 },
      { ...baseItem, codigoArtigo: 'ZERADO-B', qtdTeares: 0, horasSetupTotal: 10 },
    ]);

    expect(resumo.itens).toEqual([]);
    expect(resumo.tearesAlocados).toBe(0);
    expect(resumo.totalHorasNominais).toBe(0);
    expect(resumo.totalHorasSetup).toBe(0);
    expect(resumo.totalHorasTrabalhadas).toBe(0);
    expect(resumo.totalMetrosPrevistos).toBe(0);
    expect(resumo.totalPontosPrevistos).toBe(0);
    expect(resumo.totalConsumoFioKg).toBe(0);
    expect(resumo.consumoPorTipoFio).toEqual([]);
  });

  it('retorna resumo zerado e eficiências nulas quando não há itens', () => {
    const resumo = consolidarForecast([]);
    expect(resumo.tearesAlocados).toBe(0);
    expect(resumo.totalPontosPrevistos).toBe(0);
    expect(resumo.eficienciaMediaPonderadaPorPontosPct).toBeNull();
    expect(resumo.eficienciaMediaPonderadaPorHorasPct).toBeNull();
    expect(resumo.consumoPorTipoFio).toEqual([]);
  });

  it('agrega consumo por tipo de fio no consolidado mensal (múltiplos artigos)', () => {
    const itens: ForecastItemInput[] = [
      { ...baseItem, codigoArtigo: 'A', fioUrdumeTipo: '150', fioTramaTipo: '46038', qtdTeares: 1, diasOperacao: 1, horasNominaisTear: 100, horasSetupTotal: 0, eficienciaPrevistaPct: 100, rpmPadrao: 100, batidasPorMetro: 10, consumoUrdumeKgM: 1, consumoTramaKgM: 2, perdaPrevistaPct: 0 },
      { ...baseItem, codigoArtigo: 'B', fioUrdumeTipo: '150', fioTramaTipo: '46042', qtdTeares: 1, diasOperacao: 1, horasNominaisTear: 100, horasSetupTotal: 0, eficienciaPrevistaPct: 100, rpmPadrao: 100, batidasPorMetro: 10, consumoUrdumeKgM: 1, consumoTramaKgM: 3, perdaPrevistaPct: 0 },
    ];
    // cada um: horas=100, batidas=100*60*100=600000, pontos=6000, metros=60000
    // A: urdume 150 = 60000*1=60000, trama 46038 = 60000*2=120000
    // B: urdume 150 = 60000*1=60000, trama 46042 = 60000*3=180000
    const resumo = consolidarForecast(itens);
    const byTipo = Object.fromEntries(resumo.consumoPorTipoFio.map((r) => [r.tipoFio, r]));
    expect(byTipo['150'].consumoKg).toBeCloseTo(120000, 2);
    expect(byTipo['46038'].consumoKg).toBeCloseTo(120000, 2);
    expect(byTipo['46042'].consumoKg).toBeCloseTo(180000, 2);
  });
});
