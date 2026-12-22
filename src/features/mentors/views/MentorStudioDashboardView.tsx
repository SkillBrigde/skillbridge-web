"use client";

import { useState } from "react";
import {
  Badge,
  Button,
  Input, Textarea,
  NoticeBanner,
} from "@/components/ui";
import { Select } from "@/components/ui/select";
import { Package, Plus, X } from "lucide-react";
import { ApiError } from "@/lib/http-auth-client";
import { getMyServices, createMentorService, updateMentorService, deleteMentorService } from "@/services";
import type { MentorServiceResponse } from "@/types/api";
import { arrange, draft, payload, tiers, type Draft } from "../studio";
import { MentorWorkspace, allPages, message } from "../MentorWorkspace";

const loadServices = () => allPages(getMyServices);

export function MentorStudioDashboardView() {
  return <MentorWorkspace title="Studio Gói Dịch Vụ" load={loadServices}>
    {items => <MentorStudioDashboardContent initial={items} />}
  </MentorWorkspace>;
}

function MentorStudioDashboardContent({initial}: {initial: MentorServiceResponse[]}) {
  const [services, setServices] = useState(() => arrange(initial));
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  function updateService(index: number, changes: Partial<Draft>) {
    setSuccessMsg("");
    setServices(rows => rows.map((s, i) => i === index ? {...s, ...changes, dirty:true} : s));
  }

  async function handleSave() {
    setErrorMsg("");
    setSuccessMsg("");
    setSaving(true);
    let count = 0;
    try {
      const changes = services.flatMap((s,index) => s.dirty ? [{index, original:s.original, data:payload(s)}] : []);
      for (const {index, original, data} of changes) {
        const saved = original ? await updateMentorService(original.id, original.version, data) : await createMentorService(data);
        setServices(rows => rows.map((row, i) => i === index ? draft(saved.serviceType, saved) : row));
        count++;
      }
      setSuccessMsg("Đã lưu " + count + " gói dịch vụ.");
    } catch (error) {
      setErrorMsg((count ? "Đã lưu " + count + " gói. " : "") + (error instanceof ApiError && error.status === 412
        ? "Gói đã thay đổi ở nơi khác. Hãy tải lại trang để xem phiên bản mới." : message(error)));
    } finally { setSaving(false); }
  }

  async function remove(index: number) {
    const row = services[index];
    if (!window.confirm(row.original ? "Xóa gói " + row.original.title + "?" : "Bỏ các nội dung đang nhập?")) return;
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      if (row.original) await deleteMentorService(row.original.id, row.original.version);
      setServices(rows => rows.filter((_, i) => i !== index).some(s => s.serviceType === row.serviceType)
        ? rows.filter((_, i) => i !== index)
        : rows.map((s, i) => i === index ? draft(row.serviceType) : s));
      setSuccessMsg(row.original ? "Đã xóa gói dịch vụ." : "Đã bỏ bản nháp.");
    } catch (err) { setErrorMsg(message(err)); }
    finally { setSaving(false); }
  }

  return (
    <fieldset disabled={saving} className="min-w-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        {/* ── Header ── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <Package className="h-5 w-5 text-[#5E6AD2]" />
              <h1 className="text-xl font-bold text-[var(--sb-ink)] tracking-tight">
                Studio Đóng Gói Dịch Vụ
              </h1>
            </div>
            <p className="text-sm text-[#9BA1B0]">
              Thiết lập nội dung và cam kết đầu ra. Bật Công khai để học viên thấy gói dịch vụ.
            </p>
          </div>

          <Button variant="primary" disabled={saving || !services.some(s => s.dirty)} onClick={handleSave}>
            Lưu Thay Đổi Gói
          </Button>
        </div>

        {errorMsg && <div className="mb-6"><NoticeBanner variant="error" message={errorMsg} /></div>}
        {successMsg && (
          <div className="mb-6">
            <NoticeBanner variant="success" message={successMsg} />
          </div>
        )}

        {/* ── 3 Service Editor Columns ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-10">
          {services.map((service, idx) => (
            <div
              key={service.original?.id ?? idx}
              className={`rounded-xl border p-5 flex flex-col justify-between ${
                service.isActive
                  ? "bg-[#14171D] border-[#5E6AD2]/40 ring-1 ring-[#5E6AD2]/20"
                  : "bg-[#14171D] border-white/[0.08]"
              }`}
            >
              <div>
                {/* Tier label */}
                <div className="flex items-center justify-between mb-4">
                  <Badge variant={service.isActive ? "brand" : "neutral"}>
                    Tier {tiers.findIndex(t => t.type === service.serviceType) + 1} • {tiers.find(t => t.type === service.serviceType)?.name}
                  </Badge>
                  <label className="text-xs text-[#9BA1B0]"><input type="checkbox" checked={service.isActive} onChange={e => updateService(idx,{isActive:e.target.checked})} /> Công khai</label>
                </div>

                {/* Package name */}
                <div className="mb-4">
                  <label className="block text-xs text-[#9BA1B0] mb-1 font-medium">
                    Tên gói dịch vụ
                  </label>
                  <Input
                    maxLength={200} value={service.title}
                    onChange={(e) => updateService(idx, { title: e.target.value })}
                  />
                </div>

                <div className="mb-4 space-y-3 text-xs text-[#9BA1B0]">
                  <label className="block">Mô tả
                    <Textarea maxLength={4000} value={service.description} onChange={e => updateService(idx,{description:e.target.value})} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label>Phút mỗi buổi<Input type="number" min={15} max={240} value={service.durationMinutes || ""} onChange={e => updateService(idx,{durationMinutes:Number(e.target.value)})} /></label>
                    <label>Số buổi<Input type="number" min={1} max={52} value={service.totalSessions || ""} onChange={e => updateService(idx,{totalSessions:Number(e.target.value)})} /></label>
                  </div>
                  <Select label="Tiền tệ" options={["VND","USD"].map(value => ({value,label:value}))} value={service.currency} onChange={currency => updateService(idx,{currency})} />
                </div>

                {/* Price */}
                <div className="mb-4">
                  <label className="block text-xs text-[#9BA1B0] mb-1 font-medium">
                    Giá dịch vụ ({service.currency})
                  </label>
                  <Input
                    type="number"
                    value={service.price || ""}
                    onChange={(e) =>
                      updateService(idx, { price: Number(e.target.value) })
                    }
                    className="font-mono"
                  />
                  <span className="text-[11px] text-[#27C98F] font-mono mt-1 block">
                    Hiển thị: {new Intl.NumberFormat("vi-VN",{style:"currency",currency:service.currency}).format(service.price)}
                  </span>
                </div>

                {/* Deliverables list */}
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs text-[#9BA1B0] font-medium">
                      Cam kết đầu ra ({service.deliverables.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => updateService(idx,{deliverables:[...service.deliverables,""]})}
                      className="text-xs text-[#5E6AD2] hover:text-[#BDC2FF] flex items-center gap-1 transition-colors"
                    >
                      <Plus className="h-3 w-3" /> Thêm cam kết
                    </button>
                  </div>

                  <div className="space-y-2">
                    {service.deliverables.map((del, dIdx) => (
                      <div key={dIdx} className="flex items-center gap-1.5">
                        <Input
                          value={del}
                          onChange={(e) => updateService(idx,{deliverables:service.deliverables.map((d,i) => i === dIdx ? e.target.value : d)})}
                          className="text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => updateService(idx,{deliverables:service.deliverables.filter((_,i) => i !== dIdx)})}
                          className="p-1.5 text-[#5D6474] hover:text-[#FF5C5C] transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom preview */}
              <div className="pt-4 border-t border-white/[0.06] text-xs text-[#5D6474]">
                <Button size="sm" variant="ghost" onClick={() => setServices(rows => [...rows,draft(service.serviceType)])}>Thêm gói cùng loại</Button>
                <Button size="sm" variant="destructive" onClick={() => remove(idx)}>{service.original ? "Xóa gói" : "Bỏ nháp"}</Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </fieldset>
  );
}

export { MentorStudioDashboardView as default };
