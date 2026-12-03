import {
  createToolHandler, defineToolSet,
  type InputSchemaMetaType, type OutputSchemaMetaType, type SecretSchemaMetaType
} from '@fastgpt-plugin/sdk-factory';
import z from 'zod';
import { retrieveTask, retrieveTasks, submitGeneration } from './src/client.ts';

const secretSchema = z.object({
  apiKey: z.string().min(1).meta({
    title: 'Ace Data Cloud API key',
    description: 'Use an application API key with Dreamina access, without the Bearer prefix.',
    isSecret: true
  } satisfies SecretSchemaMetaType)
});

const taskResult = z.object({
  taskId: z.string().meta({ title: 'Task ID' } satisfies OutputSchemaMetaType),
  traceId: z.string().meta({ title: 'Trace ID' } satisfies OutputSchemaMetaType),
  status: z.enum(['pending', 'succeeded', 'failed', 'incomplete', 'not_found']).meta({
    title: 'Task status', description: 'not_found means the lookup was empty; the task may not exist or may not be available yet.'
  } satisfies OutputSchemaMetaType),
  success: z.boolean().meta({ title: 'Video ready' } satisfies OutputSchemaMetaType),
  videoUrl: z.string().meta({ title: 'Completed video URL' } satisfies OutputSchemaMetaType)
});

const generateInput = z.object({
  imageUrl: z.string().trim().min(1).meta({
    title: 'Portrait image URL', description: 'Public HTTP(S) URL of a portrait you are authorized to use.', isToolParam: true
  } satisfies InputSchemaMetaType),
  audioUrl: z.string().trim().min(1).meta({
    title: 'Driving audio URL', description: 'Public HTTP(S) URL of audio you are authorized to use.', isToolParam: true
  } satisfies InputSchemaMetaType),
  prompt: z.string().optional().meta({ title: 'Prompt' } satisfies InputSchemaMetaType),
  maskUrls: z.array(z.string()).optional().meta({ title: 'Mask URLs' } satisfies InputSchemaMetaType),
  callbackUrl: z.string().optional().meta({ title: 'Callback URL' } satisfies InputSchemaMetaType)
});

const retrieveInput = z.object({
  taskId: z.string().trim().default('').meta({
    title: 'Task ID', description: 'Use the original task ID, or provide a trace ID instead.'
  } satisfies InputSchemaMetaType),
  traceId: z.string().trim().default('').meta({
    title: 'Trace ID', description: 'Use the original trace ID instead of a task ID.'
  } satisfies InputSchemaMetaType)
});
const batchInput = z.object({
  taskIds: z.array(z.string().trim().min(1)).min(1).meta({
    title: 'Task IDs', description: 'Distinct original task IDs. This query does not create videos.'
  } satisfies InputSchemaMetaType)
});
const batchOutput = z.object({
  items: z.array(taskResult).meta({ title: 'Task results' } satisfies OutputSchemaMetaType),
  allSucceeded: z.boolean().meta({ title: 'All videos ready' } satisfies OutputSchemaMetaType)
});

const generateHandler = createToolHandler({
  inputSchema: generateInput, outputSchema: taskResult, secretSchema,
  handler: async (input, ctx) => submitGeneration(generateInput.parse(input), ctx.secrets?.apiKey ?? '')
});
const retrieveHandler = createToolHandler({
  inputSchema: retrieveInput, outputSchema: taskResult, secretSchema,
  handler: async (input, ctx) => {
    const values = retrieveInput.parse(input);
    return retrieveTask(values.taskId, values.traceId, ctx.secrets?.apiKey ?? '');
  }
});
const batchHandler = createToolHandler({
  inputSchema: batchInput, outputSchema: batchOutput, secretSchema,
  handler: async (input, ctx) => retrieveTasks(batchInput.parse(input).taskIds, ctx.secrets?.apiKey ?? '')
});

export default defineToolSet({
  manifest: {
    pluginId: 'acedataDreamina', version: '0.1.2',
    name: { en: 'Ace Data Cloud Dreamina', 'zh-CN': 'Ace Data Cloud Dreamina 视频' },
    description: {
      en: 'Create a lip-synced video from an authorized portrait and audio, then retrieve the original task.',
      'zh-CN': '使用已授权的肖像和音频生成口型视频，并查询原任务。'
    },
    versionDescription: { en: 'Use the Ace Data Cloud Dreamina service icon', 'zh-CN': '使用 Ace Data Cloud Dreamina 服务图标' },
    author: 'Ace Data Cloud', repoUrl: 'https://github.com/AceDataCloud/DreaminaFastGPT',
    tutorialUrl: 'https://github.com/AceDataCloud/DreaminaFastGPT#quick-start',
    tags: ['multimodal'], permission: []
  },
  secretSchema,
  children: [
    { id: 'generate', name: { en: 'Generate video', 'zh-CN': '生成视频' },
      description: { en: 'Submit one Dreamina generation and return its task ID.', 'zh-CN': '提交一次 Dreamina 生成并返回任务 ID。' },
      toolDescription: 'Submit once using authorized media. Check the original task before retrying.', handler: generateHandler },
    { id: 'retrieveTask', name: { en: 'Retrieve task', 'zh-CN': '查询任务' },
      description: { en: 'Read one existing task by task ID or trace ID.', 'zh-CN': '按任务 ID 或 trace ID 查询已有任务。' },
      toolDescription: 'Read an existing task without creating a video.', handler: retrieveHandler },
    { id: 'retrieveTasks', name: { en: 'Retrieve tasks', 'zh-CN': '批量查询任务' },
      description: { en: 'Read several existing tasks by ID.', 'zh-CN': '按 ID 批量查询已有任务。' },
      toolDescription: 'Read existing task IDs only; missing and unfinished results remain separate.', handler: batchHandler }
  ]
});
