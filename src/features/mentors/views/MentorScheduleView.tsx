"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Badge, Button, Card, Input, NoticeBanner } from "@/components/ui";
import { Accordion } from "@/components/ui/accordion";
import { Select } from "@/components/ui/select";
import { Calendar, Clock, Plus, ExternalLink, MessageSquare } from "lucide-react";
import { useNow } from "@/lib/store";
import { relativeFuture, WEEKDAYS } from "@/lib/domain";
import { ApiError } from "@/lib/http-auth-client";
import { getSchedulingSettings, updateSchedulingSettings, getAvailabilityRules,
  createAvailabilityRule, updateAvailabilityRule, deleteAvailabilityRule,
  getTimeOffs, addTimeOff, removeTimeOff, listBookings } from "@/services";
import type { MentorProfileResponse, UpdateSettingsRequest, AvailabilityRuleResponse } from "@/types/api";
import { MentorWorkspace, allPages, message } from "../MentorWorkspace";
import { planRules, upcoming, type WindowDraft } from "../schedule";

async function loadSchedule(profile: MentorProfileResponse) {
  const [settings, rules, daysOff, bookings] = await Promise.all([
    getSchedulingSettings().catch(error => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
    allPages(getAvailabilityRules), allPages(getTimeOffs),
    allPages(listBookings).then(items => ({items,error:""})).catch(e => ({items:[],error:message(e)})),
  ]);
  return {settings, rules, daysOff, bookings, profile};
}

function choices(numbers: number[], current: number, unit: string) {
  return Array.from(new Set([...numbers,current])).sort((a,b) => a-b)
    .map(n => ({value:String(n), label:n + " " + unit}));
}

export function MentorScheduleView() {
  return <MentorWorkspace title="Lịch dạy và khung giờ" load={loadSchedule}>
    {initial => <MentorScheduleContent initial={initial} />}
  </MentorWorkspace>;
}

function MentorScheduleContent({initial}: {initial: Awaited<ReturnType<typeof loadSchedule>>}) {
  const router = useRouter();
  const now = useNow("minute");
  const upcomingBookings = upcoming(initial.bookings.items, initial.profile.id, now);
  const [original, setOriginal] = useState(initial.rules);
  const [rules, setRules] = useState<WindowDraft[]>(initial.rules);
  const [settings,setSettings] = useState<UpdateSettingsRequest>(() => ({
    sessionDurationMinutes: initial.settings?.sessionDurationMinutes ?? 60,
    bufferTimeMinutes: initial.settings?.bufferTimeMinutes ?? 15,
    leadTimeHours: initial.settings?.leadTimeHours ?? 24,
    maxDaysInAdvance: initial.settings?.maxDaysInAdvance ?? 30,
    timezone: initial.settings?.timezone ?? initial.profile.timezone,
  }));
  const [savedSettings,setSavedSettings] = useState(initial.settings ? settings : null);
  const timeZone = savedSettings?.timezone ?? "UTC";
  const sessionTime = new Intl.DateTimeFormat("vi-VN", { timeZone, dateStyle:"short", timeStyle:"short" });
  const [daysOff, setDaysOff] = useState(initial.daysOff);
  const [error,setError] = useState("");
  const [savedMsg,setSavedMsg] = useState("");
  const [busy,setBusy] = useState(false);
  const [stale,setStale] = useState(false);

  function addWindow(dayOfWeek:number) {
    setRules(rows => [...rows,{dayOfWeek,startTime:"",endTime:"",isActive:true}]);
  }

  function toggleDay(day:number) {
    const rows = rules.filter(r => r.dayOfWeek === day);
    if (!rows.length) return addWindow(day);
    const enable = !rows.some(r => r.isActive);
    setRules(rules.map(r => r.dayOfWeek === day ? {...r,isActive:enable} : r));
  }

  function patch(index:number, data:Partial<WindowDraft>) {
    setRules(rows => rows.map((row,i) => i === index ? {...row,...data} : row));
  }

  async function run(action: () => Promise<void>, success: string) {
    if (busy || stale) return;
    setBusy(true);
    setError("");
    setSavedMsg("");
    try {
      await action();
      setSavedMsg(success);
    } catch(e) { setError(message(e)); }
    finally { setBusy(false); }
  }

  function handleSaveAvailability() {
    void run(async () => {
      const steps = planRules(original,rules);
      if (!settings.timezone.trim() || !settings.maxDaysInAdvance || settings.leadTimeHours > settings.maxDaysInAdvance * 24)
        throw new Error("Kiểm tra múi giờ và số ngày cho phép đặt trước.");
      let completed = 0;
      try {
        if (JSON.stringify(settings) !== JSON.stringify(savedSettings)) {
          await updateSchedulingSettings(settings);
          setSavedSettings(settings);
          completed++;
        }
        for (const step of steps) {
          if (step.kind === "delete") await deleteAvailabilityRule(step.id);
          else if (step.kind === "update") await updateAvailabilityRule(step.id, step.data);
          else await createAvailabilityRule(step.data);
          completed++;
        }
        const latest = await allPages<AvailabilityRuleResponse>(getAvailabilityRules);
        setOriginal(latest);
        setRules(latest);
      } catch (e) {
        if (!completed) throw e;
        setStale(true);
        throw new Error("Đã ghi " + completed + " thay đổi. Hãy tải lại lịch trước khi tiếp tục. " + message(e));
      }
    }, "Đã lưu cấu hình lịch dạy.");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {error && <div className="sticky top-20 z-10" role="alert"><NoticeBanner variant="error" message={error} /></div>}
      {stale && <Button onClick={() => window.location.reload()}>Tải lại lịch</Button>}
      <fieldset className="min-w-0" disabled={busy || stale} onChange={() => setSavedMsg("")}>
        <section className="mb-14">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-1">
            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-[#5E6AD2]" />
              <h1 className="text-xl font-bold text-[var(--sb-ink)] tracking-tight">
                Quản Lý Lịch Trống &amp; Quy Tắc Lặp Tuần
              </h1>
            </div>
            <Button variant="primary" onClick={handleSaveAvailability}>
              Lưu Cấu Hình Lịch
            </Button>
          </div>
          <p className="text-sm text-[#9BA1B0] mb-6">
            Cấu hình lịch trống mỗi tuần. Hệ thống cập nhật khung giờ theo quy tắc và thời hạn đặt trước đã lưu.
          </p>

          {savedMsg && (
            <div className="mb-6">
              <NoticeBanner variant="success" message={savedMsg} />
            </div>
          )}

          {/* Top Settings Bar */}
          <div className="flex flex-wrap gap-4 mb-6 p-4 rounded-xl bg-[#14171D] border border-white/[0.08]">
            <Select label="Thời lượng mặc định" options={choices(Array.from({length:16},(_,i) => (i+1)*15),settings.sessionDurationMinutes,"phút")}
              value={String(settings.sessionDurationMinutes)} onChange={v => setSettings({...settings,sessionDurationMinutes:Number(v)})} className="flex-1 min-w-[160px]" />
            <Select label="Buffer giữa các buổi" options={choices(Array.from({length:25},(_,i) => i*5),settings.bufferTimeMinutes,"phút")}
              value={String(settings.bufferTimeMinutes)} onChange={v => setSettings({...settings,bufferTimeMinutes:Number(v)})} className="flex-1 min-w-[160px]" />
            <label className="text-sm text-[#E3E2E5] flex-1 min-w-[140px]">Đặt trước tối thiểu (giờ)
              <Input type="number" min={0} max={720} value={settings.leadTimeHours} onChange={e => setSettings({...settings,leadTimeHours:Number(e.target.value)})} />
            </label>
            <label className="text-sm text-[#E3E2E5] flex-1 min-w-[140px]">Đặt trước tối đa (ngày)
              <Input type="number" min={1} max={365} value={settings.maxDaysInAdvance || ""} onChange={e => setSettings({...settings,maxDaysInAdvance:Number(e.target.value)})} />
            </label>
            <label className="text-sm text-[#E3E2E5] flex-1 min-w-[180px]">Múi giờ IANA
              <Input maxLength={100} value={settings.timezone} onChange={e => setSettings({...settings,timezone:e.target.value})} />
            </label>
          </div>

          {/* Weekly Matrix */}
          <div className="space-y-2">
            {WEEKDAYS.map((day) => {
              const isEnabled = rules.some(r => r.dayOfWeek === day.dow && r.isActive);
              return (
                <div
                  key={day.id}
                  className={`flex flex-wrap items-center gap-4 rounded-xl border p-3.5 transition-colors ${
                    isEnabled
                      ? "bg-[#14171D] border-white/[0.08]"
                      : "bg-[#0D0E10] border-white/[0.04] opacity-60"
                  }`}
                >
                  {/* Toggle */}
                  <button
                    type="button"
                    aria-pressed={isEnabled} aria-label={day.label}
                    onClick={() => toggleDay(day.dow)}
                    className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer flex-shrink-0 ${
                      isEnabled ? "bg-[#27C98F]" : "bg-[#1F2022]"
                    }`}
                  >
                    <div
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                        isEnabled ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>

                  <span className="text-sm font-medium text-[#F0F2F5] w-24">
                    {day.label}
                  </span>

                  <div className="flex items-center gap-2 flex-1 flex-wrap">
                    {rules.map((row,i) => row.dayOfWeek !== day.dow ? null : (
                      <div key={row.id ?? i} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#252944] px-3 py-1.5 text-xs text-white [color-scheme:dark]">
                        <input aria-label={"Bật khoảng giờ " + day.label} type="checkbox" checked={row.isActive} onChange={e => patch(i,{isActive:e.target.checked})} />
                        <input aria-label={"Bắt đầu " + day.label} type="time" step={1} value={row.startTime} onChange={e => patch(i,{startTime:e.target.value})} />
                        –
                        <input aria-label={"Kết thúc " + day.label} type="time" step={1} value={row.endTime} onChange={e => patch(i,{endTime:e.target.value})} />
                        <button type="button" aria-label={"Xóa khoảng giờ " + day.label} onClick={() => setRules(rows => rows.filter((_,j) => i !== j))}>×</button>
                      </div>
                    ))}
                    {isEnabled ? <button type="button" onClick={() => addWindow(day.dow)} className="text-xs text-[#BDC2FF] flex items-center gap-1">
                      <Plus className="h-3 w-3" /> Thêm khoảng giờ
                    </button> : <span className="text-xs text-[#9BA1B0]">Không hoạt động</span>}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 rounded-xl bg-[#14171D] border border-white/[0.08] p-4 space-y-3">
            <h2 className="font-semibold text-[#F0F2F5]">Ngày nghỉ</h2>
            {daysOff.map(item => <div key={item.id} className="flex gap-3 items-center text-sm text-[#E3E2E5]">
              <span className="flex-1">{item.startDate} – {item.endDate} {item.reason}</span>
              <Button size="sm" variant="destructive" onClick={() => {
                if (window.confirm("Xóa khoảng nghỉ này?")) void run(async () => {
                  await removeTimeOff(item.id);
                  setDaysOff(list => list.filter(day => day.id !== item.id));
                }, "Đã xóa ngày nghỉ.");
              }}>Xóa</Button>
            </div>)}
            {savedSettings ? <form className="flex items-end flex-wrap gap-3 text-sm text-[#E3E2E5] [color-scheme:dark]" onSubmit={event => {
              event.preventDefault();
              const form = event.currentTarget;
              const values = new FormData(form);
              const startDate = String(values.get("start"));
              const endDate = String(values.get("end"));
              void run(async () => {
                if (endDate < startDate) throw new Error("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
                const created = await addTimeOff({startDate,endDate,reason:String(values.get("reason")).trim() || undefined});
                setDaysOff(items => [...items,created]);
                form.reset();
              }, "Đã thêm ngày nghỉ.");
            }}>
              <label>Từ ngày<Input required type="date" name="start" /></label>
              <label>Đến ngày<Input required type="date" name="end" /></label>
              <label className="flex-1 min-w-[150px]">Lý do<Input name="reason" maxLength={1000} /></label>
              <Button>Thêm ngày nghỉ</Button>
            </form> : <p className="text-sm text-[#9BA1B0]">Lưu cấu hình lịch trước khi thêm ngày nghỉ.</p>}
          </div>
        </section>
      </fieldset>

        {/* ═══════════════════════════════════════════════ */}
        {/* SECTION 2: Upcoming Teaching Sessions          */}
        {/* ═══════════════════════════════════════════════ */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <Clock className="h-5 w-5 text-[#27C98F]" />
            <h2 className="text-lg font-semibold text-[var(--sb-ink)] tracking-tight">
              Lịch Dạy Sắp Tới ({timeZone})
            </h2>
            <Badge variant="brand">
              {upcomingBookings.length} buổi học
            </Badge>
          </div>

          <div className="space-y-4">
            {initial.bookings.error ? <NoticeBanner variant="error" message={initial.bookings.error} /> : upcomingBookings.length === 0 ? (
              <Card className="p-8 text-center text-xs text-[#9BA1B0]">
                Chưa có buổi học nào được đặt trong thời gian tới.
              </Card>
            ) : (
              upcomingBookings.map((b) => {
                const timeText = sessionTime.formatRange(b.startMs, b.endMs);
                const countdown = b.startMs ? relativeFuture(b.startMs, now) : "";

                return (
                  <Card key={b.sessionId} className="p-5">
                    {/* Time + Countdown */}
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <Badge variant="escrow" dot pulse>
                          {timeText}
                        </Badge>
                        {countdown && (
                          <span className="text-xs text-[#F5A623] font-mono">
                            ({countdown})
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-[#27C98F] font-bold">
                        Tổng gói {b.amount}
                      </span>
                    </div>

                    {/* Mentee + Package */}
                    <div className="flex items-center gap-3 mb-3">
                      <Avatar alt={b.code} size="sm" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#F0F2F5]">
                            {b.code}
                          </span>
                          <Badge variant="brand">{b.status === "Confirmed" ? "Đã xác nhận" : "Chờ xác nhận"}</Badge>
                        </div>
                        <p className="text-xs text-[#9BA1B0]">{b.serviceName} ({b.durationLabel})</p>
                      </div>
                    </div>

                    {/* Intake Preview Accordion */}
                    {b.intake && (
                      <Accordion
                        items={[
                          {
                            id: `intake-${b.id}`,
                            trigger: "Xem trước câu trả lời Khảo sát Intake của Mentee",
                            content: (
                              <div className="space-y-3 text-sm">
                                <div>
                                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#5D6474]">
                                    Vấn đề kỹ thuật
                                  </span>
                                  <p className="text-[#E3E2E5] mt-0.5 text-xs">
                                    {b.intake.coreIssue}
                                  </p>
                                </div>
                                {b.intake.links.map(link => (
                                  <div key={link}>
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#5D6474]">
                                      Link đính kèm
                                    </span>
                                    <a
                                      href={link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1 text-[#5E6AD2] hover:text-[#BDC2FF] text-xs mt-0.5"
                                    >
                                      {link}
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  </div>
                                ))}
                                <div>
                                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#5D6474]">
                                    Kỳ vọng kết quả
                                  </span>
                                  <p className="text-[#E3E2E5] mt-0.5 text-xs">
                                    {b.intake.expectation}
                                  </p>
                                </div>
                              </div>
                            ),
                          },
                        ]}
                        className="mb-4"
                      />
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button size="sm" onClick={() => router.push("/bookings/" + b.id)}>
                        {b.status === "AwaitingMentor" ? "Xem và xác nhận đơn" : "Chi tiết / Đổi lịch"}
                      </Button>
                      {b.status === "Confirmed" && <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => router.push(`/mentor/sessions/${b.id}?session=${b.sessionId}`)}
                      >
                        Vào Phòng Học Trực Tuyến
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push(`/mentor/sessions/${b.id}?session=${b.sessionId}&tab=chat`)}
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Nhắn Tin Với Mentee
                      </Button>
                      </>}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </section>
    </div>
  );
}
