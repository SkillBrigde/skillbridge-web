import { http } from "@/lib/http-auth-client";
import type { ConversationResponse, CursorPagedMessages, MessageResponse, PagedResult } from "@/types/api";

const base = "/api/v1/messaging";
const conversations = base + "/conversations";
const messages = (id: string) => conversations + "/" + id + "/messages";

export function listConversations(params: {page:number; pageSize:number}) {
  return http.get<PagedResult<ConversationResponse>>(conversations, {params});
}

export function openConversation(targetUserId: string) {
  return http.post<ConversationResponse>(conversations, {targetUserId});
}

export function getMessages(id: string, cursor?: string) {
  return http.get<CursorPagedMessages>(messages(id), {params:{cursor,pageSize:30}});
}

export function sendMessage(id: string, content: string) {
  return http.post<MessageResponse>(messages(id), {content,type:"Text"});
}

export function editMessage(id: string, messageId: string, content: string) {
  return http.put<MessageResponse>(messages(id) + "/" + messageId, {content});
}

export function deleteMessage(id: string, messageId: string) {
  return http.delete<void>(messages(id) + "/" + messageId);
}

export function markConversationRead(id: string, messageId: string) {
  return http.post<void>(conversations + "/" + id + "/read", {messageId});
}

export function unreadCount() {
  return http.get<{count:number}>(base + "/unread-count");
}
