"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { UserRound } from "lucide-react";
import { Button, Card, Input, NoticeBanner, Textarea } from "@/components/ui";
import { Select } from "@/components/ui/select";
import { getSkills, getMentorProfile, updateMentorProfile, addMentorSkill, removeMentorSkill,
  addMentorCertification, removeMentorCertification, addMentorExperience,
  updateMentorExperience, removeMentorExperience } from "@/services";
import type { MentorProfileResponse, MentorExperienceResponse, SkillResponse } from "@/types/api";
import { MentorWorkspace, allPages, message } from "../MentorWorkspace";

async function loadProfile(profile: MentorProfileResponse) { return profile; }

export function MentorProfileView() {
  return <MentorWorkspace title="Hồ sơ mentor" load={loadProfile} createProfile={<Editor />}>
    {profile => <Editor initial={profile} />}
  </MentorWorkspace>;
}

function Field({label, children}: {label: string; children: ReactNode}) {
  return <label className="block space-y-1.5 text-sm text-[#E3E2E5]"><span>{label}</span>{children}</label>;
}

const grid = "grid gap-4 sm:grid-cols-2";
const title = "text-lg font-semibold text-[#F0F2F5]";
const levels = ["Beginner", "Intermediate", "Advanced", "Expert"];
const date = (value: string) => value ? value + "T00:00:00Z" : null;

