"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import {
  Activity, CalendarDays, Check, Clock3, Dumbbell, Flame, LogOut, Plus, Scale,
  ShieldCheck, Sparkles, Trash2, X, Pencil, Copy, LayoutDashboard, FileUp, Download, Upload, Eye, EyeOff,
} from "lucide-react";
import { apiRequest, authenticate, clearSession, getSession, signOutFromServer } from "@/lib/api";
import type { SessionUser } from "@/lib/api";
import { formatDate, localDateKey } from "@/lib/date";

type Workout = { id: string; dateKey: string; title: string; exercises: string; durationMinutes: number; notes: string };
type WorkoutImportDraft = { dateKey: string; title: string; exercises: string; durationMinutes: string; notes: string; targetId: string };
type WeightEntry = { id: string; dateKey: string; weightKg: number; note: string };
type Tab = "overview" | "workouts" | "weight";
const blankWorkout = () => ({ dateKey: localDateKey(), title: "", exercises: "", durationMinutes: "60", notes: "" });
const blankWeight = () => ({ dateKey: localDateKey(), weightKg: "", note: "" });
const workoutImportPrompt = `Turn my workout notes into JSON for FORM Gym Tracker. Return only valid JSON with no markdown or extra text, using exactly this shape:
{
  "workouts": [
    {
      "dateKey": "YYYY-MM-DD",
      "title": "Workout name",
      "exercises": "Exercise — sets × reps @ weight (one exercise per line)",
      "durationMinutes": 60,
      "notes": ""
    }
  ]
}
Use a real calendar date in YYYY-MM-DD format, a whole-number duration from 0 to 1440, and text for exercises and notes. Do not invent dates, weights, reps, or other workout details; ask me if a required date or workout name is missing. Include "id" only when I provide the exact id of an existing workout that I want to update. Otherwise omit "id" to create a new workout.`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseWorkoutImport(source: string, existing: Workout[]): WorkoutImportDraft[] {
  if (source.length > 500_000) throw new Error("JSON file is too large (maximum 500 KB).");
  const parsed: unknown = JSON.parse(source);
  const records = Array.isArray(parsed) ? parsed : isRecord(parsed) ? parsed.workouts : undefined;
  if (!Array.isArray(records) || records.length < 1 || records.length > 100) {
    throw new Error('JSON must contain between 1 and 100 workouts, either as an array or under "workouts".');
  }

  return records.map((value, index) => {
    if (!isRecord(value)) throw new Error(`Workout ${index + 1} must be a JSON object.`);
    const dateKey = value.dateKey;
    if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      throw new Error(`Workout ${index + 1} needs a dateKey in YYYY-MM-DD format.`);
    }
    const [year, month, day] = dateKey.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new Error(`Workout ${index + 1} has an invalid calendar date.`);
    }
    if (typeof value.title !== "string" || !value.title.trim() || value.title.length > 100) {
      throw new Error(`Workout ${index + 1} needs a name of 1–100 characters.`);
    }
    const exercises = value.exercises ?? "";
    const notes = value.notes ?? "";
    const duration = value.durationMinutes ?? 0;
    if (typeof exercises !== "string" || exercises.length > 12000) {
      throw new Error(`Workout ${index + 1} exercises must be text no longer than 12,000 characters.`);
    }
    if (typeof notes !== "string" || notes.length > 3000) {
      throw new Error(`Workout ${index + 1} notes must be text no longer than 3,000 characters.`);
    }
    if (typeof duration !== "number" || !Number.isInteger(duration) || duration < 0 || duration > 1440) {
      throw new Error(`Workout ${index + 1} duration must be a whole number from 0 to 1440.`);
    }
    let targetId = "";
    if (value.id !== undefined && value.id !== "") {
      if (typeof value.id !== "string" || !existing.some((workout) => workout.id === value.id)) {
        throw new Error(`Workout ${index + 1} has an id that is not in your workout log.`);
      }
      targetId = value.id;
    }
    return { dateKey, title: value.title.trim(), exercises, durationMinutes: String(duration), notes, targetId };
  });
}

