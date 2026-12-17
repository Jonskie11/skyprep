import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'test-token' } } }),
    },
    functions: {
      invoke: async () => ({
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
          fallback: 'Online search timed out, so SkyPrep wrote fresh questions without online sources.',
        },
        error: null,
      }),
    },
  }),
  SUPABASE_READY: true,
}));

import { generateQuestionsFromWebWithAi } from './ai';

describe('SkyPrep web search', () => {
  it('uses the proxy fallback instead of showing a timeout error', async () => {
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