function Editor({initial}: {initial?: MentorProfileResponse}) {
  const [profile, setProfile] = useState(initial);
  const [skills, setSkills] = useState<SkillResponse[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [editing, setEditing] = useState<MentorExperienceResponse>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let active = true;
    allPages(getSkills).then(items => {
      if (active) setSkills(items.filter(skill => skill.isActive));
    }).catch(e => { if (active) setCatalogError(message(e)); });
    return () => { active = false; };
  }, []);

  async function save(action: () => Promise<unknown>, done?: () => void) {
    if (busy || stale) return;
    setError("");
    setSuccess("");
    setBusy(true);
    let saved = false;
    try {
      await action();
      saved = true;
      const updated = await getMentorProfile();
      setProfile(updated);
      done?.();
      setSuccess("Đã cập nhật hồ sơ mentor.");
    } catch (e) {
      setStale(saved);
      setError(saved ? "Đã lưu nhưng chưa tải lại được hồ sơ. Vui lòng tải lại trang." : message(e));
    } finally {
      setBusy(false);
    }
  }

  function submit(action: (read: (name: string) => string) => Promise<unknown>, reset = true) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      void save(() => action(name => String(data.get(name) ?? "").trim()), () => {
        if (reset) form.reset();
      });
    };
  }

  function remove(label: string, action: () => Promise<unknown>) {
    if (window.confirm("Xóa " + label + " khỏi hồ sơ?")) void save(action);
  }

  const available = skills.filter(skill => !profile?.skills.some(item => item.skillId === skill.id));
  return <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10">
    <div className="flex flex-wrap items-center gap-3 mb-6">
      <UserRound className="h-5 w-5 text-[#5E6AD2]" />
      <h1 className="text-xl font-bold tracking-tight">Hồ sơ mentor</h1>
      {profile && <span className="text-sm text-[#5E6AD2]">{{Unverified:"Chưa xác minh", Pending:"Đang xét duyệt", Verified:"Đã xác minh"}[profile.verificationStatus]}</span>}
      {profile && <Link className="ml-auto text-sm text-[#5E6AD2]" href={"/mentors/" + profile.id}>Xem hồ sơ công khai</Link>}
    </div>
    <div aria-live="polite" className="sticky top-20 z-10">
      {error && <NoticeBanner variant="error" message={error} />}
      {success && <NoticeBanner variant="success" message={success} />}
    </div>
    <fieldset disabled={busy || stale} className="space-y-5 min-w-0">
      <Card className="p-6 bg-[#14171D]">
        <form className="space-y-4" onSubmit={submit(read => updateMentorProfile({
          headline: read("headline"), bio: read("bio").replace(/[\r\n\t]+/g, " "),
          hourlyRate: Number(read("rate")), currency: read("currency"), timezone: read("timezone"),
          avatarUrl: read("avatar") || null, isAcceptingMentees: !!read("accept"),
        }), false)}>
          <Field label="Tiêu đề chuyên môn"><Input required maxLength={200} name="headline" defaultValue={profile?.headline} /></Field>
          <Field label="Giới thiệu"><Textarea required maxLength={4000} name="bio" defaultValue={profile?.bio} /></Field>
          <div className={grid}>
            <Field label="Mức phí mỗi giờ"><Input type="number" name="rate" min={0} step="0.01" required defaultValue={profile?.hourlyRate} /></Field>
            <Select label="Tiền tệ" name="currency" required defaultValue={profile?.currency ?? "VND"} options={["VND","USD"].map(value => ({value,label:value}))} />
            <Field label="Múi giờ IANA"><Input name="timezone" required maxLength={100} defaultValue={profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone} /></Field>
            <Field label="URL ảnh đại diện"><Input type="url" name="avatar" maxLength={2048} defaultValue={profile?.avatarUrl ?? ""} /></Field>
          </div>
          <label className="block text-sm text-[#E3E2E5]"><input type="checkbox" name="accept" defaultChecked={profile?.isAcceptingMentees} /> Nhận học viên mới</label>
          <Button type="submit">{profile ? "Lưu hồ sơ" : "Tạo hồ sơ"}</Button>
        </form>
      </Card>
      {profile && <>
        <Card className="p-6 space-y-4 bg-[#14171D]">
          <h2 className={title}>Kỹ năng</h2>
          {profile.skills.map(s => <div key={s.id} className="flex justify-between text-sm text-[#E3E2E5]">
            {s.name} · {s.proficiencyLevel} · {s.yearsOfExperience} năm
            <Button variant="destructive" size="sm" onClick={() => remove(s.name, () => removeMentorSkill(s.skillId))}>Xóa</Button>
          </div>)}
          {catalogError ? <NoticeBanner variant="error" message={catalogError} /> : <form className={grid} onSubmit={submit(read => addMentorSkill({
            skillId: read("skill"), proficiencyLevel: read("level"), yearsOfExperience: Number(read("years")),
          }))}>
            <Select label="Kỹ năng" name="skill" defaultValue="" required options={available.map(s => ({value:s.id,label:s.name}))} />
            <Select label="Trình độ" name="level" defaultValue="" required options={levels.map(value => ({value,label:value}))} />
            <Field label="Số năm kinh nghiệm"><Input required type="number" min={0} name="years" /></Field>
            <Button className="self-end" disabled={!available.length}>Thêm kỹ năng</Button>
          </form>}
        </Card>
        <Card className="p-6 space-y-4 bg-[#14171D]">
          <h2 className={title}>Kinh nghiệm làm việc</h2>
          {profile.experiences.map(x => <div className="flex flex-wrap items-center gap-2 text-sm text-[#E3E2E5]" key={x.id}>
            <span className="flex-1">{x.position} · {x.company}</span>
            <Button size="sm" variant="secondary" onClick={() => setEditing(x)}>Sửa</Button>
            <Button size="sm" variant="destructive" onClick={() => remove(x.company, async () => {
              await removeMentorExperience(x.id);
              if (editing?.id === x.id) setEditing(undefined);
            })}>Xóa</Button>
          </div>)}
          <form key={editing?.id ?? "new"} className={grid} onSubmit={submit(async read => {
            const data = {company:read("company"), position:read("position"), startDate:date(read("start"))!,
              endDate:date(read("end")), isCurrent:!read("end"), description:read("description") || null};
            if (editing) await updateMentorExperience(editing.id, data);
            else await addMentorExperience(data);
            setEditing(undefined);
          })}>
            <Field label="Công ty"><Input required maxLength={200} name="company" defaultValue={editing?.company} /></Field>
            <Field label="Vị trí"><Input required maxLength={200} name="position" defaultValue={editing?.position} /></Field>
            <Field label="Ngày bắt đầu"><Input type="date" required name="start" defaultValue={editing?.startDate.slice(0,10)} /></Field>
            <Field label="Ngày kết thúc (để trống nếu còn làm)"><Input type="date" name="end" defaultValue={editing?.endDate?.slice(0,10)} /></Field>
            <Field label="Mô tả"><Input name="description" maxLength={4000} defaultValue={editing?.description ?? ""} /></Field>
            <div className="flex gap-2 self-end">
              <Button>{editing ? "Lưu kinh nghiệm" : "Thêm kinh nghiệm"}</Button>
              {editing && <Button type="button" variant="ghost" onClick={() => setEditing(undefined)}>Hủy</Button>}
            </div>
          </form>
        </Card>
        <Card className="p-6 space-y-4 bg-[#14171D]">
          <h2 className={title}>Chứng chỉ</h2>
          {profile.certifications.map(c => <div key={c.id} className="flex justify-between text-sm text-[#E3E2E5]">
            {c.name} · {c.issuingOrganization}
            <Button size="sm" variant="destructive" onClick={() => remove(c.name, () => removeMentorCertification(c.id))}>Xóa</Button>
          </div>)}
          <form className={grid} onSubmit={submit(read => addMentorCertification({
            name:read("name"), issuingOrganization:read("issuer"), issueDate:date(read("issue"))!,
            expiryDate:date(read("expiry")), credentialId:read("code") || null, credentialUrl:read("url") || undefined,
          }))}>
            <Field label="Chứng chỉ"><Input name="name" maxLength={200} required /></Field>
            <Field label="Nơi cấp"><Input name="issuer" maxLength={200} required /></Field>
            <Field label="Ngày cấp"><Input type="date" name="issue" required /></Field>
            <Field label="Ngày hết hạn"><Input type="date" name="expiry" /></Field>
            <Field label="Mã chứng chỉ"><Input name="code" maxLength={200} /></Field>
            <Field label="Link chứng chỉ"><Input type="url" name="url" maxLength={2048} /></Field>
            <Button>Thêm chứng chỉ</Button>
          </form>
        </Card>
        <div className="flex gap-5 text-sm text-[#5E6AD2]">
          <Link href="/mentor/studio">Quản lý dịch vụ</Link>
          <Link href="/mentor/schedule">Quản lý lịch dạy</Link>
        </div>
      </>}
    </fieldset>
  </div>;
}
