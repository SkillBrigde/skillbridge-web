/**
 * Profiles Module DTOs — `/api/v1/profiles`
 *
 * Maps to .NET `SkillBridge.Modules.Profiles` response shapes.
 */

/* ------------------------------------------------------------------ */
/*  Mentor Profile                                                    */
/* ------------------------------------------------------------------ */

export interface MentorProfileResponse {
  id: string;
  fullName?: string;
  avatarUrl?: string | null;
  headline: string;
  bio: string;
  hourlyRate: number;
  currency: string;
  timezone: string;
  ratingAverage: number;
  totalReviews: number;
  totalSessions: number;
  verificationStatus: "Unverified" | "Pending" | "Verified";
  isAcceptingMentees: boolean;
  skills: MentorSkillResponse[];
  experiences: MentorExperienceResponse[];
  certifications: MentorCertificationResponse[];
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export type PublicMentorProfileResponse = MentorProfileResponse;

export interface MentorSkillResponse {
  id: string;
  skillId: string;
  name: string;
  proficiencyLevel: string;
  yearsOfExperience: number;
}

export interface MentorExperienceResponse {
  id: string;
  position: string;
  company: string;
  startDate: string;
  endDate?: string | null;
  description?: string | null;
  isCurrent: boolean;
}

export interface MentorCertificationResponse {
  id: string;
  name: string;
  issuingOrganization: string;
  issueDate: string;
  expiryDate?: string | null;
  credentialId?: string | null;
  credentialUrl?: string | null;
}

export interface PublicMentorListItem {
  id: string;
  fullName?: string;
  headline: string;
  hourlyRate: number;
  currency: string;
  ratingAverage: number;
  totalReviews: number;
  verificationStatus: string;
  avatarUrl?: string | null;
  skills?: MentorSkillResponse[];
}

/* ------------------------------------------------------------------ */
/*  Mentee Profile                                                    */
/* ------------------------------------------------------------------ */

export interface MenteeProfileResponse {
  id: string;
  careerGoal: string;
  currentLevel: string;
  timezone: string;
  budgetMin: number;
  budgetMax: number;
  currency: string;
  avatarUrl?: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

/* ------------------------------------------------------------------ */
/*  Requests                                                          */
/* ------------------------------------------------------------------ */

export interface UpdateMentorProfileRequest {
  headline: string;
  bio: string;
  hourlyRate: number;
  currency: string;
  timezone: string;
  isAcceptingMentees: boolean;
  avatarUrl?: string | null;
}

export interface UpdateMenteeProfileRequest {
  careerGoal: string;
  currentLevel: string;
  timezone: string;
  budgetMin: number;
  budgetMax: number;
  currency: string;
  avatarUrl?: string | null;
}

export interface AddMentorSkillRequest {
  yearsOfExperience: number;
  skillId: string;
  proficiencyLevel: string;
}

export type AddMentorExperienceRequest = Omit<MentorExperienceResponse, "id">;
export type UpdateMentorExperienceRequest = AddMentorExperienceRequest;

export type AddMentorCertificationRequest = Omit<MentorCertificationResponse, "id">;

export interface UpdateMentorVerificationRequest {
  verificationStatus: MentorProfileResponse["verificationStatus"];
}
