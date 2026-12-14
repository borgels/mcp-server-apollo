// pipeline_by_stage: open deals by stage in the pipeline's own order, won this month, one currency, the fixed form.
import { Ajv } from 'ajv';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apolloGatewayTools, apolloToolCatalog, createApolloGateway } from '../src/gateway.js';
import { addDays, dateInDenmark, monthOf, pipelineByStageOutput, todayInDenmark } from '../src/apollo/pipeline.js';

const TOKEN = 'qqqqwwwwzzzzxxxx1';
const P1 = '64b2f0c1a1b2c3d4e5f60001';
const P2 = '64b2f0c1a1b2c3d4e5f60002';

const validate = new Ajv({ strict: false }).compile(pipelineByStageOutput);

const stage = (id: string, name: string, order: number, pipeline: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  display_order: order,
  opportunity_pipeline_id: pipeline,
  is_closed: false,
  is_won: false,
  ...extra,
});

const STAGES = [
  stage('s-proposal', 'Tilbud', 2, P1),
  stage('s-qualify', 'Kvalificering', 0, P1),
  stage('s-meeting', 'Møde', 1, P1),
  stage('s-won', 'Vundet', 3, P1, { is_closed: true, is_won: true }),
  stage('s-lost', 'Tabt', 4, P1, { is_closed: true }),
];
const TWO_PIPELINES = [...STAGES, stage('s2-a', 'Fornyelse', 0, P2)];

const usd = { name: 'US Dollar', iso_code: 'USD', symbol: '$' };
const dkk = { name: 'Danish Krone', iso_code: 'DKK', symbol: 'kr.' };
const deal = (stageId: string, amount: unknown, extra: Record<string, unknown> = {}) => ({
  id: 'd',
  name: 'Opdigtet handel',
  account_id: 'acc',
  owner_id: 'owner',
  opportunity_stage_id: stageId,
  opportunity_pipeline_id: null,
  amount,
  currency: dkk,
  is_closed: false,
  is_won: false,
  closed_date: null,
  ...extra,
});

interface Answers {
  stages?: unknown[];
  open?: unknown[][];
  won?: unknown[][];
  totalPages?: { open?: number; won?: number };
}

