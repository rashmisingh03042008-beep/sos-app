import React, { useEffect, useState } from "react";
import { Shield, MapPin, Users, History, LogOut, Plus, Trash2, AlertTriangle, Navigation, CheckCircle2, X, Phone, Lock, Heart, Menu } from "lucide-react";

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
};

function Auth({ onAuth }) {
  const [mode, setMode] = useState("register");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const data = await api(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(form) });
      onAuth(data.user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <div className="auth-wrap"><div className="auth-card">
    <div className="brand-mark"><Shield size={27}/></div><p className="eyebrow">YOUR PERSONAL SAFETY COMPANION</p>
    <h1>{mode === "register" ? "Create your safe space." : "Welcome back."}</h1>
    <p className="muted">Keep your trusted people one tap away.</p>
    <form onSubmit={submit} className="stack">
      {mode === "register" && <label>Full name<input required minLength="2" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Your name"/></label>}
      <label>Email address<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="you@example.com"/></label>
      <label>Password<input required type="password" minLength="10" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder="At least 10 characters"/></label>
      {error && <div className="error">{error}</div>}
      <button className="primary-btn" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</button>
    </form>
    <p className="switch-auth">{mode === "register" ? "Already registered?" : "New to SafeHer?"} <button onClick={()=>{setMode(mode==="register"?"login":"register");setError("");}}>{mode==="register"?"Sign in":"Create account"}</button></p>
    <p className="tiny muted"><Lock size={12}/> Your password is securely hashed on the server.</p>
  </div></div>;
}

export default function App() {
  const [user,setUser] = useState(null);
  const [loading,setLoading] = useState(true);
  const [tab,setTab] = useState("home");
  const [contacts,setContacts] = useState([]);
  const [events,setEvents] = useState([]);
  const [location,setLocation] = useState(null);
  const [locStatus,setLocStatus] = useState("Not checked");
  const [notice,setNotice] = useState(null);
  const [sosBusy,setSosBusy] = useState(false);
  const [confirmSOS,setConfirmSOS] = useState(false);
  const [newContact,setNewContact] = useState({name:"",phone:""});
  const [contactError,setContactError] = useState("");
  const [adding,setAdding] = useState(false);

  const refresh = async () => {
    const [c,h] = await Promise.all([api("/api/contacts"),api("/api/sos/history")]);
    setContacts(c.contacts); setEvents(h.events);
  };
  useEffect(()=>{ api("/api/auth/me").then(d=>setUser(d.user)).catch(()=>{}).finally(()=>setLoading(false)); },[]);
  useEffect(()=>{ if(user) refresh().catch(e=>setNotice({type:"error",text:e.message})); },[user]);
  const getLocation = () => new Promise((resolve,reject)=>{
    if(!navigator.geolocation) return reject(new Error("This browser does not support location."));
    setLocStatus("Requesting permission…");
    navigator.geolocation.getCurrentPosition(
      p=>{const loc={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy};setLocation(loc);setLocStatus("Location ready");resolve(loc);},
      e=>{setLocStatus("Location unavailable");reject(new Error(e.code===1?"Location permission was denied. Allow location access in browser settings.":"Could not get your location. Try again in an open area."));},
      {enableHighAccuracy:true,timeout:15000,maximumAge:0}
    );
  });
  const addContact = async e => {
    e.preventDefault();setContactError("");
    try {
      await api("/api/contacts",{method:"POST",body:JSON.stringify(newContact)});
      setNewContact({name:"",phone:""});setAdding(false);await refresh();
    } catch(err){setContactError(err.message);}
  };
  const deleteContact = async id => {
    if(!window.confirm("Remove this trusted contact?")) return;
    try { await api(`/api/contacts/${id}`,{method:"DELETE"});await refresh(); }
    catch(e){setNotice({type:"error",text:e.message});}
  };
  const activateSOS = async () => {
    setConfirmSOS(false);setSosBusy(true);setNotice(null);
    try {
      const loc = location || await getLocation();
      const result = await api("/api/sos",{method:"POST",body:JSON.stringify(loc)});
      setNotice({type:result.status==="failed"?"error":"success",text:result.detail,extra:result.results});
      await refresh();
    } catch(e) { setNotice({type:"error",text:e.message}); }
    finally {setSosBusy(false);}
  };
  const logout = async()=>{await api("/api/auth/logout",{method:"POST"});setUser(null);setContacts([]);setEvents([]);};
  if(loading) return <div className="loading">Loading SafeHer…</div>;
  if(!user) return <Auth onAuth={setUser}/>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="logo"><span><Shield size={22}/></span><b>SafeHer</b></div>
      <p className="side-label">MENU</p>
      <button className={tab==="home"?"nav active":"nav"} onClick={()=>setTab("home")}><Shield size={18}/> Overview</button>
      <button className={tab==="contacts"?"nav active":"nav"} onClick={()=>setTab("contacts")}><Users size={18}/> Trusted contacts</button>
      <button className={tab==="history"?"nav active":"nav"} onClick={()=>setTab("history")}><History size={18}/> SOS history</button>
      <div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{user.name.slice(0,1).toUpperCase()}</div><div><b>{user.name}</b><small>{user.email}</small></div></div><button className="nav" onClick={logout}><LogOut size={18}/> Sign out</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><p className="eyebrow">PERSONAL SAFETY SPACE</p><h2>{tab==="home"?"Your safety dashboard":tab==="contacts"?"Trusted contacts":"Emergency history"}</h2></div><div className="secure-pill"><span/> Private session</div></header>
      {notice && <div className={`notice ${notice.type}`}><div><b>{notice.type==="success"?"SOS request processed":"Please check this"}</b><p>{notice.text}</p>{notice.extra?.map((r,i)=><small key={i}>{r.name}: {r.status}</small>)}</div><button onClick={()=>setNotice(null)}><X size={17}/></button></div>}

      {tab==="home" && <>
        <section className="welcome"><div><p className="eyebrow">HELLO, {user.name.toUpperCase()}</p><h1>You deserve to feel safe.</h1><p className="muted">Your trusted contacts are here when you need them.</p></div><div className="welcome-icon"><Heart size={28}/></div></section>
        <section className="sos-panel">
          <div className="sos-copy"><span className="live-dot"/> EMERGENCY ASSISTANCE</div>
          <h2>Need help right now?</h2><p>Tap SOS to share your current location with your trusted contacts.</p>
          <button className="sos-button" onClick={()=>setConfirmSOS(true)} disabled={sosBusy || contacts.length===0}><span>{sosBusy?"…":"SOS"}</span><small>{sosBusy?"Sending alert":"TAP FOR HELP"}</small></button>
          {contacts.length===0 && <p className="sos-hint">Add at least one trusted contact to enable SOS.</p>}
          <div className="sos-foot"><Lock size={14}/> Location is requested only when you activate SOS.</div>
        </section>
        <div className="stat-grid">
          <div className="stat-card"><div className="stat-icon purple"><Users size={19}/></div><b>{contacts.length}/5</b><span>Trusted contacts</span></div>
          <div className="stat-card"><div className="stat-icon coral"><History size={19}/></div><b>{events.length}</b><span>SOS events logged</span></div>
          <div className="stat-card"><div className="stat-icon green"><MapPin size={19}/></div><b className="stat-status">{locStatus}</b><span>Location status</span></div>
        </div>
        <div className="content-grid">
          <section className="panel"><div className="panel-head"><div><h3>Location check</h3><p className="muted">Check GPS permission before an emergency.</p></div><MapPin size={20}/></div>
            <button className="secondary-btn" onClick={()=>getLocation().then(()=>setNotice({type:"success",text:"GPS location is ready."})).catch(e=>setNotice({type:"error",text:e.message}))}><Navigation size={16}/> Check my location</button>
            {location && <p className="coordinates">{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)} · ±{Math.round(location.accuracy)}m</p>}
          </section>
          <section className="panel"><div className="panel-head"><div><h3>Emergency contacts</h3><p className="muted">People who can help you.</p></div><Users size={20}/></div>
            {contacts.slice(0,3).map(c=><div className="mini-contact" key={c.id}><div className="avatar small">{c.name.slice(0,1).toUpperCase()}</div><div><b>{c.name}</b><small>{c.phone}</small></div></div>)}
            {contacts.length===0?<p className="muted">No contacts added yet.</p>:<button className="text-btn" onClick={()=>setTab("contacts")}>Manage contacts →</button>}
          </section>
        </div>
        <div className="safety-note"><AlertTriangle size={18}/><p><b>Safety note:</b> SafeHer is a support tool, not a replacement for emergency services. If you are in immediate danger in India, call <a href="tel:112">112</a> when it is safe to do so.</p></div>
      </>}

      {tab==="contacts" && <section className="panel large-panel"><div className="panel-head"><div><h3>Your trusted circle</h3><p className="muted">Add up to five people who may receive your SOS alert.</p></div><button className="primary-small" onClick={()=>setAdding(!adding)} disabled={contacts.length>=5}><Plus size={16}/> Add contact</button></div>
        {adding && <form className="contact-form" onSubmit={addContact}><label>Contact name<input required minLength="2" value={newContact.name} onChange={e=>setNewContact({...newContact,name:e.target.value})} placeholder="e.g. Asha"/></label><label>Phone number (international format)<input required value={newContact.phone} onChange={e=>setNewContact({...newContact,phone:e.target.value})} placeholder="+919876543210"/></label><p className="tiny muted">Include country code. Example: +91 followed by 10 digits.</p>{contactError&&<p className="error">{contactError}</p>}<div className="form-actions"><button className="primary-btn">Save contact</button><button type="button" className="secondary-btn" onClick={()=>setAdding(false)}>Cancel</button></div></form>}
        {contacts.length===0?<div className="empty"><Users size={30}/><h3>No trusted contacts yet</h3><p>Add someone you trust so they can receive your emergency alerts.</p></div>:contacts.map(c=><div className="contact-row" key={c.id}><div className="avatar">{c.name.slice(0,1).toUpperCase()}</div><div className="contact-info"><b>{c.name}</b><span>{c.phone}</span></div><button className="icon-btn danger" aria-label="Remove contact" onClick={()=>deleteContact(c.id)}><Trash2 size={17}/></button></div>)}
      </section>}

      {tab==="history" && <section className="panel large-panel"><div className="panel-head"><div><h3>Past SOS activity</h3><p className="muted">Your most recent 30 emergency events.</p></div><History size={20}/></div>
        {events.length===0?<div className="empty"><History size={30}/><h3>No SOS activity yet</h3><p>Your emergency events will appear here.</p></div>:events.map(ev=><div className="history-row" key={ev.id}><div className="history-symbol"><AlertTriangle size={18}/></div><div className="history-info"><b>SOS alert #{ev.id}</b><span>{new Date(ev.created_at+"Z").toLocaleString()}</span><small>{ev.provider_message}</small><a href={`https://maps.google.com/?q=${ev.latitude},${ev.longitude}`} target="_blank" rel="noreferrer">View shared location ↗</a></div><span className={`status ${ev.status}`}>{ev.status}</span></div>)}
      </section>}
      <footer>SafeHer · SW-18 Hackathon Project <span>Built for safer communities</span></footer>
    </main>

    {confirmSOS && <div className="modal-backdrop"><div className="confirm-card"><div className="confirm-icon"><AlertTriangle size={25}/></div><button className="modal-close" onClick={()=>setConfirmSOS(false)}><X size={18}/></button><h2>Send an SOS alert?</h2><p>SafeHer will request your current GPS location and send an emergency message to {contacts.length} trusted contact(s).</p><p className="muted tiny">Only continue if you need help. Your location will be shared with the contacts you added.</p><button className="danger-btn" onClick={activateSOS}>Yes, send SOS</button><button className="secondary-btn full" onClick={()=>setConfirmSOS(false)}>Cancel</button></div></div>}
    <nav className="mobile-nav"><button className={tab==="home"?"selected":""} onClick={()=>setTab("home")}><Shield size={19}/>Home</button><button className={tab==="contacts"?"selected":""} onClick={()=>setTab("contacts")}><Users size={19}/>Contacts</button><button className={tab==="history"?"selected":""} onClick={()=>setTab("history")}><History size={19}/>History</button><button onClick={logout}><LogOut size={19}/>Sign out</button></nav>
  </div>;
}
