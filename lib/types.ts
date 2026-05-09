export type Mood = "chill" | "hungry" | "eran-disses";

export interface MessageImage {
  prompt: string;
  refUsed: boolean;
  status: "pending" | "ready" | "error";
  url?: string;
  generationId?: string;
  error?: string;
}

export interface MessageVoice {
  url: string;
  duration: number;
}

export interface ReplyTo {
  id: string;
  authorName: string;
  snippet: string;
}

export interface Message {
  id: string;
  ts: number;
  author?: { id: string; name: string };
  role: "user" | "bot" | "system";
  text?: string;
  image?: MessageImage;
  voice?: MessageVoice;
  replyTo?: ReplyTo;
  reactions?: Record<string, string[]>;
  deleted?: boolean;
  mood?: Mood;
}

export interface RoomGetResponse {
  messages: Message[];
  daily: { used: number; limit: number; remaining: number };
  presence: Record<string, { firstSeen?: number; lastReturn?: number }>;
  truncated?: boolean;
  _errors?: string[];
}
