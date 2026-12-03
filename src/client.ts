export type TaskStatus = 'pending' | 'succeeded' | 'failed' | 'incomplete' | 'not_found';
export type TaskResult = {
  taskId: string;
  traceId: string;
  status: TaskStatus;
  success: boolean;
  videoUrl: string;
};
export type GenerateInput = {
  imageUrl: string;
  audioUrl: string;
  prompt?: string | undefined;
  maskUrls?: string[] | undefined;
  callbackUrl?: string | undefined;
};

const pendingStates = new Set(['pending', 'queued', 'processing', 'running', 'in_progress', 'submitted']);
const failureStates = new Set(['failed', 'failure', 'error', 'cancelled', 'canceled', 'rejected']);

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function mediaUrl(value: string): string {
  const raw = value.trim();
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Use a valid HTTP or HTTPS media URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use an HTTP or HTTPS media URL without embedded credentials.');
  }
  return raw;
}

function finalVideo(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function responseObject(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'string') {
    try { return object(JSON.parse(value)); } catch { return null; }
  }
  return object(value);
}

function state(value: unknown): string { return text(value).toLowerCase(); }

export function normalizeTask(value: unknown): TaskResult {
  const record = object(value);
  if (!record || !text(record.id)) throw new Error('Dreamina returned an invalid task record.');
  const taskId = text(record.id);
  const traceId = text(record.trace_id);
  const response = responseObject(record.response);
  const responseTaskId = text(response?.task_id);
  if (responseTaskId && responseTaskId !== taskId) throw new Error('Dreamina returned a different task ID.');
  const data = object(response?.data);
  const states = [record.status, record.state, response?.status, response?.state, data?.status, data?.state]
    .map(state).filter(Boolean);
  const finished = typeof record.finished_at === 'number' && Number.isFinite(record.finished_at) && record.finished_at > 0;
  let status: TaskStatus = 'pending';
  let videoUrl = '';
  if (finished && !states.some(value => pendingStates.has(value))) {
    if (states.some(value => failureStates.has(value)) || response?.success === false || response?.error) {
      status = 'failed';
    } else {
      videoUrl = response?.success === true ? finalVideo(data?.video_url) : '';
      status = videoUrl ? 'succeeded' : 'incomplete';
    }
  }
  return { taskId, traceId, status, success: status === 'succeeded', videoUrl };
}

async function post(path: string, apiKey: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const key = apiKey.trim();
  if (!key || /^Bearer\s/i.test(key)) throw new Error('Enter the Ace Data Cloud application API key without the Bearer prefix.');
  let response: Response;
  try {
    response = await fetch('https://api.acedata.cloud/dreamina/' + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), redirect: 'error', signal: AbortSignal.timeout(60000)
    });
  } catch {
    throw new Error('Dreamina connection failed. Check the original request history before submitting again.');
  }
  if (!response.ok) throw new Error(`Dreamina returned HTTP ${response.status}. Check access and request history.`);
  let value: unknown;
  try { value = await response.json(); } catch { throw new Error('Dreamina returned invalid JSON. Check request history.'); }
  const result = object(value);
  if (!result) throw new Error('Dreamina returned an unexpected response. Check request history.');
  return result;
}

export async function submitGeneration(input: GenerateInput, apiKey: string): Promise<TaskResult> {
  const payload: Record<string, unknown> = {
    image_url: mediaUrl(input.imageUrl), audio_url: mediaUrl(input.audioUrl), model: 'omnihuman-1.5', async: true
  };
  if (input.prompt !== undefined) payload.prompt = input.prompt;
  if (input.maskUrls !== undefined) payload.mask_url = input.maskUrls.map(mediaUrl);
  if (input.callbackUrl !== undefined) payload.callback_url = mediaUrl(input.callbackUrl);
  const response = await post('videos', apiKey, payload);
  const taskId = text(response.task_id);
  if (response.success === false || !taskId) throw new Error('Dreamina returned no task ID. Check request history before retrying.');
  return { taskId, traceId: text(response.trace_id), status: 'pending', success: false, videoUrl: '' };
}

export async function retrieveTask(taskId: string, traceId: string, apiKey: string): Promise<TaskResult> {
  const id = taskId.trim();
  const trace = traceId.trim();
  if (Boolean(id) === Boolean(trace)) throw new Error('Provide exactly one task ID or trace ID.');
  const response = await post('tasks', apiKey, id ? { action: 'retrieve', id } : { action: 'retrieve', trace_id: trace });
  if (!Object.keys(response).length) return { taskId: id, traceId: trace, status: 'not_found', success: false, videoUrl: '' };
  if ((id && text(response.id) !== id) || (trace && text(response.trace_id) !== trace)) {
    throw new Error('Dreamina returned a different task than requested.');
  }
  return normalizeTask(response);
}

export async function retrieveTasks(taskIds: string[], apiKey: string): Promise<{ items: TaskResult[]; allSucceeded: boolean }> {
  const ids = taskIds.map(id => id.trim());
  if (!ids.length || ids.some(id => !id) || new Set(ids).size !== ids.length) {
    throw new Error('Provide distinct, non-empty existing task IDs.');
  }
  const response = await post('tasks', apiKey, { action: 'retrieve_batch', ids });
  if (!Array.isArray(response.items)) throw new Error('Dreamina returned an invalid task batch.');
  const found = new Map<string, TaskResult>();
  for (const raw of response.items) {
    if (raw === null) continue;
    const item = normalizeTask(raw);
    if (!ids.includes(item.taskId) || found.has(item.taskId)) throw new Error('Dreamina returned unexpected task records.');
    found.set(item.taskId, item);
  }
  const items = ids.map(id => found.get(id) ?? { taskId: id, traceId: '', status: 'not_found' as const, success: false, videoUrl: '' });
  return { items, allSucceeded: items.every(item => item.success) };
}
