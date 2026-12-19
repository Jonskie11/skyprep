import { beforeEach, describe, expect, it, vi } from 'vitest';

const proxy = vi.hoisted(() => ({
  calls: [] as Array<{ messages?: Array<{ content?: string }> }>,
  sources: [] as Array<{ title?: string; uri: string }>,
  fallback: '' as string,
}));

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'test-token' } } }),
    },
    functions: {
      invoke: async (_name: string, options: { body: { messages?: Array<{ content?: string }> } }) => {
        proxy.calls.push(options.body);
        const prompt = options.body.messages?.[0]?.content ?? '';
        if (/Return a concise research brief/i.test(prompt)) {
          return {
            data: { text: 'Recurring topics: leadership, motivation, and group dynamics.', sources: proxy.sources, fallback: proxy.fallback },
            error: null,
          };
        }
        return {
          data: {
            text: JSON.stringify([
              {
                type: 'mcq',
                stem: 'Which theory explains behavior through reinforcement?',
                choices: ['Behaviorism', 'Psychoanalysis', 'Humanism', 'Gestalt'],
                answer: 0,
                explanation: 'Behaviorism explains behavior through reinforcement and punishment.',
                difficulty: 'easy',
              },
            ]),
            sources: [],
          },
          error: null,
        };
      },
    },
  }),
  SUPABASE_READY: true,
}));

import { generateQuestionsFromWebWithAi } from './ai';

beforeEach(() => {
  proxy.calls = [];
  proxy.sources = [];
  proxy.fallback = '';
});

describe('SkyPrep web search', () => {
  it('researches once, then writes questions with the brief', async () => {
    proxy.sources = [{ title: 'PRC', uri: 'https://prc.gov.ph' }];
    const result = await generateQuestionsFromWebWithAi({
      config: { provider: 'skyprep', apiKey: '', model: 'gemini-3.8-flash' },
      subject: 'Industrial / Organizational Psychology',
      maxQuestions: 1,
    });

    expect(proxy.calls).toHaveLength(2);
    expect(proxy.calls[0]?.messages?.[0]?.content).toContain('research brief');
    expect(proxy.calls[1]?.messages?.[0]?.content).toContain('Research brief from public board-review sources');
    expect(result.questions).toHaveLength(1);
    expect(result.sources).toEqual([{ title: 'PRC', uri: 'https://prc.gov.ph' }]);
    expect(result.fallback).toBeUndefined();
  });

  it('uses the proxy fallback instead of showing a timeout error', async () => {
    proxy.fallback = 'Online search timed out, so SkyPrep wrote fresh questions without online sources.';
    const result = await generateQuestionsFromWebWithAi({
      config: { provider: 'skyprep', apiKey: '', model: 'gemini-3.8-flash' },
      subject: 'Industrial / Organizational Psychology',
      maxQuestions: 1,
    });

    expect(result.questions).toHaveLength(1);
    expect(result.sources).toEqual([]);
    expect(result.fallback).toContain('timed out');
  });
});