function AuthScreen() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState("");
  const [password, setPassword] = useState(""); const [error, setError] = useState("");
  const [busy, setBusy] = useState(false); const [showPassword, setShowPassword] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await authenticate(mode, { email: email.trim(), password, displayName: name.trim() }); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell">
    <div className="auth-visual"><div className="brand"><span className="brand-mark"><Dumbbell size={19}/></span> FORM<span className="brand-dot">.</span></div>
      <div className="auth-promise"><span className="eyebrow">YOUR TRAINING, IN FOCUS</span><h1>Make every<br/><em>rep count.</em></h1><p>Your training history, progress and consistency — all in one place.</p>
      <div className="auth-stat-row"><div><strong>01</strong><small>Show up</small></div><div><strong>02</strong><small>Log it</small></div><div><strong>03</strong><small>Level up</small></div></div></div>
      <div className="auth-bottom">BUILT FOR THE LONG GAME <span>✳</span></div></div>
    <div className="auth-panel"><div className="auth-mobile-brand">FORM<span>.</span></div><div className="auth-form-wrap"><span className="eyebrow muted">WELCOME {mode === "login" ? "BACK" : "ABOARD"}</span><h2>{mode === "login" ? "Good to see you." : "Start your journey."}</h2><p className="muted">{mode === "login" ? "Sign in to pick up where you left off." : "Create your personal training space."}</p>
      <form onSubmit={submit} className="form-stack">{mode === "register" && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" autoComplete="name" required/></label>}
        <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></label>
        <label>Password<div className="password-input"><input aria-label="Password" type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required/><button type="button" className="password-visibility" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword?"Hide password":"Show password"} aria-pressed={showPassword}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
        {error && <div className="error-box">{error}</div>}
        <button className="primary-btn full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}<span>↗</span></button>
      </form><div className="auth-switch">{mode === "login" ? "New around here?" : "Already have an account?"} <button onClick={()=>{setMode(mode === "login" ? "register" : "login");setError("");}}>{mode === "login" ? "Create an account" : "Sign in"}</button></div>
      <div className="secure-note"><ShieldCheck size={15}/> Your personal data stays private to your account.</div></div><div className="auth-footer">FORM TRAINING SYSTEM <span>v1.0</span></div></div></main>;
}

