"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { RequireRole } from "@/components/auth/require-role";
import { Button, NoticeBanner } from "@/components/ui";
import { useSession } from "@/lib/store";
import { ApiError } from "@/lib/http-auth-client";
import { getMentorProfile } from "@/services";
import type { MentorProfileResponse } from "@/types/api";

import { message } from "@/lib/api-results";
export { message, allPages } from "@/lib/api-results";

type Props<T> = {
  title: string;
  load: (profile: MentorProfileResponse) => Promise<T>;
  children: (data: T, profile: MentorProfileResponse) => ReactNode;
  createProfile?: ReactNode;
};

export function MentorWorkspace<T>(props: Props<T>) {
  const { user } = useSession();
  return <RequireRole role="mentor" title={props.title}>
    <WorkspaceData key={user?.id} {...props} />
  </RequireRole>;
}

function WorkspaceData<T>({ load, children, createProfile }: Props<T>) {
  const [result, setResult] = useState<{profile: MentorProfileResponse; data: T} | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    async function fetchData() {
      const profile = await getMentorProfile().catch(error => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      });
      if (!active) return;
      if (!profile) return setMissing(true);
      const data = await load(profile);
      if (active) setResult({ profile, data });
    }
    fetchData().catch(error => { if (active) setError(message(error)); });
    return () => { active = false; };
  }, [load, retry]);

  if (missing) return createProfile ?? <div className="sb-page-state">
    <p>Hãy tạo hồ sơ mentor trước khi thiết lập dịch vụ và lịch dạy.</p>
    <Link href="/mentor/profile" className="sb-button">Tạo hồ sơ mentor</Link>
  </div>;
  if (error) return <div className="sb-page-state">
    <NoticeBanner variant="error" message={error} />
    <Button onClick={() => { setError(""); setRetry(n => n + 1); }}>Thử lại</Button>
  </div>;
  return result ? children(result.data, result.profile) : <div className="sb-page-state" role="status">Đang tải dữ liệu mentor…</div>;
}
