import { EventEmitter } from 'events';

export type RoomEventType = 'message_chunk' | 'message_final' | 'status' | 'error';

export interface RoomEvent {
  type: RoomEventType;
  data: Record<string, unknown>;
}

const emitter = new EventEmitter();

export function emitRoomEvent(roomId: string, event: RoomEvent): void {
  emitter.emit(roomId, event);
}

export function subscribeRoom(roomId: string, handler: (event: RoomEvent) => void): () => void {
  emitter.on(roomId, handler);
  return () => emitter.off(roomId, handler);
}
