import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to use AI features.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const FALLBACK_MODEL_NAME = 'gemini-3.1-flash-lite';

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  const lower = msg.toLowerCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate-limit')
  );
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  if (err instanceof Error) {
    let msg = err.message || 'Unknown server error';
    if (msg.startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: { code?: number; message?: string } };
        if (parsed.error?.message) {
          msg = parsed.error.message;
        }
      } catch {
        // Keep raw message if not JSON
      }
    }
    if (msg.includes('GEMINI_API_KEY')) {
      return { status: 503, message: msg };
    }
    if (isQuotaError(new Error(msg))) {
      return {
        status: 429,
        message:
          'Daily free-tier Gemini AI quota limit reached. Please wait a moment and try again, or verify your key in Settings > Secrets.',
      };
    }
    if (msg.includes('high demand') || msg.includes('UNAVAILABLE') || msg.includes('503')) {
      return {
        status: 503,
        message:
          'Gemini AI is temporarily experiencing high demand. Please click Retry in a moment.',
      };
    }
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      return {
        status: 401,
        message:
          'Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
      };
    }
    return { status: 500, message: msg };
  }
  return { status: 500, message: 'Unexpected error communicating with Gemini AI.' };
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand')
  );
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientError(err) || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function generateContentWithFallback(
  ai: GoogleGenAI,
  request: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  try {
    return await generateWithRetry(() =>
      ai.models.generateContent({
        ...request,
        model: MODEL_NAME,
      })
    );
  } catch (err) {
    if (isQuotaError(err) || isTransientError(err)) {
      return await generateWithRetry(() =>
        ai.models.generateContent({
          ...request,
          model: FALLBACK_MODEL_NAME,
        })
      );
    }
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // 1. Career Discovery
  app.post('/api/ai/discover-careers', async (req, res) => {
    try {
      const { profile } = req.body as {
        profile?: {
          name?: string;
          educationLevel?: string;
          degree?: string;
          branch?: string;
          year?: string;
          interests?: string[];
          skills?: string[];
          careerGoal?: string;
        };
      };

      if (!profile || !profile.branch || !profile.careerGoal) {
        return res.status(400).json({ error: 'Student profile is incomplete.' });
      }

      const ai = getGeminiClient();

      const prompt = `Analyze this student profile and recommend exactly 3 distinct, realistic career paths tailored for them:
- Student Name: ${profile.name || 'Student'}
- Education: ${profile.educationLevel || 'Undergraduate'} — ${profile.degree || ''} in ${profile.branch} (${profile.year || '1st Year'})
- Interests: ${(profile.interests || []).join(', ') || 'General engineering'}
- Current Skills: ${(profile.skills || []).join(', ') || 'Beginner fundamentals'}
- Career Goal: ${profile.careerGoal}

Keep explanations encouraging, concrete, and realistic for a college student (especially 1st/2nd year engineering students). Include 8-10 specific requiredSkills per career so a skill-gap analyzer can compare them cleanly against the student's current skills.`;

      const response = await generateContentWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are PathPilot AI, an expert university career advisor for engineering and technology students. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              careers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING, description: 'Short URL-friendly slug id' },
                    title: { type: Type.STRING },
                    tagline: { type: Type.STRING },
                    matchReason: {
                      type: Type.STRING,
                      description: 'Why this career fits the student interests, branch, and skills',
                    },
                    dayInTheLife: { type: Type.STRING },
                    entryRoles: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    requiredSkills: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    growthOutlook: { type: Type.STRING },
                    typicalTimeline: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'title',
                    'tagline',
                    'matchReason',
                    'dayInTheLife',
                    'entryRoles',
                    'requiredSkills',
                    'growthOutlook',
                    'typicalTimeline',
                  ],
                },
              },
            },
            required: ['careers'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        careers?: unknown[];
      };
      if (!Array.isArray(parsed.careers) || parsed.careers.length === 0) {
        return res.status(502).json({
          error: 'Gemini returned an empty career recommendation list. Please retry.',
        });
      }

      return res.json({ careers: parsed.careers.slice(0, 3) });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2. Personalized Roadmap
  app.post('/api/ai/roadmap', async (req, res) => {
    try {
      const { profile, careerTitle, missingSkills } = req.body as {
        profile?: {
          degree?: string;
          branch?: string;
          year?: string;
          skills?: string[];
          careerGoal?: string;
        };
        careerTitle?: string;
        missingSkills?: string[];
      };

      if (!profile || !careerTitle) {
        return res
          .status(400)
          .json({ error: 'Profile and target career title are required.' });
      }

      const ai = getGeminiClient();

      const prompt = `Build a practical 12-week learning roadmap for this student:
- Degree / Year: ${profile.degree || ''} ${profile.branch || ''} (${profile.year || 'Undergraduate'})
- Target Career: ${careerTitle}
- Current Skills: ${(profile.skills || []).join(', ')}
- Missing Skills to Acquire: ${(missingSkills || []).join(', ') || 'Core career foundations'}
- Student Goal: ${profile.careerGoal || ''}

For each of the 12 weeks (weekNumber 1 through 12), provide:
- weekNumber (1 to 12)
- title (short, specific week title)
- focusOutcome (concise weekly goal in 1 sentence)
- topics (3 short study topics)
- dailyTasks (3 achievable daily tasks taking 30-90 minutes each, suitable alongside college classes).`;

      const response = await generateContentWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are PathPilot AI, an academic and career mentor. Generate all 12 weeks with concise strings (under 14 words each) and return strictly valid JSON.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              careerTitle: { type: Type.STRING },
              overview: { type: Type.STRING },
              estimatedWeeks: { type: Type.INTEGER },
              weeks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    weekNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    focusOutcome: { type: Type.STRING },
                    topics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    dailyTasks: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          dayLabel: { type: Type.STRING },
                          task: { type: Type.STRING },
                          durationMinutes: { type: Type.INTEGER },
                        },
                        required: ['id', 'dayLabel', 'task', 'durationMinutes'],
                      },
                    },
                  },
                  required: [
                    'weekNumber',
                    'title',
                    'focusOutcome',
                    'topics',
                    'dailyTasks',
                  ],
                },
              },
            },
            required: ['careerTitle', 'overview', 'estimatedWeeks', 'weeks'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        careerTitle?: string;
        overview?: string;
        estimatedWeeks?: number;
        weeks?: unknown[];
      };

      if (!Array.isArray(parsed.weeks) || parsed.weeks.length === 0) {
        return res
          .status(502)
          .json({ error: 'Gemini returned an empty roadmap. Please try again.' });
      }

      return res.json({
        roadmap: {
          ...parsed,
          estimatedWeeks: parsed.weeks.length,
          generatedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. Project Builder
  app.post('/api/ai/projects', async (req, res) => {
    try {
      const { profile, careerTitle, missingSkills } = req.body as {
        profile?: {
          branch?: string;
          year?: string;
          skills?: string[];
          careerGoal?: string;
        };
        careerTitle?: string;
        missingSkills?: string[];
      };

      if (!profile || !careerTitle) {
        return res
          .status(400)
          .json({ error: 'Profile and target career title are required.' });
      }

      const ai = getGeminiClient();

      const prompt = `Suggest exactly 5 practical portfolio projects (2 Beginner, 2 Intermediate, 1 Advanced) for this student:
- Student: ${profile.branch || 'Engineering'} (${profile.year || 'Undergraduate'})
- Target Career: ${careerTitle}
- Current Skills: ${(profile.skills || []).join(', ')}
- Skills to Practice: ${(missingSkills || []).join(', ')}
- Career Goal: ${profile.careerGoal || ''}

Each project must be concrete, buildable by a student, and list specific deliverables and skills applied.`;

      const response = await generateContentWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are PathPilot AI, helping college students build high-signal portfolio projects for internships. Return strictly valid JSON with exactly 5 projects: 2 Beginner, 2 Intermediate, and 1 Advanced.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    level: {
                      type: Type.STRING,
                      description: 'Must be Beginner, Intermediate, or Advanced',
                    },
                    summary: { type: Type.STRING },
                    skillsApplied: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    deliverables: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    estimatedHours: { type: Type.INTEGER },
                    whyItMatters: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'title',
                    'level',
                    'summary',
                    'skillsApplied',
                    'deliverables',
                    'estimatedHours',
                    'whyItMatters',
                  ],
                },
              },
            },
            required: ['projects'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        projects?: unknown[];
      };

      if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
        return res
          .status(502)
          .json({ error: 'Gemini returned no projects. Please retry.' });
      }

      return res.json({ projects: parsed.projects.slice(0, 5) });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. AI Career Agent Chat
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { profile, activeCareer, skillGap, messages, userMessage } = req.body as {
        profile?: {
          name?: string;
          educationLevel?: string;
          degree?: string;
          branch?: string;
          year?: string;
          interests?: string[];
          skills?: string[];
          careerGoal?: string;
        };
        activeCareer?: { title?: string; requiredSkills?: string[] } | null;
        skillGap?: {
          completedSkills?: string[];
          missingSkills?: string[];
          readinessPercent?: number;
        } | null;
        messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
        userMessage?: string;
      };

      if (!userMessage || !userMessage.trim()) {
        return res.status(400).json({ error: 'Message cannot be empty.' });
      }

      const ai = getGeminiClient();

      const systemInstruction = `You are PathPilot AI Career Agent, a warm, practical, honest career mentor for college students.
You know this student's saved profile:
- Name: ${profile?.name || 'Student'}
- Education: ${profile?.educationLevel || ''} ${profile?.degree || ''} in ${profile?.branch || ''} (${profile?.year || ''})
- Interests: ${(profile?.interests || []).join(', ') || 'Not specified'}
- Current Skills: ${(profile?.skills || []).join(', ') || 'None listed yet'}
- Career Goal: ${profile?.careerGoal || 'Exploring options'}
- Selected Target Career: ${activeCareer?.title || 'Not selected yet'}
- Skill Readiness: ${skillGap ? `${skillGap.readinessPercent ?? 0}% (Completed: ${(skillGap.completedSkills || []).join(', ') || 'None'}; Missing: ${(skillGap.missingSkills || []).join(', ') || 'None'})` : 'Not calculated yet'}

Guidelines:
1. Reference the student's actual year, branch, skills, and target career directly.
2. Give concrete, bite-sized next steps a busy college student can execute this week.
3. Be encouraging without empty hype. Use short paragraphs and crisp bullet points.`;

      const historyText = (messages || [])
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'Student' : 'PathPilot AI'}: ${m.content}`)
        .join('\n\n');

      const fullPrompt = historyText
        ? `Previous conversation:\n${historyText}\n\nStudent's new question: ${userMessage}`
        : userMessage;

      const response = await generateContentWithFallback(ai, {
        contents: fullPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        return res
          .status(502)
          .json({ error: 'Gemini returned an empty response. Please try again.' });
      }

      return res.json({ reply });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PathPilot AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PathPilot AI server:', err);
  process.exit(1);
});
