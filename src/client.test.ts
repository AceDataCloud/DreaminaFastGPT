import { afterEach, expect, test, vi } from 'vitest';
import { normalizeTask, retrieveTask, retrieveTasks, submitGeneration } from './client.ts';

afterEach(() => vi.unstubAllGlobals());

const complete = {
  id: 'task-1', trace_id: 'trace-1', finished_at: 1700000000,
  request: { image_url: 'https://private.example/portrait', audio_url: 'https://private.example/audio' },
  response: { success: true, task_id: 'task-1', data: {
    status: 'done', video_url: 'https://cdn.example/video.mp4',
    image_url: 'https://private.example/portrait', audio_url: 'https://private.example/audio'
  } }
};

test('submits one asynchronous request with the documented fields', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ task_id: 'task-1', trace_id: 'trace-1' }));
  vi.stubGlobal('fetch', fetch);
  const result = await submitGeneration({ imageUrl: ' https://example.test/portrait.png ', audioUrl: 'https://example.test/audio.wav',
    prompt: 'Speak', maskUrls: ['https://example.test/mask.png'], callbackUrl: 'https://example.test/callback' }, 'fixture-key');
  expect(result).toEqual({ taskId: 'task-1', traceId: 'trace-1', status: 'pending', success: false, videoUrl: '' });
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, options] = fetch.mock.calls[0]!;
  expect(url).toBe('https://api.acedata.cloud/dreamina/videos');
  expect(JSON.parse(options.body)).toEqual({ image_url: 'https://example.test/portrait.png', audio_url: 'https://example.test/audio.wav',
    model: 'omnihuman-1.5', async: true, prompt: 'Speak', mask_url: ['https://example.test/mask.png'], callback_url: 'https://example.test/callback' });
  expect(options.headers.Authorization).toBe('Bearer fixture-key');
  expect(options.redirect).toBe('error');
  expect(JSON.stringify(result)).not.toContain('fixture-key');
});

test.each(['', 'file:///tmp/portrait', 'https://user:pass@example.test/image'])('rejects invalid media before sending: %s', async imageUrl => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  await expect(submitGeneration({ imageUrl, audioUrl: 'https://example.test/audio' }, 'fixture-key')).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

test('rejects missing and prefixed keys before sending', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  const input = { imageUrl: 'https://example.test/image', audioUrl: 'https://example.test/audio' };
  await expect(submitGeneration(input, '')).rejects.toThrow('API key');
  await expect(submitGeneration(input, 'Bearer fixture-key')).rejects.toThrow('without the Bearer');
  expect(fetch).not.toHaveBeenCalled();
});

test('never retries a failed or uncertain generation and does not expose response details', async () => {
  const fetch = vi.fn().mockRejectedValue(new Error('private transport detail')); vi.stubGlobal('fetch', fetch);
  const input = { imageUrl: 'https://example.test/image', audioUrl: 'https://example.test/audio' };
  await expect(submitGeneration(input, 'fixture-key')).rejects.toThrow('request history');
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockReset().mockResolvedValue(new Response('private response', { status: 429 }));
  await expect(submitGeneration(input, 'fixture-key')).rejects.toThrow('HTTP 429');
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockReset().mockResolvedValue(Response.json({ success: true }));
  await expect(submitGeneration(input, 'fixture-key')).rejects.toThrow('no task ID');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('returns only the final video for a finished matching task', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(complete)); vi.stubGlobal('fetch', fetch);
  const result = await retrieveTask('task-1', '', 'fixture-key');
  expect(result).toEqual({ taskId: 'task-1', traceId: 'trace-1', status: 'succeeded', success: true, videoUrl: 'https://cdn.example/video.mp4' });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ action: 'retrieve', id: 'task-1' });
  expect(JSON.stringify(result)).not.toContain('private.example');
});

