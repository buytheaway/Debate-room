'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Room {
  id: string;
  title: string;
  topic: string;
  format: string;
  status: string;
  createdAt: string;
}

const formats = [
  { value: 'oxford', label: 'Oxford' },
  { value: 'free', label: 'Free Debate' },
  { value: 'qa', label: 'Q&A' }
];

export default function RoomsClient() {
  const router = useRouter();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [format, setFormat] = useState('oxford');
  const [loading, setLoading] = useState(false);

  const loadRooms = async () => {
    try {
      const data = await apiFetch<Room[]>('/rooms');
      setRooms(data);
    } catch (error) {
      toast.error('Failed to load rooms');
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const handleCreate = async () => {
    if (!title || !topic) {
      toast.error('Title and topic are required');
      return;
    }
    setLoading(true);
    try {
      const room = await apiFetch<Room>('/rooms', {
        method: 'POST',
        body: JSON.stringify({ title, topic, format })
      });
      setTitle('');
      setTopic('');
      setFormat('oxford');
      router.push(`/rooms/${room.id}`);
    } catch (error) {
      toast.error('Failed to create room');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (roomId: string) => {
    try {
      await apiFetch(`/rooms/${roomId}`, { method: 'DELETE' });
      await loadRooms();
    } catch (error) {
      toast.error('Failed to delete room');
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
      <Card className="glass-panel p-6">
        <h2 className="text-2xl mb-4">Create a room</h2>
        <div className="grid gap-4">
          <Input
            placeholder="Room title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Textarea
            placeholder="Debate topic"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
          />
          <Select value={format} onValueChange={setFormat}>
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
          <Button onClick={handleCreate} disabled={loading}>
            {loading ? 'Creating...' : 'Create room'}
          </Button>
        </div>
      </Card>

      <Card className="glass-panel p-6">
        <h2 className="text-2xl mb-4">Rooms</h2>
        <div className="grid gap-4">
          {rooms.length === 0 && (
            <p className="text-sm text-[#6b6b72]">No rooms yet. Create the first debate.</p>
          )}
          {rooms.map((room) => (
            <div
              key={room.id}
              className="flex items-center justify-between gap-4 rounded-xl border border-white/60 bg-white/70 p-4"
            >
              <div className="space-y-2">
                <h3 className="text-lg font-semibold">{room.title}</h3>
                <p className="text-sm text-[#6b6b72]">{room.topic}</p>
                <div className="flex gap-2">
                  <Badge>{room.format}</Badge>
                  <Badge variant="outline">{room.status}</Badge>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button variant="secondary" onClick={() => router.push(`/rooms/${room.id}`)}>
                  Open
                </Button>
                <Button variant="ghost" onClick={() => handleDelete(room.id)}>
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
