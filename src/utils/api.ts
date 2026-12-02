import type {
  CareerPath,
  CareerProject,
  ChatMessage,
  LearningRoadmap,
  SkillGapResult,
  StudentProfile,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const rawText = await res.text();
  let data: (T & { error?: string }) | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T & { error?: string };
    } catch {
      if (!res.ok) {
        throw new Error(`Request failed with status ${res.status}`);
      }
      throw new Error('Server returned an unexpected non-JSON response. Please retry.');
    }
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }

  if (!data) {
    throw new Error('Server returned an empty response. Please retry.');
  }

  return data;
}

export async function discoverCareersApi(
  profile: StudentProfile
): Promise<CareerPath[]> {
  const data = await postJson<{ careers?: CareerPath[] }>(
    '/api/ai/discover-careers',
    { profile }
  );
  if (!Array.isArray(data.careers) || data.careers.length === 0) {
    throw new Error('Gemini returned no career recommendations. Please retry.');
  }
  return data.careers;
}

export async function generateRoadmapApi(params: {
  profile: StudentProfile;
  careerTitle: string;
  missingSkills: string[];
}): Promise<LearningRoadmap> {
  const data = await postJson<{ roadmap?: LearningRoadmap }>(
    '/api/ai/roadmap',
    params
  );
  if (!data.roadmap || !Array.isArray(data.roadmap.weeks) || data.roadmap.weeks.length === 0) {
    throw new Error('Gemini returned an incomplete roadmap. Please retry.');
  }
  return data.roadmap;
}

export async function generateProjectsApi(params: {
  profile: StudentProfile;
  careerTitle: string;
  missingSkills: string[];
}): Promise<CareerProject[]> {
  const data = await postJson<{ projects?: CareerProject[] }>(
    '/api/ai/projects',
    params
  );
  if (!Array.isArray(data.projects) || data.projects.length === 0) {
    throw new Error('Gemini returned no project recommendations. Please retry.');
  }
  return data.projects;
}

export async function sendAgentChatApi(params: {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  messages: ChatMessage[];
  userMessage: string;
}): Promise<string> {
  const data = await postJson<{ reply?: string }>('/api/ai/chat', {
    profile: params.profile,
    activeCareer: params.activeCareer,
    skillGap: params.skillGap,
    messages: params.messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    userMessage: params.userMessage,
  });
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new Error('AI Career Agent returned an empty reply. Please retry.');
  }
  return data.reply;
}