test('pending takes precedence over previews and partial success', () => {
  expect(normalizeTask({ ...complete, finished_at: null })).toEqual({
    taskId: 'task-1', traceId: 'trace-1', status: 'pending', success: false, videoUrl: ''
  });
  expect(normalizeTask({ ...complete, status: 'processing' }).status).toBe('pending');
  expect(normalizeTask({ ...complete, response: { ...complete.response, status: 'pending' } }).videoUrl).toBe('');
});

test('finished failures and incomplete or unsafe media do not appear successful', () => {
  expect(normalizeTask({ ...complete, response: { success: false } }).status).toBe('failed');
  expect(normalizeTask({ ...complete, response: { success: true, data: {} } }).status).toBe('incomplete');
  expect(normalizeTask({ ...complete, response: { success: true, data: { video_url: 'http://example.test/video' } } }).videoUrl).toBe('');
  expect(normalizeTask({ ...complete, response: { success: true, data: { video_url: 'https://u:p@example.test/video' } } }).status).toBe('incomplete');
});

test('supports original trace lookup and rejects wrong identities', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json(complete)); vi.stubGlobal('fetch', fetch);
  expect((await retrieveTask('', 'trace-1', 'fixture-key')).taskId).toBe('task-1');
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ action: 'retrieve', trace_id: 'trace-1' });
  await expect(retrieveTask('other', '', 'fixture-key')).rejects.toThrow('different task');
  await expect(retrieveTask('task-1', 'trace-1', 'fixture-key')).rejects.toThrow('exactly one');
  await expect(retrieveTask('', '', 'fixture-key')).rejects.toThrow('exactly one');
  expect(() => normalizeTask({ ...complete, response: { ...complete.response, task_id: 'other' } })).toThrow('different task ID');
});

test('empty retrieval is explicitly not found', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({})));
  expect(await retrieveTask('task-404', '', 'fixture-key')).toEqual({
    taskId: 'task-404', traceId: '', status: 'not_found', success: false, videoUrl: ''
  });
});

test('batch keeps requested order and missing tasks separate', async () => {
  const pending = { id: 'task-2', trace_id: 'trace-2', finished_at: null, response: { success: true, data: { video_url: 'https://cdn.example/preview.mp4' } } };
  const fetch = vi.fn().mockResolvedValue(Response.json({ items: [pending, complete], count: 2 })); vi.stubGlobal('fetch', fetch);
  const result = await retrieveTasks(['task-1', 'task-2', 'task-3'], 'fixture-key');
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ action: 'retrieve_batch', ids: ['task-1', 'task-2', 'task-3'] });
  expect(result.items.map(item => item.status)).toEqual(['succeeded', 'pending', 'not_found']);
  expect(result.items[1]!.videoUrl).toBe('');
  expect(result.allSucceeded).toBe(false);
  expect(JSON.stringify(result)).not.toContain('private.example');
});

test('batch treats a null slot as an unavailable original task', async () => {
  const pending = { id: 'task-2', trace_id: 'trace-2', finished_at: null };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ items: [complete, null, pending], count: 3 })));
  const result = await retrieveTasks(['task-1', 'task-404', 'task-2'], 'fixture-key');
  expect(result.items.map(item => [item.taskId, item.status])).toEqual([
    ['task-1', 'succeeded'], ['task-404', 'not_found'], ['task-2', 'pending']
  ]);
  expect(result.allSucceeded).toBe(false);
});

test('rejects duplicate input and unexpected or duplicate returned tasks', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ items: [complete, complete] })); vi.stubGlobal('fetch', fetch);
  await expect(retrieveTasks(['task-1', 'task-1'], 'fixture-key')).rejects.toThrow('distinct');
  expect(fetch).not.toHaveBeenCalled();
  await expect(retrieveTasks(['task-1'], 'fixture-key')).rejects.toThrow('unexpected task');
  fetch.mockReset().mockResolvedValue(Response.json({ items: [{ ...complete, id: 'other' }] }));
  await expect(retrieveTasks(['task-1'], 'fixture-key')).rejects.toThrow();
});