function fake(answers: Answers) {
  const seen: URLSearchParams[] = [];
  const fetchImpl: typeof fetch = async url => {
    const parsed = new URL(String(url));
    let body: unknown = {};
    if (parsed.pathname === '/api/v1/opportunity_stages') body = { opportunity_stages: answers.stages ?? STAGES };
    if (parsed.pathname === '/api/v1/opportunities/search') {
      seen.push(parsed.searchParams);
      const closed = parsed.searchParams.get('opportunity_is_closed') === 'true';
      const pages = (closed ? answers.won : answers.open) ?? [[]];
      const page = Number(parsed.searchParams.get('page'));
      const total = (closed ? answers.totalPages?.won : answers.totalPages?.open) ?? pages.length;
      body = { opportunities: pages[page - 1] ?? [], pagination: { page, per_page: 100, total_pages: total } };
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { seen, gateway: createApolloGateway({ apiKey: TOKEN, fetchImpl }) };
}

async function call(answers: Answers, input: Record<string, unknown> = {}) {
  const { gateway, seen } = fake(answers);
  const result = await gateway.callTool('pipeline_by_stage', input as never);
  return { result, seen, data: result.structuredContent as Record<string, any> };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('pipeline_by_stage', () => {
  it('is a read tool with the fixed form in the definition and the catalog', () => {
    const definition = apolloGatewayTools.find(tool => tool.name === 'pipeline_by_stage')!;
    expect(definition.riskLevel).toBe('read');
    expect(definition.outputSchema).toEqual(pipelineByStageOutput);
    const entry = apolloToolCatalog.find(tool => tool.name === 'pipeline_by_stage')!;
    expect(entry.outputSchema).toEqual(pipelineByStageOutput);
    expect(entry.upstream).toEqual([
      { method: 'GET', path: '/api/v1/opportunity_stages' },
      { method: 'GET', path: '/api/v1/opportunities/search' },
    ]);
  });

  it('sums open deals per stage in whole cents, in stage order, with empty stages and this month’s wins', async () => {
    const { data, result, seen } = await call({
      open: [[deal('s-qualify', 1000.1), deal('s-qualify', '2000.2'), deal('s-proposal', 0.1), deal('s-proposal', 0.2), deal('s-qualify', null)]],
      won: [
        [
          deal('s-won', 5000, { is_closed: true, is_won: true, closed_date: '2026-12-03T00:00:00.000+00:00' }),
          deal('s-won', 7000, { is_closed: true, is_won: true, closed_date: '2026-11-30T00:00:00.000+00:00' }),
          deal('s-lost', 9000, { is_closed: true, is_won: false, closed_date: '2026-12-05T00:00:00.000+00:00' }),
        ],
      ],
    });
    expect(result.isError).toBeUndefined();
    expect(data).toEqual({
      currency: 'DKK',
      asOf: '2026-12-14',
      pipeline: null,
      complete: true,
      notInCurrency: 0,
      totals: { amount: 3000.6, count: 5 },
      stages: [
        { name: 'Kvalificering', amount: 3000.3, count: 3 },
        { name: 'Møde', amount: 0, count: 0 },
        { name: 'Tilbud', amount: 0.3, count: 2 },
      ],
      wonThisMonth: { amount: 5000, count: 1 },
    });
    expect(validate(data)).toBe(true);
    expect(JSON.parse(result.content[0]!.text.split('\n\n')[1]!)).toEqual(data);
    // Nothing of a deal leaves but the sums.
    expect(JSON.stringify(data)).not.toMatch(/Opdigtet|acc|owner/);
    const wonQuery = seen.find(query => query.get('opportunity_is_closed') === 'true')!;
    expect(wonQuery.get('opportunity_close_date_range[min]')).toBe('2026-11-30');
    expect(wonQuery.get('opportunity_close_date_range[max]')).toBe('2027-01-01');
    expect(seen.find(query => query.get('opportunity_is_closed') === 'false')!.get('per_page')).toBe('100');
  });

  it('never adds currencies: the most common one counts, the others go to notInCurrency', async () => {
    const { data } = await call({
      open: [[deal('s-qualify', 100), deal('s-meeting', 200), deal('s-meeting', 999, { currency: usd }), deal('s-meeting', 5, { currency: null })]],
    });
    expect(data.currency).toBe('DKK');
    expect(data.notInCurrency).toBe(2);
    expect(data.totals).toEqual({ amount: 300, count: 2 });
    expect(validate(data)).toBe(true);
  });

  it('gives currency null and counts every deal when Apollo shows no currency at all', async () => {
    const { data } = await call({ open: [[deal('s-qualify', 10, { currency: undefined }), deal('s-meeting', 20, { currency: undefined })]] });
    expect(data.currency).toBeNull();
    expect(data.totals).toEqual({ amount: 30, count: 2 });
    expect(validate(data)).toBe(true);
  });

  it('answers an empty pipeline with zeros and its stages', async () => {
    const { data } = await call({});
    expect(data.totals).toEqual({ amount: 0, count: 0 });
    expect(data.stages.map((entry: { name: string }) => entry.name)).toEqual(['Kvalificering', 'Møde', 'Tilbud']);
    expect(data.wonThisMonth).toEqual({ amount: 0, count: 0 });
    expect(data.currency).toBeNull();
    expect(validate(data)).toBe(true);
  });

  it('is incomplete when there are more pages than it reads', async () => {
    const full = Array.from({ length: 100 }, () => deal('s-qualify', 1));
    const { data, seen } = await call({ open: [full, full, full, full, full], totalPages: { open: 9 } });
    expect(data.complete).toBe(false);
    expect(data.totals).toEqual({ amount: 500, count: 500 });
    expect(seen.filter(query => query.get('opportunity_is_closed') === 'false')).toHaveLength(5);
  });

  it('uses the pipeline asked for, asks for one when there are several, and refuses an unknown one', async () => {
    const open = [[deal('s2-a', 1), deal('s2-a', 2), deal('s-qualify', 50)]];
    const none = await call({ stages: TWO_PIPELINES, open });
    expect(none.result.isError).toBe(true);
    expect(none.result.content[0]!.text).toMatch(/pipelineId/);
    const asked = await call({ stages: TWO_PIPELINES, open }, { pipelineId: P1 });
    expect(asked.data.totals).toEqual({ amount: 50, count: 1 });
    const other = await call({ stages: TWO_PIPELINES, open }, { pipelineId: P2 });
    expect(other.data.stages).toEqual([{ name: 'Fornyelse', amount: 3, count: 2 }]);
    const unknown = await call({ open }, { pipelineId: '64b2f0c1a1b2c3d4e5f6ffff' });
    expect(unknown.result.isError).toBe(true);
  });

  it('withholds the whole answer rather than break its form when a sum shares a piece of the key', async () => {
    const key = 'qqqq987654zzzzxx1';
    const fetchImpl: typeof fetch = async url => {
      const parsed = new URL(String(url));
      const body =
        parsed.pathname === '/api/v1/opportunity_stages'
          ? { opportunity_stages: STAGES }
          : parsed.searchParams.get('opportunity_is_closed') === 'true'
            ? { opportunities: [], pagination: { page: 1, total_pages: 1 } }
            : { opportunities: [deal('s-qualify', 987654)], pagination: { page: 1, total_pages: 1 } };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const gateway = createApolloGateway({ apiKey: key, fetchImpl });
    const result = (await gateway.callTool('pipeline_by_stage', {} as never)) as { isError?: boolean; structuredContent?: unknown };
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();
  });

  it('counts a win by its close date in Danish time', async () => {
    const { data } = await call({
      won: [
        [
          deal('s-won', 100, { is_closed: true, is_won: true, closed_date: '2026-11-30T23:30:00Z' }),
          deal('s-won', 200, { is_closed: true, is_won: true, closed_date: '2026-12-31T23:30:00Z' }),
          deal('s-won', 400, { is_closed: true, is_won: true, closed_date: '2026-12-31' }),
        ],
      ],
    });
    expect(data.wonThisMonth).toEqual({ amount: 500, count: 2 });
  });

  it('keeps at most 12 stages, with null names where Apollo gives none', async () => {
    const stages = Array.from({ length: 15 }, (_, index) => ({ ...stage(`s${index}`, '', 14 - index, null), name: null }));
    const { data } = await call({ stages, open: [[deal('s14', 4, { opportunity_stage_id: 's14' })]] });
    expect(data.stages).toHaveLength(12);
    expect(data.stages[0]).toEqual({ name: null, amount: 4, count: 1 });
    expect(validate(data)).toBe(true);
  });

  it('counts dates in Denmark', () => {
    expect(todayInDenmark(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    expect(monthOf('2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(dateInDenmark('2026-06-30T22:15:00.000+00:00')).toBe('2026-07-01');
    expect(dateInDenmark('2026-12-03T00:00:00.000+00:00')).toBe('2026-12-03');
    expect(dateInDenmark('soon')).toBeNull();
  });
});
