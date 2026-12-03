import { afterEach, expect, test, vi } from 'vitest';
import plugin from '../index.ts';

afterEach(() => vi.unstubAllGlobals());
const context = { secrets: { apiKey: 'fixture-key' } } as never;

test('host validates inputs and submits exactly one generation', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ task_id: 'task-1' })); vi.stubGlobal('fetch', fetch);
  const result = await plugin.getToolHandler('generate')!.handler({
    imageUrl: ' https://example.test/portrait.png ', audioUrl: 'https://example.test/audio.wav'
  } as never, context);
  expect(result).toMatchObject({ taskId: 'task-1', status: 'pending', videoUrl: '' });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
    image_url: 'https://example.test/portrait.png', audio_url: 'https://example.test/audio.wav',
    model: 'omnihuman-1.5', async: true
  });
  await expect(plugin.getToolHandler('generate')!.handler({ imageUrl: '', audioUrl: 'https://example.test/audio' } as never, context)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('host applies optional lookup defaults and enforces exactly one identity', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({})); vi.stubGlobal('fetch', fetch);
  const result = await plugin.getToolHandler('retrieveTask')!.handler({ taskId: ' task-1 ' } as never, context);
  expect(result).toMatchObject({ taskId: 'task-1', status: 'not_found' });
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ action: 'retrieve', id: 'task-1' });
  await expect(plugin.getToolHandler('retrieveTask')!.handler({ taskId: 'task-1', traceId: 'trace-1' } as never, context)).rejects.toThrow('exactly one');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('host rejects empty or duplicate batch IDs before a network request', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  await expect(plugin.getToolHandler('retrieveTasks')!.handler({ taskIds: [] } as never, context)).rejects.toThrow();
  await expect(plugin.getToolHandler('retrieveTasks')!.handler({ taskIds: ['task-1', 'task-1'] } as never, context)).rejects.toThrow('distinct');
  expect(fetch).not.toHaveBeenCalled();
});
