'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { API_URL, apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';

interface Room {
  id: string;
  title: string;
  topic: string;
  format: string;
  status: string;
  settings: Record<string, unknown>;
}

interface Agent {
  id: string;
  name: string;
  speaker: string;
  provider: 'openai' | 'gemini' | 'xai';
  model: string;
  rolePrompt: string;
  speakingOrder: number;
}

interface Message {
  id: string;
  speaker: string;
  content: string;
  createdAt: string;
  meta?: {
    tokensInput?: number;
    tokensOutput?: number;
    latencyMs?: number;
    provider?: string;
    model?: string;
    turnIndex?: number;
  };
}

const formats = [
  { value: 'oxford', label: 'Oxford' },
  { value: 'free', label: 'Free Debate' },
  { value: 'qa', label: 'Q&A' }
];

const providers = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'xai', label: 'xAI Grok' }
];

export default function RoomClient({ roomId }: { roomId: string }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streaming, setStreaming] = useState<Record<string, string>>({});
  const [agentState, setAgentState] = useState<Record<string, string>>({});
  const [agentDrafts, setAgentDrafts] = useState<Record<string, Partial<Agent>>>({});
  const [settings, setSettings] = useState({
    format: 'oxford',
    maxTurns: 12,
    temperature: 0.7,
    maxTokens: 700,
    wordLimit: 220,
    enableStreaming: true,
    enableLlmModerator: false,
    moderatorModel: 'gpt-4o-mini'
  });

  const loadRoom = async () => {
    try {
      const data = await apiFetch<Room>(`/rooms/${roomId}`);
      setRoom(data);
      setAgents((data as Room & { agents: Agent[] }).agents ?? []);
      const roomSettings = (data.settings ?? {}) as Record<string, unknown>;
      setSettings((prev) => ({
        ...prev,
        format: (roomSettings.format as string) ?? data.format,
        maxTurns: (roomSettings.maxTurns as number) ?? prev.maxTurns,
        temperature: (roomSettings.temperature as number) ?? prev.temperature,
        maxTokens: (roomSettings.maxTokens as number) ?? prev.maxTokens,
        wordLimit: (roomSettings.wordLimit as number) ?? prev.wordLimit,
        enableStreaming: (roomSettings.enableStreaming as boolean) ?? prev.enableStreaming,
        enableLlmModerator:
          (roomSettings.enableLlmModerator as boolean) ?? prev.enableLlmModerator,
        moderatorModel: (roomSettings.moderatorModel as string) ?? prev.moderatorModel
      }));
    } catch (error) {
      toast.error('Failed to load room');
    }
  };

  const loadMessages = async () => {
    try {
      const data = await apiFetch<Message[]>(`/rooms/${roomId}/messages`);
      setMessages(data);
    } catch (error) {
      toast.error('Failed to load messages');
    }
  };

  useEffect(() => {
    loadRoom();
    loadMessages();
  }, [roomId]);

  useEffect(() => {
    const source = new EventSource(`${API_URL}/rooms/${roomId}/events`);

    const handleChunk = (event: MessageEvent) => {
      const data = JSON.parse(event.data) as { speaker: string; delta: string };
      setStreaming((prev) => ({
        ...prev,
        [data.speaker]: `${prev[data.speaker] ?? ''}${data.delta}`
      }));
      setAgentState((prev) => ({ ...prev, [data.speaker]: 'thinking' }));
    };

    const handleFinal = (event: MessageEvent) => {
      const data = JSON.parse(event.data) as { message: Message };
      setMessages((prev) => [...prev, data.message]);
      setStreaming((prev) => ({ ...prev, [data.message.speaker]: '' }));
      setAgentState((prev) => ({ ...prev, [data.message.speaker]: 'idle' }));
    };

    const handleStatus = (event: MessageEvent) => {
      const data = JSON.parse(event.data) as { roomStatus?: string; speaker?: string; state?: string };
      if (data.roomStatus) {
        setRoom((prev) => (prev ? { ...prev, status: data.roomStatus } : prev));
      }
      if (data.speaker && data.state) {
        setAgentState((prev) => ({ ...prev, [data.speaker]: data.state }));
      }
    };

    const handleError = (event: Event) => {
      if ('data' in event && typeof (event as MessageEvent).data === 'string') {
        const data = JSON.parse((event as MessageEvent).data) as { message: string; provider?: string };
        toast.error(data.provider ? `${data.message} (${data.provider})` : data.message ?? 'Room error');
      }
    };

    source.addEventListener('message_chunk', handleChunk as EventListener);
    source.addEventListener('message_final', handleFinal as EventListener);
    source.addEventListener('status', handleStatus as EventListener);
    source.addEventListener('error', handleError as EventListener);

    return () => {
      source.close();
    };
  }, [roomId]);

  const handleAction = async (action: 'start' | 'pause' | 'resume' | 'step' | 'stop') => {
    try {
      const payload = action === 'pause' || action === 'stop' || action === 'resume' ? {} : { settings };
      await apiFetch(`/rooms/${roomId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    } catch (error) {
      toast.error('Action failed. Check provider keys and limits.');
    }
  };

  const updateAgent = async (agentId: string, updates: Partial<Agent>) => {
    try {
      const updated = await apiFetch<Agent>(`/rooms/${roomId}/agents/${agentId}`, {
        method: 'POST',
        body: JSON.stringify({
          provider: updates.provider,
          model: updates.model,
          rolePrompt: updates.rolePrompt
        })
      });
      setAgents((prev) => prev.map((agent) => (agent.id === updated.id ? updated : agent)));
      setAgentDrafts((prev) => ({ ...prev, [agentId]: {} }));
    } catch (error) {
      toast.error('Failed to update agent');
    }
  };

  const downloadExport = async (format: 'md' | 'json' | 'pdf') => {
    try {
      const res = await fetch(`${API_URL}/rooms/${roomId}/export?format=${format}`);
      if (!res.ok) {
        throw new Error('Export failed');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${room?.title ?? 'room'}.${format}`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      toast.error('Export failed');
    }
  };

  const sortedAgents = useMemo(() => {
    return [...agents].sort((a, b) => a.speakingOrder - b.speakingOrder);
  }, [agents]);

  if (!room) {
    return <p>Loading room...</p>;
  }

  return (
    <div className="grid gap-6">
      <Card className="glass-panel p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-3xl">{room.title}</h2>
            <p className="text-[#6b6b72]">{room.topic}</p>
            <div className="mt-3 flex gap-2">
              <Badge>{room.format}</Badge>
              <Badge variant="outline">{room.status}</Badge>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => handleAction('start')}>Start</Button>
            <Button variant="secondary" onClick={() => handleAction('pause')}>
              Pause
            </Button>
            <Button variant="outline" onClick={() => handleAction('resume')}>
              Resume
            </Button>
            <Button variant="outline" onClick={() => handleAction('step')}>
              Step
            </Button>
            <Button variant="ghost" onClick={() => handleAction('stop')}>
              Stop
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card className="glass-panel p-6">
            <h3 className="text-xl mb-4">Transcript</h3>
            <div className="space-y-4">
              {messages.map((message) => (
                <div key={message.id} className="rounded-2xl bg-white/80 p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="badge-agent text-sm text-ink">
                      <span className="h-2 w-2 rounded-full bg-clay" />
                      {message.speaker}
                    </span>
                    <span className="text-xs text-[#6b6b72]">
                      {new Date(message.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {message.content}
                  </p>
                  {message.meta && (
                    <div className="mt-3 text-xs text-[#6b6b72]">
                      {message.meta.provider} | {message.meta.model} | {message.meta.latencyMs}ms |
                      {` `}
                      in {message.meta.tokensInput ?? 0} / out {message.meta.tokensOutput ?? 0}
                      {message.meta.turnIndex !== undefined &&
                        ` | turn ${message.meta.turnIndex + 1}`}
                    </div>
                  )}
                </div>
              ))}
              {Object.entries(streaming)
                .filter(([, value]) => value)
                .map(([speaker, value]) => (
                  <div key={speaker} className="rounded-2xl border border-dashed border-ink/20 p-4">
                    <div className="text-xs uppercase tracking-[0.3em] text-[#6b6b72]">
                      {speaker} typing
                    </div>
                    <p className="mt-3 text-sm text-ink whitespace-pre-wrap">{value}</p>
                  </div>
                ))}
            </div>
          </Card>

          <Card className="glass-panel p-6">
            <h3 className="text-xl mb-4">Export</h3>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => downloadExport('md')}>
                Export Markdown
              </Button>
              <Button variant="outline" onClick={() => downloadExport('json')}>
                Export JSON
              </Button>
              <Button variant="outline" onClick={() => downloadExport('pdf')}>
                Export PDF
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="glass-panel p-6">
            <h3 className="text-xl mb-4">Controls</h3>
            <div className="grid gap-4">
              <Select value={settings.format} onValueChange={(value) => setSettings({ ...settings, format: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Format" />
                </SelectTrigger>
                <SelectContent>
                  {formats.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="grid gap-2">
                <label className="text-xs uppercase tracking-[0.2em] text-[#6b6b72]">Max turns</label>
                <Input
                  type="number"
                  value={settings.maxTurns}
                  onChange={(event) =>
                    setSettings({ ...settings, maxTurns: Number(event.target.value) })
                  }
                />
              </div>
              <div className="grid gap-2">
                <label className="text-xs uppercase tracking-[0.2em] text-[#6b6b72]">Temperature</label>
                <Input
                  type="number"
                  step="0.1"
                  value={settings.temperature}
                  onChange={(event) =>
                    setSettings({ ...settings, temperature: Number(event.target.value) })
                  }
                />
              </div>
              <div className="grid gap-2">
                <label className="text-xs uppercase tracking-[0.2em] text-[#6b6b72]">Max tokens</label>
                <Input
                  type="number"
                  value={settings.maxTokens}
                  onChange={(event) =>
                    setSettings({ ...settings, maxTokens: Number(event.target.value) })
                  }
                />
              </div>
              <div className="grid gap-2">
                <label className="text-xs uppercase tracking-[0.2em] text-[#6b6b72]">Word limit</label>
                <Input
                  type="number"
                  value={settings.wordLimit}
                  onChange={(event) =>
                    setSettings({ ...settings, wordLimit: Number(event.target.value) })
                  }
                />
              </div>
              <label className="flex items-center gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={settings.enableStreaming}
                  onChange={(event) =>
                    setSettings({ ...settings, enableStreaming: event.target.checked })
                  }
                />
                Enable streaming
              </label>
              <label className="flex items-center gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={settings.enableLlmModerator}
                  onChange={(event) =>
                    setSettings({ ...settings, enableLlmModerator: event.target.checked })
                  }
                />
                Enable LLM moderator
              </label>
              {settings.enableLlmModerator && (
                <div className="grid gap-2">
                  <label className="text-xs uppercase tracking-[0.2em] text-[#6b6b72]">
                    Moderator model
                  </label>
                  <Input
                    value={settings.moderatorModel}
                    onChange={(event) =>
                      setSettings({ ...settings, moderatorModel: event.target.value })
                    }
                  />
                </div>
              )}
            </div>
          </Card>

          <Card className="glass-panel p-6">
            <h3 className="text-xl mb-4">Agents</h3>
            <div className="space-y-4">
              {sortedAgents.map((agent) => {
                const draft = agentDrafts[agent.id] ?? {};
                const providerValue = (draft.provider ?? agent.provider) as Agent['provider'];
                const modelValue = draft.model ?? agent.model;
                const promptValue = draft.rolePrompt ?? agent.rolePrompt;
                return (
                <div key={agent.id} className="rounded-2xl border border-ink/10 bg-white/80 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-lg font-semibold">{agent.name}</div>
                      <div className="text-xs uppercase tracking-[0.2em] text-[#6b6b72]">
                        {agentState[agent.speaker] ?? 'idle'}
                      </div>
                    </div>
                    <Badge variant="outline">{agent.provider}</Badge>
                  </div>
                  <div className="mt-4 grid gap-3">
                    <Select
                      value={providerValue}
                      onValueChange={(value) =>
                        setAgentDrafts((prev) => ({
                          ...prev,
                          [agent.id]: { ...prev[agent.id], provider: value as Agent['provider'] }
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Provider" />
                      </SelectTrigger>
                      <SelectContent>
                        {providers.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      value={modelValue}
                      onChange={(event) =>
                        setAgentDrafts((prev) => ({
                          ...prev,
                          [agent.id]: { ...prev[agent.id], model: event.target.value }
                        }))
                      }
                    />
                    <Textarea
                      value={promptValue}
                      onChange={(event) =>
                        setAgentDrafts((prev) => ({
                          ...prev,
                          [agent.id]: { ...prev[agent.id], rolePrompt: event.target.value }
                        }))
                      }
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => updateAgent(agent.id, agentDrafts[agent.id] ?? {})}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setAgentDrafts((prev) => ({ ...prev, [agent.id]: {} }))
                        }
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                </div>
              );})}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
