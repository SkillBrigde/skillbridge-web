export interface ConversationResponse {
  id: string;
  participantId: string;
  lastMessagePreview: string | null;
  lastMessageAtUtc: string | null;
  unreadCount: number;
}

export interface MessageResponse {
  id: string;
  conversationId: string;
  senderId: string;
  sequence: number;
  content: string;
  type: "Text";
  isEdited: boolean;
  isDeleted: boolean;
  editedAtUtc: string | null;
  createdAtUtc: string;
}

export interface CursorPagedMessages {
  items: MessageResponse[];
  nextCursor: string | null;
}