function StatCard({ label, value, unit, hint, icon: Icon, tone = "lime" }: { label: string; value: string | number; unit?: string; hint: string; icon: typeof Activity; tone?: string }) {
  return <article className={`stat-card tone-${tone}`}><div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={17}/></span></div><div className="stat-value">{value}<small>{unit}</small></div><div className="stat-hint">{hint}</div></article>;
}
function Modal({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section className={`modal-card ${className}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div><span className="eyebrow muted">TRAINING LOG</span><h2>{title}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={19}/></button></div>{children}</section></div>;
}

export default function GymApp() {
  const [user, setUser] = useState<SessionUser | null>(null); const [authReady, setAuthReady] = useState(false);
  const [workouts, setWorkouts] = useState<Workout[]>([]); const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [tab, setTab] = useState<Tab>("overview"); const [workoutModal, setWorkoutModal] = useState(false);
  const [weightModal, setWeightModal] = useState(false); const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [editingWeight, setEditingWeight] = useState<WeightEntry | null>(null);
  const [workoutForm, setWorkoutForm] = useState(blankWorkout); const [weightForm, setWeightForm] = useState(blankWeight);
  const [toast, setToast] = useState(""); const [workoutFilter, setWorkoutFilter] = useState(localDateKey()); const [saving, setSaving] = useState(false);
  const [importJson, setImportJson] = useState(""); const [importDrafts, setImportDrafts] = useState<WorkoutImportDraft[]>([]);
  const [importError, setImportError] = useState(""); const [importing, setImporting] = useState(false);
  const [workoutImportOpen, setWorkoutImportOpen] = useState(false);
  const [showAiImport, setShowAiImport] = useState(false);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    const sync = () => setUser(getSession()?.user ?? null);
    sync(); setAuthReady(true);
    window.addEventListener("gym-session", sync);
    return () => window.removeEventListener("gym-session", sync);
  }, []);

  useEffect(() => {
    if (!user) { setWorkouts([]); setWeights([]); setSyncError(""); return; }
    let alive = true;
    const load = async () => {
      try {
        const [workoutResult, weightResult] = await Promise.all([
          apiRequest<{ items: Workout[] }>("/api/workouts"),
          apiRequest<{ items: WeightEntry[] }>("/api/weights"),
        ]);
        if (alive) { setWorkouts(workoutResult.items); setWeights(weightResult.items); setSyncError(""); }
      } catch (error) {
        if (!alive) return;
        if (error instanceof Error && /sign in|session has expired/i.test(error.message)) clearSession();
        else setSyncError(error instanceof Error ? error.message : "Could not load your workout data.");
      }
    };
    void load();
    const timer = window.setInterval(load, 8000);
    window.addEventListener("focus", load);
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener("focus", load); };
  }, [user]);

  const latestWeight = weights[0]; const previousWeight = weights[1];
  const weightDelta = latestWeight && previousWeight ? latestWeight.weightKg - previousWeight.weightKg : null;
  const now = new Date(); const weekStart = new Date(now); weekStart.setHours(0,0,0,0); weekStart.setDate(now.getDate() - ((now.getDay()+6)%7));
  const weeklyWorkouts = workouts.filter(w => { const [y,m,d]=w.dateKey.split("-").map(Number); const date = new Date(y,m-1,d); return date >= weekStart && date <= now; }).length;
  const streak = useMemo(() => { const days = new Set(workouts.map(w => w.dateKey)); let cursor = new Date(); cursor.setHours(0,0,0,0); if (!days.has(localDateKey(cursor))) cursor.setDate(cursor.getDate()-1); let count=0; while(days.has(localDateKey(cursor))) { count++; cursor.setDate(cursor.getDate()-1); } return count; }, [workouts]);
  const activeDays = new Set(workouts.map(w=>w.dateKey)).size;
  const thisMonthCount = workouts.filter(w=>w.dateKey.startsWith(localDateKey().slice(0,7))).length;
  const filteredWorkouts = workoutFilter === "all" ? workouts : workouts.filter(w=>w.dateKey===workoutFilter);
  function notify(message: string) { setToast(message); window.setTimeout(()=>setToast(""), 2300); }
  async function signOutLocal() { await signOutFromServer(); setWorkouts([]); setWeights([]); }
  function openWorkout(item?: Workout) { setEditingWorkout(item ?? null); setWorkoutForm(item ? {dateKey:item.dateKey,title:item.title,exercises:item.exercises,durationMinutes:String(item.durationMinutes || 0),notes:item.notes || ""} : blankWorkout()); setWorkoutModal(true); }
  function openWeight(item?: WeightEntry) { setEditingWeight(item ?? null); setWeightForm(item ? {dateKey:item.dateKey,weightKg:String(item.weightKg),note:item.note || ""} : blankWeight()); setWeightModal(true); }
  async function saveWorkout(event: FormEvent) {
    event.preventDefault(); setSaving(true);
    const payload = { dateKey: workoutForm.dateKey, title: workoutForm.title.trim(), exercises: workoutForm.exercises.trim(), durationMinutes: Math.max(0, Number(workoutForm.durationMinutes)||0), notes: workoutForm.notes.trim() };
    try { await apiRequest(editingWorkout ? `/api/workouts/${editingWorkout.id}` : "/api/workouts", { method: editingWorkout ? "PATCH" : "POST", body: payload }); setWorkoutModal(false); notify(editingWorkout ? "Workout updated" : "Workout saved"); const result = await apiRequest<{items:Workout[] }>("/api/workouts"); setWorkouts(result.items); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not save workout."); } finally { setSaving(false); }
  }
  async function saveWeight(event: FormEvent) {
    event.preventDefault(); const value=Number(weightForm.weightKg); if (!(value>0 && value<=500)) { notify("Enter a valid weight in kg"); return; }
    setSaving(true); const payload={dateKey:weightForm.dateKey,weightKg:value,note:weightForm.note.trim()};
    try { await apiRequest(editingWeight ? `/api/weights/${editingWeight.id}` : "/api/weights", { method: editingWeight ? "PATCH" : "POST", body: payload }); setWeightModal(false); notify(editingWeight?"Weight entry updated":"Weight saved"); const result = await apiRequest<{items:WeightEntry[] }>("/api/weights"); setWeights(result.items); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not save weight."); } finally { setSaving(false); }
  }
  function previewWorkoutJson(source: string) {
    setImportJson(source);
    try {
      setImportDrafts(parseWorkoutImport(source, workouts));
      setImportError("");
    } catch (error) {
      setImportDrafts([]);
      setImportError(error instanceof Error ? error.message : "Could not read this JSON.");
    }
  }
  async function loadWorkoutFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try { previewWorkoutJson(await file.text()); }
    catch (error) { setImportError(error instanceof Error ? error.message : "Could not read this file."); }
  }
  async function copyWorkoutPrompt() {
    try { await navigator.clipboard.writeText(workoutImportPrompt); notify("AI prompt copied"); }
    catch { notify("Clipboard permission unavailable"); }
  }
  function downloadWorkoutsJson() {
    const data = { workouts: workouts.map(({ id, dateKey, title, exercises, durationMinutes, notes }) => ({ id, dateKey, title, exercises, durationMinutes, notes })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `form-workouts-${localDateKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Workout JSON downloaded");
  }
  async function importWorkouts() {
    const targetIds = importDrafts.map((draft) => draft.targetId).filter(Boolean);
    if (new Set(targetIds).size !== targetIds.length) {
      setImportError("Choose a different existing workout for each update.");
      return;
    }
    setImporting(true);
    try {
      const { items } = await apiRequest<{ items: Workout[] }>("/api/workouts/import", {
        method: "POST",
        body: {
          workouts: importDrafts.map(({ targetId, durationMinutes, ...draft }) => ({
            ...draft,
            durationMinutes: Number(durationMinutes),
            ...(targetId ? { id: targetId } : {}),
          })),
        },
      });
      setWorkouts((current) => {
        const byId = new Map(current.map((workout) => [workout.id, workout]));
        for (const item of items) byId.set(item.id, item);
        return [...byId.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      });
      setImportDrafts([]);
      setImportJson("");
      setImportError("");
      setWorkoutImportOpen(false);
      notify(`${items.length} workout${items.length === 1 ? "" : "s"} imported`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not import workouts.");
    } finally { setImporting(false); }
  }
  async function removeWorkout(item:Workout) { if(!window.confirm(`Delete “${item.title}” from ${formatDate(item.dateKey)}?`))return; try { await apiRequest(`/api/workouts/${item.id}`,{method:"DELETE"}); setWorkouts(items=>items.filter(w=>w.id!==item.id)); notify("Workout deleted"); } catch { notify("Could not delete workout."); } }
  async function removeWeight(item:WeightEntry) { if(!window.confirm(`Delete the ${item.weightKg} kg entry?`))return; try { await apiRequest(`/api/weights/${item.id}`,{method:"DELETE"}); setWeights(items=>items.filter(w=>w.id!==item.id)); notify("Weight entry deleted"); } catch { notify("Could not delete weight entry."); } }
  async function copyWorkout(item:Workout) { const text = `WORKOUT — ${formatDate(item.dateKey)}\n${item.title}\n\n${item.exercises || "No exercise details added."}\n\nDuration: ${item.durationMinutes} min${item.notes ? `\nNotes: ${item.notes}` : ""}\n\nLogged with FORM Gym Tracker`; try { await navigator.clipboard.writeText(text); notify("Workout copied — ready to share"); } catch { notify("Clipboard permission unavailable"); } }

  if (!authReady) return <div className="loading-screen"><div className="loader-mark"><Dumbbell/></div><span>SETTING UP YOUR SPACE</span></div>;
  if (!user) return <AuthScreen/>;

  return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark"><Dumbbell size={19}/></span> FORM<span className="brand-dot">.</span></div><div className="sidebar-caption">YOUR SPACE</div><nav className="side-nav">
      <button className={tab==="overview"?"active":""} onClick={()=>setTab("overview")}><LayoutDashboard size={18}/> Overview</button>
      <button className={tab==="workouts"?"active":""} onClick={()=>setTab("workouts")}><Dumbbell size={18}/> Workouts <span className="nav-count">{workouts.length}</span></button>
      <button className={tab==="weight"?"active":""} onClick={()=>setTab("weight")}><Scale size={18}/> Weight <span className="nav-count">{weights.length}</span></button>
    </nav><div className="sidebar-bottom"><div className="sidebar-tip"><Sparkles size={17}/><b>Small steps.<br/>Strong results.</b><span>Consistency beats intensity.</span></div><div className="profile-row"><div className="avatar">{(user.displayName || user.email || "U").slice(0,1).toUpperCase()}</div><div className="profile-copy"><b>{user.displayName || "Athlete"}</b><small>{user.email}</small></div><button className="icon-btn logout" title="Sign out" onClick={signOutLocal}><LogOut size={17}/></button></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="topbar-mobile-brand">FORM<span>.</span></div><div className="breadcrumb">MY TRAINING <span>/</span> <b>{tab.toUpperCase()}</b></div><div className="topbar-right"><span className="sync-indicator"><i/> AUTO SYNC</span><span className="top-date"><CalendarDays size={15}/> {new Intl.DateTimeFormat("en-IN",{weekday:"short",day:"numeric",month:"short"}).format(now)}</span><div className="avatar small-avatar">{(user.displayName || user.email || "U").slice(0,1).toUpperCase()}</div></div></header>
      <div className="content-wrap">
        {syncError&&<div className="error-box sync-error" role="alert">{syncError}</div>}
        {tab === "overview" && <>
          <section className="welcome-row"><div><span className="eyebrow muted">{new Intl.DateTimeFormat("en-IN",{weekday:"long",month:"long",day:"numeric"}).format(now).toUpperCase()}</span><h1>Keep showing up<span className="lime-period">.</span></h1><p>Your progress is built one session at a time. Here's your snapshot.</p></div><button className="primary-btn" onClick={()=>openWorkout()}><Plus size={18}/> Log workout</button></section>
          <section className="stats-grid"><StatCard label="TOTAL WORKOUTS" value={workouts.length} hint={`${thisMonthCount} sessions this month`} icon={Dumbbell}/><StatCard label="THIS WEEK" value={weeklyWorkouts} unit=" sessions" hint="Monday to today" icon={Activity} tone="violet"/><StatCard label="CURRENT WEIGHT" value={latestWeight?latestWeight.weightKg.toFixed(1):"—"} unit={latestWeight?" kg":""} hint={latestWeight?`Updated ${formatDate(latestWeight.dateKey)}`:"Add your first weigh-in"} icon={Scale} tone="blue"/><StatCard label="DAY STREAK" value={streak} unit=" days" hint={streak?"You're building momentum":"Start a new streak today"} icon={Flame} tone="orange"/></section>
          <section className="overview-grid"><article className="panel activity-panel"><div className="panel-head"><div><span className="eyebrow muted">CONSISTENCY</span><h3>Your training activity</h3></div><span className="period-pill">LAST 7 DAYS</span></div><div className="week-bars">{Array.from({length:7},(_,index)=>{const d=new Date();d.setDate(d.getDate()-(6-index));const key=localDateKey(d);const count=workouts.filter(w=>w.dateKey===key).length;return <div className="week-day" key={key}><div className="bar-track"><div className={`bar-fill ${count?"has-workout":""}`} style={{height:`${count?Math.min(100,35+count*32):5}%`}} title={`${count} workouts`}/></div><b>{new Intl.DateTimeFormat("en-IN",{weekday:"short"}).format(d).slice(0,1)}</b></div>})}</div><div className="activity-foot"><span><i className="legend-dot"/> Workout logged</span><b>{activeDays} active days total</b></div></article>
            <article className="panel weight-panel"><div className="panel-head"><div><span className="eyebrow muted">BODY METRICS</span><h3>Weight overview</h3></div><button className="text-btn" onClick={()=>setTab("weight")}>View history ↗</button></div>{latestWeight?<><div className="weight-main"><strong>{latestWeight.weightKg.toFixed(1)}</strong><span>kg</span>{weightDelta!==null&&<span className={`weight-change ${weightDelta<=0?"down":"up"}`}>{weightDelta>0?"+":""}{weightDelta.toFixed(1)} kg <small>vs previous</small></span>}</div><div className="mini-weight-chart">{weights.slice(0,7).reverse().map((w)=>{const vals=weights.slice(0,7).map(x=>x.weightKg);const min=Math.min(...vals),max=Math.max(...vals);const pct=max===min?55:18+((w.weightKg-min)/(max-min))*68;return <div key={w.id} className="mini-weight-bar" style={{height:`${pct}%`}} title={`${w.weightKg} kg · ${formatDate(w.dateKey)}`}/>})}</div><div className="chart-caption"><span>RECENT ENTRIES</span><span>{weights.length} TOTAL</span></div></>:<div className="empty-weight"><div className="empty-orbit"><Scale size={24}/></div><b>Your progress starts here.</b><span>Log your weight to see your trend.</span><button className="outline-btn" onClick={()=>openWeight()}><Plus size={15}/> Add weight</button></div>}</article></section>
          <section className="panel recent-panel"><div className="panel-head"><div><span className="eyebrow muted">YOUR LOGBOOK</span><h3>Recent workouts</h3></div><button className="text-btn" onClick={()=>setTab("workouts")}>All workouts ↗</button></div>{workouts.length?<div className="recent-list">{workouts.slice(0,4).map(w=><WorkoutRow key={w.id} item={w} onEdit={()=>openWorkout(w)} onDelete={()=>removeWorkout(w)} onCopy={()=>copyWorkout(w)}/>)}</div>:<EmptyLog onAdd={()=>openWorkout()} label="No workouts logged yet" detail="Your first session is one tap away."/>}</section>
        </>}
        {tab === "workouts" && <section className="page-section">
          <div className="page-title-row"><div><span className="eyebrow muted">THE WORK</span><h1>Workout log<span className="lime-period">.</span></h1><p>Every session counts. Keep your history in one place.</p></div><button className="primary-btn" onClick={()=>openWorkout()}><Plus size={18}/> Add workout</button></div>
          <div className="filter-row"><div className="records-count"><b>{workouts.length}</b> TOTAL SESSIONS</div><label className="filter-date"><CalendarDays size={16}/><input type="date" value={workoutFilter==="all"?"":workoutFilter} onChange={e=>setWorkoutFilter(e.target.value||"all")}/>{workoutFilter!=="all"&&<button onClick={()=>setWorkoutFilter("all")} className="clear-filter">Clear</button>}</label></div>
          {filteredWorkouts.length?<div className="workout-list">{filteredWorkouts.map(w=><WorkoutRow key={w.id} item={w} onEdit={()=>openWorkout(w)} onDelete={()=>removeWorkout(w)} onCopy={()=>copyWorkout(w)}/>)}</div>:<EmptyLog onAdd={()=>openWorkout()} label={workoutFilter==="all"?"Your log is waiting":"No workout on this date"} detail={workoutFilter==="all"?"Add your first session to start building momentum.":"Pick another date or add a missed session."}/>}
          <div className="ai-ready-controls">
            <label className="ai-ready-toggle"><input type="checkbox" role="switch" checked={showAiImport} onChange={event=>setShowAiImport(event.target.checked)}/><span className="ai-ready-switch-track"/><span className="ai-ready-toggle-copy"><b>AI-ready JSON tools</b><small>Show import, export and AI prompt options</small></span></label>
            {showAiImport&&<section className="import-launch-panel"><div className="import-launch-icon"><FileUp size={20}/></div><div className="import-launch-copy"><span className="eyebrow muted">BULK IMPORT</span><h3>Bring workouts in with JSON</h3><p>Upload or paste a file, check the preview, and make changes before saving.</p></div><div className="import-launch-actions"><button type="button" className="outline-btn" onClick={downloadWorkoutsJson} disabled={!workouts.length}><Download size={15}/> Export JSON</button><button type="button" className="primary-btn" onClick={()=>setWorkoutImportOpen(true)}><FileUp size={17}/> Open JSON importer</button></div></section>}
          </div>
        </section>}
        {tab === "weight" && <section className="page-section"><div className="page-title-row"><div><span className="eyebrow muted">BODY METRICS</span><h1>Weight tracker<span className="lime-period">.</span></h1><p>Track the trend, not just the number.</p></div><button className="primary-btn" onClick={()=>openWeight()}><Plus size={18}/> Add weight</button></div><div className="weight-summary-grid"><div className="panel weight-highlight"><span className="eyebrow muted">LATEST RECORDED</span><div className="weight-big">{latestWeight?latestWeight.weightKg.toFixed(1):"—"}<small>kg</small></div><span className="muted">{latestWeight?formatDate(latestWeight.dateKey):"No entries yet"}</span></div><div className="panel weight-highlight"><span className="eyebrow muted">CHANGE FROM PREVIOUS</span><div className={`weight-big ${weightDelta===null?"":weightDelta<=0?"positive":"negative"}`}>{weightDelta===null?"—":`${weightDelta>0?"+":""}${weightDelta.toFixed(1)}`}<small>kg</small></div><span className="muted">{weightDelta===null?"Add another entry to compare":"Compared with your previous entry"}</span></div><div className="panel weight-highlight"><span className="eyebrow muted">TOTAL ENTRIES</span><div className="weight-big">{weights.length}</div><span className="muted">Recorded weigh-ins</span></div></div><div className="panel table-panel"><div className="panel-head"><div><span className="eyebrow muted">HISTORY</span><h3>All weight entries</h3></div></div>{weights.length?<div className="weight-table">{weights.map(w=><div className="weight-row" key={w.id}><div className="weight-date"><span className="date-icon"><Scale size={17}/></span><div><b>{formatDate(w.dateKey)}</b><small>{w.note||"Body weight"}</small></div></div><strong>{w.weightKg.toFixed(1)} <small>kg</small></strong><div className="row-actions"><button className="icon-btn" onClick={()=>openWeight(w)} title="Edit"><Pencil size={16}/></button><button className="icon-btn danger" onClick={()=>removeWeight(w)} title="Delete"><Trash2 size={16}/></button></div></div>)}</div>:<EmptyLog onAdd={()=>openWeight()} label="No weigh-ins yet" detail="Add your first weight entry to start tracking."/>}</div></section>}
      </div><footer className="app-footer"><span>FORM <i>·</i> TRAIN WITH INTENTION</span><span>YOUR DATA, YOUR JOURNEY <ShieldCheck size={13}/></span></footer></main>
    <nav className="mobile-nav"><button className={tab==="overview"?"active":""} onClick={()=>setTab("overview")}><LayoutDashboard size={19}/><span>Home</span></button><button className={tab==="workouts"?"active":""} onClick={()=>setTab("workouts")}><Dumbbell size={19}/><span>Workouts</span></button><button className={tab==="weight"?"active":""} onClick={()=>setTab("weight")}><Scale size={19}/><span>Weight</span></button><button onClick={signOutLocal}><LogOut size={19}/><span>Logout</span></button></nav>
    {workoutModal&&<Modal title={editingWorkout?"Edit workout":"Log a workout"} onClose={()=>setWorkoutModal(false)}><form className="modal-form" onSubmit={saveWorkout}><label className="date-first-label"><span>01 / SESSION DATE <em>Start here</em></span><input type="date" value={workoutForm.dateKey} onChange={e=>setWorkoutForm({...workoutForm,dateKey:e.target.value})} required/></label><label>Workout name<input autoFocus value={workoutForm.title} onChange={e=>setWorkoutForm({...workoutForm,title:e.target.value})} placeholder="e.g. Push day · Chest & triceps" maxLength={100} required/></label><label>Exercises & sets<textarea value={workoutForm.exercises} onChange={e=>setWorkoutForm({...workoutForm,exercises:e.target.value})} placeholder={'Bench press — 3 × 10 @ 40 kg\nIncline dumbbell press — 3 × 12\nCable fly — 3 × 15'} rows={5}/></label><div className="form-two"><label>Duration (minutes)<input type="number" min="0" max="1440" value={workoutForm.durationMinutes} onChange={e=>setWorkoutForm({...workoutForm,durationMinutes:e.target.value})}/></label><label>Notes<input value={workoutForm.notes} onChange={e=>setWorkoutForm({...workoutForm,notes:e.target.value})} placeholder="Optional" maxLength={3000}/></label></div><div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setWorkoutModal(false)}>Cancel</button><button className="primary-btn" disabled={saving}>{saving?"Saving…":editingWorkout?"Save changes":"Save workout"}<span>↗</span></button></div></form></Modal>}
    {workoutImportOpen&&<Modal title="Import workouts from JSON" onClose={()=>setWorkoutImportOpen(false)} className="workout-import-modal"><div className="workout-import-body"><div className="import-modal-toolbar"><button type="button" className="outline-btn" onClick={copyWorkoutPrompt}><Copy size={15}/> Copy AI prompt</button><span><Sparkles size={14}/> Preview first. Save when ready.</span></div><p className="import-description">Tell your AI what training sessions to add, copy its JSON here, and review each workout before it reaches your log.</p><details className="import-prompt-details"><summary><Sparkles size={15}/> Show the AI prompt and required format</summary><pre>{workoutImportPrompt}</pre></details><div className="import-tools"><label className="outline-btn import-file-btn"><FileUp size={16}/> Upload JSON file<input type="file" accept=".json,application/json" onChange={loadWorkoutFile}/></label><span className="import-helper">JSON file or paste it below</span></div><label className="import-json-label">Paste or edit JSON<textarea value={importJson} onChange={(event)=>{setImportJson(event.target.value);setImportDrafts([]);setImportError("");}} placeholder={'{"workouts":[{"dateKey":"2026-12-01","title":"Push day","exercises":"Bench press — 3 × 10 @ 40 kg","durationMinutes":60,"notes":""}]}'}/></label><div className="import-actions"><button type="button" className="outline-btn" onClick={()=>previewWorkoutJson(importJson)} disabled={!importJson.trim()}><Check size={15}/> Preview JSON</button>{importDrafts.length>0&&<span className="import-count">{importDrafts.length} ready to import</span>}</div>{importError&&<div className="error-box import-error" role="alert">{importError}</div>}{importDrafts.length>0&&<div className="import-preview"><h4>Preview — edit before importing</h4>{importDrafts.map((draft,index)=><article className="import-preview-card" key={`${index}-${draft.targetId}`}><div className="import-preview-head"><b>Workout {index+1}</b><label>Import as<select value={draft.targetId} onChange={(event)=>setImportDrafts((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,targetId:event.target.value}:item))}><option value="">New workout</option>{workouts.map((workout)=><option value={workout.id} key={workout.id}>Update: {workout.title} · {workout.dateKey}</option>)}</select></label></div><div className="import-preview-grid"><label>Date<input type="date" value={draft.dateKey} onChange={(event)=>setImportDrafts((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,dateKey:event.target.value}:item))}/></label><label>Workout name<input value={draft.title} maxLength={100} onChange={(event)=>setImportDrafts((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,title:event.target.value}:item))}/></label><label>Duration (minutes)<input type="number" min="0" max="1440" value={draft.durationMinutes} onChange={(event)=>setImportDrafts((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,durationMinutes:event.target.value}:item))}/></label><label>Notes<input value={draft.notes} maxLength={3000} onChange={(event)=>setImportDrafts((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,notes:event.target.value}:item))}/></label><label className="import-exercises">Exercises & sets<textarea rows={3} value={draft.exercises} maxLength={12000} onChange={(event)=>setImportDrafts((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,exercises:event.target.value}:item))}/></label></div></article>)}<button type="button" className="primary-btn import-submit" onClick={importWorkouts} disabled={importing}>{importing?"Importing…":<><Upload size={16}/> Import {importDrafts.length} workout{importDrafts.length===1?"":"s"}</>}</button></div>}</div></Modal>}
    {weightModal&&<Modal title={editingWeight?"Edit weight entry":"Log your weight"} onClose={()=>setWeightModal(false)}><form className="modal-form" onSubmit={saveWeight}><label className="date-first-label"><span>01 / ENTRY DATE <em>Start here</em></span><input type="date" value={weightForm.dateKey} onChange={e=>setWeightForm({...weightForm,dateKey:e.target.value})} required/></label><label>Body weight (kg)<div className="input-with-unit"><input type="number" inputMode="decimal" step="0.1" min="0.1" max="500" value={weightForm.weightKg} onChange={e=>setWeightForm({...weightForm,weightKg:e.target.value})} placeholder="60.0" required/><span>KG</span></div></label><label>Note <span className="muted inline-muted">(optional)</span><input value={weightForm.note} onChange={e=>setWeightForm({...weightForm,note:e.target.value})} placeholder="Morning, fasted…" maxLength={500}/></label><div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setWeightModal(false)}>Cancel</button><button className="primary-btn" disabled={saving}>{saving?"Saving…":editingWeight?"Save changes":"Save weight"}<span>↗</span></button></div></form></Modal>}
    {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
  </div>;
}

