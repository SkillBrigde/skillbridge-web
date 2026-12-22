/**
 * Learning Module DTOs — `/api/v1/learning/sessions`
 *
 * Maps to .NET `SkillBridge.Modules.Learning` response shapes.
 */

/* ------------------------------------------------------------------ */
/*  Session                                                           */
/* ------------------------------------------------------------------ */

export type LearningSessionStatus =
  | "Scheduled"
  | "InProgress"
  | "Completed"
  | "Cancelled";

export interface LearningSessionResponse {
  id: string;
  bookingId: string;
  bookingSessionId: string;
  sessionNumber: number;
  mentorId: string;
  menteeId: string;
  status: LearningSessionStatus;
  roomUrl: string | null;
  scheduledStartUtc: string;
  scheduledEndUtc: string;
  actualStartUtc: string | null;
  actualEndUtc: string | null;
}

/* ------------------------------------------------------------------ */
/*  Notes                                                             */
/* ------------------------------------------------------------------ */

export interface SessionNoteResponse {
  id: string;
  authorId: string;
  content: string;
  isPrivate: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface NoteRequest {
  content: string;
  isPrivate: boolean;
}

/* ------------------------------------------------------------------ */
/*  Materials                                                         */
/* ------------------------------------------------------------------ */

export interface SessionMaterialResponse {
  id: string;
  uploadedBy: string;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  sha256: string;
  downloadUrl: string;
  createdAtUtc: string;
}

/* ------------------------------------------------------------------ */
/*  Action Items                                                      */
/* ------------------------------------------------------------------ */

export interface ActionItemRequest {
  assignedTo: string;
  title: string;
  description: string;
  dueDate: string | null;
}

export interface ActionItemResponse extends ActionItemRequest {
  id: string;
  isCompleted: boolean;
  completedAtUtc: string | null;
}

export interface ActionCompletionRequest {
  isCompleted: boolean;
}

/* ------------------------------------------------------------------ */
/*  Start Session                                                     */
/* ------------------------------------------------------------------ */

export interface StartSessionRequest {
  roomUrl: string;
}
