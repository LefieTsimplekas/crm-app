import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { suggestWebsite } from './websiteSuggestions';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ supabase: { functions: { invoke } } }));

describe('suggestWebsite', () => {
  it('handles a failed fetch with a non-Response context', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new FunctionsFetchError(new TypeError('Failed to fetch')) });
    await expect(suggestWebsite('Example Energy', 'Greece')).rejects.toThrow('δεν μπόρεσε να συνδεθεί');
  });

  it('shows the specific error returned by the function', async () => {
    const response = Response.json({ error: 'missing_secret' }, { status: 503 });
    invoke.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError(response) });
    await expect(suggestWebsite('Example Energy', 'Greece')).rejects.toThrow('Λείπει η ρύθμιση Tavily ή Groq');
  });

  it('handles a non-JSON gateway error', async () => {
    invoke.mockResolvedValueOnce({
      data: null,
      error: new FunctionsRelayError(new Response('Bad Gateway', { status: 502 })),
    });
    await expect(suggestWebsite('Example Energy', 'Greece')).rejects.toThrow('Supabase HTTP 502');
  });

  it('returns a valid match from the function', async () => {
    invoke.mockResolvedValueOnce({ data: { website: 'https://example.com' }, error: null });
    await expect(suggestWebsite('Example Energy', 'Greece')).resolves.toBe('https://example.com/');
    expect(invoke).toHaveBeenLastCalledWith('suggest-website', {
      body: { name: 'Example Energy', country: 'Greece' },
    });
  });
});