function WorkoutRow({item,onEdit,onDelete,onCopy}:{item:Workout;onEdit:()=>void;onDelete:()=>void;onCopy:()=>void}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  return <>
    <article className="workout-row"><button type="button" className="workout-row-open" onClick={()=>setDetailsOpen(true)} aria-haspopup="dialog" aria-label={`View ${item.title}`}><div className="workout-date-block"><b>{item.dateKey.slice(8,10)}</b><span>{new Intl.DateTimeFormat("en-IN",{month:"short"}).format(new Date(Number(item.dateKey.slice(0,4)),Number(item.dateKey.slice(5,7))-1,1)).toUpperCase()}</span></div><div className="workout-info"><div className="workout-title-line"><h4>{item.title}</h4><span className="duration-tag"><Clock3 size={13}/>{item.durationMinutes} min</span></div><p>{item.exercises ? item.exercises.split("\n").filter(Boolean).slice(0,2).join(" · ") : "No exercise details"}</p>{item.notes&&<small className="workout-note">{item.notes}</small>}</div></button><div className="row-actions"><button className="copy-btn" onClick={onCopy} title="Copy workout summary"><Copy size={15}/><span>Copy</span></button><button className="icon-btn" onClick={onEdit} title="Edit"><Pencil size={16}/></button><button className="icon-btn danger" onClick={onDelete} title="Delete"><Trash2 size={16}/></button></div></article>
    {detailsOpen&&<Modal title="Workout details" onClose={()=>setDetailsOpen(false)} className="workout-detail-modal"><div className="workout-detail-body"><div className="workout-detail-meta"><span><CalendarDays size={15}/>{formatDate(item.dateKey)}</span><span><Clock3 size={15}/>{item.durationMinutes} minutes</span></div><h3>{item.title}</h3><section><span className="eyebrow muted">EXERCISES & SETS</span><p className="workout-detail-text">{item.exercises||"No exercise details added."}</p></section>{item.notes&&<section><span className="eyebrow muted">NOTES</span><p className="workout-detail-text">{item.notes}</p></section>}<div className="modal-actions"><button type="button" className="outline-btn" onClick={onCopy}><Copy size={15}/> Copy workout</button><button type="button" className="primary-btn" onClick={()=>{setDetailsOpen(false);onEdit();}}><Pencil size={15}/> Edit workout</button></div></div></Modal>}
  </>;
}
function EmptyLog({onAdd,label,detail}:{onAdd:()=>void;label:string;detail:string}) {
  return <div className="empty-log"><div className="empty-orbit"><Dumbbell size={23}/></div><b>{label}</b><span>{detail}</span><button className="outline-btn" onClick={onAdd}><Plus size={15}/> Add entry</button></div>;
}
