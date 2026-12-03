import { Router, Request, Response } from 'express';
import { config } from '../config/env';

export const aiRoutes = Router();
const router = aiRoutes;

interface GeminiPart {
  text?: string;
}

interface GeminiCandidate {
  content?: {
    parts?: GeminiPart[];
  };
}

interface GeminiGenerateContentResponse {
  candidates?: GeminiCandidate[];
}

interface HttpError extends Error {
  statusCode?: number;
}

interface SummarizeTaskItem {
  id?: number;
  title?: string;
  status?: string;
  priority?: string;
  dueDate?: string | null;
  isDisabled?: boolean;
  assignee?: string;
}

/**
 * Extracts plain text from a Gemini generateContent response payload.
 */
function extractGeminiText(data: GeminiGenerateContentResponse): string {
  const candidates = data?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return '';
  }
  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return '';
  }
  return parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .replace(/^```(?:text|markdown)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

/**
 * Calls the Gemini REST API using server-side environment variables.
 */
async function callGemini(prompt: string): Promise<string> {
  const apiKey = config.gemini?.apiKey?.trim();
  if (!apiKey) {
    const err: HttpError = new Error(
      'GEMINI_API_KEY is not configured in backend .env'
    );
    err.statusCode = 500;
    throw err;
  }

  const model = (config.gemini?.model || 'gemini-3.5-flash-lite').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    const err: HttpError = new Error(
      `Gemini API error (${response.status}) for model "${model}": ${
        errorBody || response.statusText
      }`
    );
    err.statusCode =
      response.status >= 400 && response.status < 600 ? response.status : 502;
    throw err;
  }

  const data = (await response.json()) as GeminiGenerateContentResponse;
  return extractGeminiText(data);
}

/**
 * POST /api/ai/summarize
 * Body: { tasks?: SummarizeTaskItem[], isAdmin?: boolean }
 */
router.post('/summarize', async (req: Request, res: Response) => {
  try {
    const rawTasks = Array.isArray(req.body?.tasks) ? req.body.tasks : [];
    const tasks: SummarizeTaskItem[] = rawTasks.slice(0, 40);
    const isAdmin = Boolean(req.body?.isAdmin);

    if (tasks.length === 0) {
      return res.json({
        summary: 'There are no tasks in the current view to summarize.',
      });
    }

    const prompt = [
      'You are a concise task management assistant for TaskFlow.',
      isAdmin
        ? 'Summarize the following visible team/admin tasks in one short paragraph (3-4 sentences).'
        : 'Summarize the following personal tasks in one short paragraph (3-4 sentences).',
      'Mention pending vs. completed counts, key task titles/priorities/due dates or assignees when relevant, and the immediate next focus.',
      'Return plain text only without markdown bullet points or code fences.',
      '',
      `Tasks JSON: ${JSON.stringify(tasks)}`,
    ].join('\n');

    const summary = await callGemini(prompt);
    return res.json({ summary });
  } catch (err) {
    const httpErr = err as HttpError;
    console.error('[AI Summarize Error]:', httpErr?.message || err);
    return res.status(httpErr.statusCode || 500).json({
      message: httpErr.message || 'Failed to summarize tasks with AI.',
    });
  }
});

/**
 * POST /api/ai/polish-description
 * Body: { title?: string, description?: string, priority?: 'low' | 'medium' | 'high' }
 */
router.post('/polish-description', async (req: Request, res: Response) => {
  try {
    const title =
      typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : '';
    const priority =
      typeof req.body?.priority === 'string' ? req.body.priority.trim() : 'medium';

    if (!title && !description) {
      return res.status(400).json({
        message: 'Provide a task title or description to polish.',
      });
    }

    const prompt = [
      'You are a task writing assistant for TaskFlow.',
      'Rewrite and polish the task description into 1-2 clear, actionable, professional sentences.',
      'Keep the original intent intact without inventing unsupported technical details.',
      'Return only the polished description text without quotes or prefixes.',
      '',
      `Task Title: ${title || '(none)'}`,
      `Priority: ${priority}`,
      `Draft Description: ${
        description || '(empty — write a clear description from the title)'
      }`,
    ].join('\n');

    const polishedDescription = await callGemini(prompt);
    return res.json({ polishedDescription });
  } catch (err) {
    const httpErr = err as HttpError;
    console.error('[AI Polish Error]:', httpErr?.message || err);
    return res.status(httpErr.statusCode || 500).json({
      message: httpErr.message || 'Failed to polish task description with AI.',
    });
  }
});

export default aiRoutes;