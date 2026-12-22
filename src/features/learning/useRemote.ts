"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { message } from "@/lib/api-results";

// Ignore results from older reads when a mutation or a new selection triggers a refresh.
export function useRemote<T>(read: () => Promise<T>, interval = 0) {
  const [data,setData] = useState<T>();
  const [error,setError] = useState("");
  const [operationError,setOperationError] = useState("");
  const [busy,setBusy] = useState(false);
  const revision = useRef({value:0});
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    const current = ++revision.current.value;
    try {
      const result = await read();
      if (current === revision.current.value) {
        setData(result);
        setError("");
      }
    } catch(e) {
      if (current === revision.current.value) setError(message(e));
    }
  },[read]);

  useEffect(() => {
    const counter = revision.current;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      if (!pending.current && (!document.hidden || !interval)) await refresh();
      if (interval && active) timer = setTimeout(tick, interval);
    }
    function visible() {
      if (interval && !document.hidden && !pending.current) void refresh();
    }
    void tick();
    document.addEventListener("visibilitychange",visible);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",visible);
      counter.value++;
    };
  },[interval,refresh]);

  async function run(operation: () => Promise<unknown>, done?: () => void) {
    if (pending.current) return;
    pending.current = true;
    revision.current.value++;
    setBusy(true);
    setOperationError("");
    setError("");
    try {
      await operation();
      done?.();
      await refresh();
    } catch(e) { setOperationError(message(e)); }
    finally { pending.current = false; setBusy(false); }
  }

  const retry = useCallback(() => { setOperationError(""); return refresh(); },[refresh]);
  return {data,error:operationError || error,busy,refresh:retry,run};
}
