"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Banknote, Clock, ShieldCheck, Wallet } from "lucide-react";
import { Button, Input, Modal, NoticeBanner } from "@/components/ui";
import { StatCard } from "@/components/ui/stat-card";
import { RequireRole } from "@/components/auth/require-role";
import { useSession } from "@/lib/store";
import { allPages, message } from "@/lib/api-results";
import { getWallet, getWalletTransactions, getPayouts, requestWithdraw } from "@/services";
import type { WalletResponse, WalletTransactionResponse } from "@/types/api";
import { amount } from "@/features/booking/orders";
import { WalletTransactionTable } from "../components/WalletTransactionTable";

export function WalletDashboardView({mentor = false}: {mentor?: boolean}) {
  const {user} = useSession();
  return <RequireRole role={mentor ? "mentor" : "mentee"} title={mentor ? "Ví doanh thu mentor" : "Ví cá nhân"}>
    {user && <WalletContent key={user.id} mentor={mentor} />}
  </RequireRole>;
}

function WalletContent({mentor}: {mentor:boolean}) {
  const [wallet,setWallet] = useState<WalletResponse>();
  const [rows,setRows] = useState<WalletTransactionResponse[]>([]);
  const [payouts,setPayouts] = useState<number>();
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [refresh,setRefresh] = useState(0);
  const [show,setShow] = useState(false);
  const [busy,setBusy] = useState(false);
  const [page,setPage] = useState(1);
  const [filter,setFilter] = useState("all");
  const [formError,setFormError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([getWallet(), allPages(getWalletTransactions), mentor ? getPayouts({page:1,pageSize:1}) : null])
      .then(([data,items,requests]) => {
        if (!active) return;
        setWallet(data);
        setRows(items);
        setPayouts(requests?.totalCount);
      }).catch(e => { if (active) setError(message(e)); });
    return () => {active=false;};
  },[mentor,refresh]);

  if (error) return <div className="sb-page-state">
    <NoticeBanner variant="error" message={error} />
    <Button onClick={() => {setError("");setWallet(undefined);setRefresh(n=>n+1);}}>Thử lại</Button>
  </div>;
  if (!wallet) return <div className="sb-page-state">Đang tải ví…</div>;
  const locked = wallet.disbursementLocked !== false || wallet.availableBalance <= 0;
  const entries = rows.filter(row => filter === "all" || row.type === filter);

  async function withdraw(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mentor || locked || busy || !wallet) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setFormError("");
    try {
      await requestWithdraw({
        amount:Number(data.get("amount")), bankCode:String(data.get("bank")).trim(),
        accountNumber:String(data.get("account")).trim(), accountName:String(data.get("name")).trim(),
      });
      setShow(false);
      setNotice("Đã gửi yêu cầu rút tiền.");
      setWallet(undefined);
      setRefresh(n=>n+1);
    } catch(e) {setFormError(message(e));}
    finally {setBusy(false);}
  }

  return <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{mentor ? "Ví Doanh Thu & Thù Lao Mentor" : "Ví Cá Nhân & Lịch Sử Ký Quỹ"}</h1>
        <p className="text-xs text-[#9BA1B0] mt-1">Số dư và lịch sử giao dịch của tài khoản</p>
      </div>
      {mentor ? <Button disabled={locked} onClick={() => setShow(true)}><Banknote size={16}/> Rút thù lao</Button> :
        <Link className="sb-button sb-button-small" href="/bookings">Xem đơn đặt lịch</Link>}
    </div>
    {notice && <NoticeBanner variant="success" message={notice} />}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
      <StatCard label="Số dư ví khả dụng" value={amount(wallet.availableBalance,wallet.currency)} icon={<Wallet size={16}/>} variant="emerald" />
      <StatCard label="Tiền đang ký quỹ" value={amount(wallet.heldBalance,wallet.currency)} icon={<ShieldCheck size={16}/>} variant="amber" />
      <StatCard label={mentor ? "Yêu cầu rút tiền" : "Số dư ví"} value={mentor ? payouts : amount(wallet.balance,wallet.currency)} icon={<Clock size={16}/>} />
    </div>
    {mentor && <div className="flex items-center gap-3 p-4 rounded-xl bg-[#14171D] border border-white/[0.08] mb-8">
      <Banknote className="text-[#27C98F]" />
      <div className="flex-1 text-sm text-[#F0F2F5]">
        Rút thù lao về tài khoản ngân hàng
        <p className="text-xs text-[#9BA1B0]">{wallet.disbursementLocked ? "Hệ thống đang khóa giải ngân và rút tiền." :
          locked ? "Chưa có số dư khả dụng." : "Kiểm tra thông tin ngân hàng trước khi gửi."}</p>
      </div>
      <Button size="sm" disabled={locked} onClick={() => setShow(true)}>Rút tiền</Button>
    </div>}
    <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
      <h2 className="text-sm font-semibold">Sổ Cái Giao Dịch ({entries.length})</h2>
      <div className="flex gap-2">
        {["all",...new Set(rows.map(row=>row.type))].map(type =>
          <Button size="sm" key={type} variant={type===filter ? "primary" : "secondary"} onClick={() => {setFilter(type);setPage(1);}}>
            {type==="all" ? "Tất cả" : type==="GatewayEscrowHold" ? "Ký quỹ" : type}
          </Button>)}
      </div>
    </div>
    <WalletTransactionTable entries={entries.slice((page-1)*10,page*10)} currency={wallet.currency} />
    {entries.length>10 && <div className="mt-4 flex gap-3 justify-center">
      <Button disabled={page===1} onClick={() => setPage(page-1)}>Trang trước</Button>
      <Button disabled={page*10>=entries.length} onClick={() => setPage(page+1)}>Trang sau</Button>
    </div>}
    {show && !locked && <Modal isOpen onClose={() => {if (!busy) setShow(false);}} title="Rút thù lao về tài khoản ngân hàng">
      <form onSubmit={withdraw} className="space-y-3">
        <Input type="number" required min={1} max={Math.min(wallet.availableBalance,1000000000)} name="amount" placeholder="Số tiền" />
        <Input required name="bank" pattern="[a-zA-Z0-9]{1,20}" placeholder="Mã ngân hàng" />
        <Input required name="account" pattern="[0-9]{6,34}" placeholder="Số tài khoản" />
        <Input required name="name" maxLength={100} placeholder="Tên chủ tài khoản" />
        {formError && <NoticeBanner variant="error" message={formError} />}
        <Button disabled={busy}>Xác nhận yêu cầu rút tiền</Button>
      </form>
    </Modal>}
  </div>;
}

export default WalletDashboardView;
