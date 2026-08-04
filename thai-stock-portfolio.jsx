import React, { useState, useEffect, useMemo, useRef } from "react";
import { Plus, X, Pencil, Trash2, TrendingUp, TrendingDown, Target, Wallet, ChevronRight } from "lucide-react";

/* ---------- helpers ---------- */

const fmt = (n, d = 2) =>
  (isFinite(n) ? n : 0).toLocaleString("th-TH", { minimumFractionDigits: d, maximumFractionDigits: d });

const fmtInt = (n) => (isFinite(n) ? n : 0).toLocaleString("th-TH");

function seededRand(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function () {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildHistory(ticker, avg, current, points = 24) {
  const rand = seededRand(ticker + "-" + avg + "-" + current);
  const lo = Math.min(avg, current) * 0.88;
  const hi = Math.max(avg, current) * 1.12;
  const span = hi - lo || 1;
  const out = [];
  let v = avg + (rand() - 0.5) * span * 0.2;
  for (let i = 0; i < points - 1; i++) {
    const pull = ((avg + current) / 2 - v) * 0.06;
    v += pull + (rand() - 0.5) * span * 0.16;
    v = Math.min(hi, Math.max(lo, v));
    out.push(v);
  }
  out.push(current);
  return out;
}

function sparkPath(history, w, h, pad = 4) {
  const min = Math.min(...history);
  const max = Math.max(...history);
  const range = max - min || 1;
  const step = (w - pad * 2) / (history.length - 1);
  const pts = history.map((v, i) => {
    const x = pad + i * step;
    const y = pad + (1 - (v - min) / range) * (h - pad * 2);
    return [x, y];
  });
  const line = pts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(" ");
  const area = `${line} L${pts[pts.length - 1][0]},${h} L${pts[0][0]},${h} Z`;
  return { line, area };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const SEED_HOLDINGS = [
  { id: "s1", ticker: "PTT", name: "ปตท.", quantity: 1000, avgPrice: 34.5, currentPrice: 36.25, targetPrice: 40, note: "ถือยาวรับปันผล คาดเป้าหมาย 40 บาท ภายในสิ้นปี" },
  { id: "s2", ticker: "AOT", name: "ท่าอากาศยานไทย", quantity: 400, avgPrice: 62, currentPrice: 58.5, targetPrice: 72, note: "รอนักท่องเที่ยวฟื้นตัวเต็มที่ช่วงไฮซีซั่น" },
  { id: "s3", ticker: "CPALL", name: "ซีพี ออลล์", quantity: 600, avgPrice: 58, currentPrice: 61.5, targetPrice: 68, note: "แผนสะสมเพิ่มทุกไตรมาส" },
  { id: "s4", ticker: "ADVANC", name: "แอดวานซ์ อินโฟร์ เซอร์วิส", quantity: 200, avgPrice: 205, currentPrice: 231, targetPrice: 250, note: "หุ้นปันผลหลักของพอร์ต" },
];

/* ---------- component ---------- */

export default function PortfolioApp() {
  const [holdings, setHoldings] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [modal, setModal] = useState(null); // {mode:'add'|'edit', data}
  const [confirmDelete, setConfirmDelete] = useState(null);
  const saveTimer = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get("holdings", false);
        const data = res && res.value ? JSON.parse(res.value) : null;
        setHoldings(Array.isArray(data) && data.length ? data : SEED_HOLDINGS);
      } catch (e) {
        setHoldings(SEED_HOLDINGS);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await window.storage.set("holdings", JSON.stringify(holdings), false);
      } catch (e) {
        /* ignore save errors */
      }
    }, 300);
  }, [holdings, loaded]);

  const totals = useMemo(() => {
    let cost = 0, value = 0;
    holdings.forEach((h) => {
      cost += h.quantity * h.avgPrice;
      value += h.quantity * h.currentPrice;
    });
    const pl = value - cost;
    const plPct = cost ? (pl / cost) * 100 : 0;
    return { cost, value, pl, plPct };
  }, [holdings]);

  function openAdd() {
    setModal({ mode: "add", data: { ticker: "", name: "", quantity: "", avgPrice: "", currentPrice: "", targetPrice: "", note: "" } });
  }
  function openEdit(h) {
    setModal({ mode: "edit", data: { ...h } });
  }
  function closeModal() {
    setModal(null);
  }
  function saveModal(data) {
    const clean = {
      ...data,
      ticker: (data.ticker || "").toUpperCase().trim(),
      name: (data.name || "").trim(),
      quantity: Number(data.quantity) || 0,
      avgPrice: Number(data.avgPrice) || 0,
      currentPrice: Number(data.currentPrice) || Number(data.avgPrice) || 0,
      targetPrice: Number(data.targetPrice) || 0,
      note: (data.note || "").trim(),
    };
    if (!clean.ticker || clean.quantity <= 0 || clean.avgPrice <= 0) return;
    if (modal.mode === "add") {
      setHoldings((prev) => [...prev, { ...clean, id: "h" + Date.now() }]);
    } else {
      setHoldings((prev) => prev.map((h) => (h.id === clean.id ? clean : h)));
    }
    setModal(null);
  }
  function deleteHolding(id) {
    setHoldings((prev) => prev.filter((h) => h.id !== id));
    setConfirmDelete(null);
    setModal(null);
  }

  return (
    <div className="pf-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Sarabun:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap');

        .pf-root {
          --bg: #0B1220;
          --surface: #131C2E;
          --surface-2: #1B2740;
          --surface-3: #24314F;
          --gold: #C9A227;
          --gold-soft: #E3C158;
          --text: #F1EDE4;
          --text-muted: #8A93AA;
          --text-dim: #5E687F;
          --up: #E0524F;
          --down: #3FA772;
          --border: rgba(241,237,228,0.09);
          --border-soft: rgba(241,237,228,0.05);
          background: var(--bg);
          color: var(--text);
          font-family: 'Sarabun', sans-serif;
          border-radius: 16px;
          padding: 28px 24px 32px;
          width: 100%;
          box-sizing: border-box;
        }
        .pf-root * { box-sizing: border-box; }
        .pf-mono { font-family: 'IBM Plex Mono', monospace; font-feature-settings: "tnum"; }
        .pf-display { font-family: 'Space Grotesk', sans-serif; }

        .pf-header { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; margin-bottom:22px; }
        .pf-eyebrow { font-size:11px; letter-spacing:.14em; color:var(--gold); text-transform:uppercase; font-weight:600; margin:0 0 6px; }
        .pf-ticker-row { display:flex; gap:8px; overflow:hidden; margin-top:10px; max-width:420px; }
        .pf-chip { font-family:'IBM Plex Mono',monospace; font-size:11px; padding:3px 8px; border-radius:4px; border:1px solid var(--border); color:var(--text-dim); white-space:nowrap; }

        .pf-addbtn { display:flex; align-items:center; gap:6px; background:var(--surface-2); border:1px solid var(--border); color:var(--text); font-family:'Sarabun',sans-serif; font-weight:600; font-size:13.5px; padding:10px 16px; border-radius:9px; cursor:pointer; transition:background .15s, border-color .15s; }
        .pf-addbtn:hover { background:var(--surface-3); border-color:var(--gold); }
        .pf-addbtn:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }

        .pf-hero { padding:20px 22px; background:var(--surface); border:1px solid var(--border); border-radius:14px; margin-bottom:24px; }
        .pf-hero-label { font-size:12.5px; color:var(--text-muted); margin:0 0 6px; }
        .pf-hero-value { font-size:38px; font-weight:700; margin:0; letter-spacing:-0.01em; }
        .pf-hero-underline { height:2px; width:64px; background:var(--gold); margin-top:10px; border-radius:2px; animation: pf-grow .8s ease-out; transform-origin:left; }
        @keyframes pf-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        .pf-hero-row { display:flex; align-items:flex-end; gap:12px; flex-wrap:wrap; }
        .pf-delta { font-family:'IBM Plex Mono',monospace; font-size:14px; font-weight:600; padding:3px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:4px; margin-bottom:6px; }
        .pf-delta.up { color:var(--up); background:rgba(224,82,79,.12); }
        .pf-delta.down { color:var(--down); background:rgba(63,167,114,.12); }

        .pf-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:14px; margin-top:18px; padding-top:16px; border-top:1px solid var(--border-soft); }
        .pf-stat-label { font-size:11.5px; color:var(--text-muted); margin:0 0 4px; }
        .pf-stat-value { font-size:17px; font-weight:600; margin:0; }

        .pf-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:16px; }

        .pf-card { background:var(--surface); border:1px solid var(--border); border-radius:13px; padding:16px 17px 17px; cursor:pointer; transition:border-color .15s, transform .15s; }
        .pf-card:hover { border-color:var(--gold); transform:translateY(-1px); }
        .pf-card:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
        .pf-card-top { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:2px; }
        .pf-ticker { font-family:'Space Grotesk',sans-serif; font-size:18px; font-weight:700; margin:0; }
        .pf-company { font-size:12.5px; color:var(--text-muted); margin:1px 0 0; }
        .pf-card-price { text-align:right; }
        .pf-price-now { font-family:'IBM Plex Mono',monospace; font-size:16px; font-weight:600; margin:0; }
        .pf-price-pct { font-family:'IBM Plex Mono',monospace; font-size:12px; margin:2px 0 0; }
        .pf-price-pct.up { color:var(--up); }
        .pf-price-pct.down { color:var(--down); }

        .pf-spark-wrap { margin:10px -3px 8px; }

        .pf-row { display:flex; justify-content:space-between; font-size:12.5px; color:var(--text-muted); padding:3px 0; }
        .pf-row b { font-family:'IBM Plex Mono',monospace; color:var(--text); font-weight:600; font-size:12.5px; }

        .pf-target-wrap { margin-top:12px; }
        .pf-target-label { display:flex; justify-content:space-between; font-size:11px; color:var(--text-dim); margin-bottom:5px; }
        .pf-target-track { position:relative; height:6px; border-radius:3px; background:var(--surface-3); overflow:visible; }
        .pf-target-fill { position:absolute; left:0; top:0; height:100%; border-radius:3px; background:linear-gradient(90deg, var(--gold) 0%, var(--gold-soft) 100%); }
        .pf-target-marker { position:absolute; top:50%; width:9px; height:9px; border-radius:50%; background:var(--gold-soft); border:2px solid var(--bg); transform:translate(-50%,-50%); }

        .pf-note { margin-top:12px; padding-top:11px; border-top:1px solid var(--border-soft); font-size:12px; color:var(--text-muted); line-height:1.55; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }

        .pf-empty { border:1.5px dashed var(--border); border-radius:14px; padding:48px 20px; text-align:center; color:var(--text-muted); }
        .pf-empty button { margin-top:14px; }

        .pf-overlay { position:fixed; inset:0; background:rgba(4,7,14,0.72); backdrop-filter:blur(2px); display:flex; align-items:center; justify-content:center; z-index:50; padding:20px; }
        .pf-modal { background:var(--surface); border:1px solid var(--border); border-radius:16px; width:100%; max-width:440px; max-height:88vh; overflow-y:auto; padding:22px 22px 20px; }
        .pf-modal-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; }
        .pf-modal-title { font-family:'Space Grotesk',sans-serif; font-size:18px; font-weight:700; margin:0; }
        .pf-close { background:none; border:none; color:var(--text-muted); cursor:pointer; padding:4px; border-radius:6px; display:flex; }
        .pf-close:hover { color:var(--text); background:var(--surface-3); }

        .pf-field { margin-bottom:13px; }
        .pf-field label { display:block; font-size:12px; color:var(--text-muted); margin-bottom:5px; }
        .pf-field input, .pf-field textarea { width:100%; background:var(--surface-2); border:1px solid var(--border); color:var(--text); font-family:'Sarabun',sans-serif; font-size:14px; padding:9px 11px; border-radius:8px; outline:none; }
        .pf-field input:focus, .pf-field textarea:focus { border-color:var(--gold); }
        .pf-field-row { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .pf-field textarea { resize:vertical; min-height:60px; font-family:'Sarabun',sans-serif; }
        .pf-field .pf-mono-input { font-family:'IBM Plex Mono',monospace; }

        .pf-modal-actions { display:flex; justify-content:space-between; align-items:center; margin-top:18px; gap:10px; }
        .pf-btn { font-family:'Sarabun',sans-serif; font-weight:600; font-size:13.5px; padding:10px 16px; border-radius:9px; cursor:pointer; border:1px solid var(--border); background:var(--surface-2); color:var(--text); display:flex; align-items:center; gap:6px; }
        .pf-btn:hover { background:var(--surface-3); }
        .pf-btn-primary { background:var(--gold); border-color:var(--gold); color:#1B1404; }
        .pf-btn-primary:hover { background:var(--gold-soft); }
        .pf-btn-danger { background:transparent; border-color:transparent; color:var(--up); padding:10px 8px; }
        .pf-btn-danger:hover { background:rgba(224,82,79,.12); }

        .pf-confirm { position:absolute; inset:0; background:rgba(4,7,14,0.82); border-radius:16px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; padding:24px; text-align:center; }

        @media (max-width:480px){
          .pf-hero-value{ font-size:30px; }
          .pf-modal{ padding:18px; }
        }
      `}</style>

      <PortfolioInner
        holdings={holdings}
        totals={totals}
        loaded={loaded}
        openAdd={openAdd}
        openEdit={openEdit}
      />

      {modal && (
        <EditModal
          modal={modal}
          onClose={closeModal}
          onSave={saveModal}
          onDelete={(id) => setConfirmDelete(id)}
          confirmDelete={confirmDelete}
          onCancelDelete={() => setConfirmDelete(null)}
          onConfirmDelete={deleteHolding}
        />
      )}
    </div>
  );
}

function PortfolioInner({ holdings, totals, loaded, openAdd, openEdit }) {
  const isUp = totals.pl >= 0; // per Thai convention: price/portfolio up -> red
  return (
    <>
      <div className="pf-header">
        <div>
          <p className="pf-eyebrow">พอร์ตการลงทุน · ตลาดหลักทรัพย์ไทย</p>
          <div className="pf-ticker-row">
            {holdings.slice(0, 6).map((h) => (
              <span className="pf-chip" key={h.id}>{h.ticker}</span>
            ))}
          </div>
        </div>
        <button className="pf-addbtn" onClick={openAdd}>
          <Plus size={16} /> เพิ่มหุ้น
        </button>
      </div>

      <div className="pf-hero">
        <p className="pf-hero-label">มูลค่าพอร์ตรวม</p>
        <div className="pf-hero-row">
          <p className="pf-hero-value pf-display pf-mono">฿{fmt(totals.value)}</p>
          {holdings.length > 0 && (
            <span className={`pf-delta ${isUp ? "up" : "down"}`}>
              {isUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              {isUp ? "+" : ""}{fmt(totals.plPct)}%
            </span>
          )}
        </div>
        <div className="pf-hero-underline" />

        <div className="pf-stats">
          <div>
            <p className="pf-stat-label">ต้นทุนรวม</p>
            <p className="pf-stat-value pf-mono">฿{fmt(totals.cost)}</p>
          </div>
          <div>
            <p className="pf-stat-label">กำไร / ขาดทุน</p>
            <p className="pf-stat-value pf-mono" style={{ color: isUp ? "var(--up)" : "var(--down)" }}>
              {isUp ? "+" : ""}฿{fmt(totals.pl)}
            </p>
          </div>
          <div>
            <p className="pf-stat-label">จำนวนหุ้นในพอร์ต</p>
            <p className="pf-stat-value pf-mono">{holdings.length} ตัว</p>
          </div>
        </div>
      </div>

      {!loaded ? (
        <div className="pf-empty">กำลังโหลดข้อมูล...</div>
      ) : holdings.length === 0 ? (
        <div className="pf-empty">
          <p style={{ margin: 0, fontSize: 15, color: "var(--text)" }}>ยังไม่มีหุ้นในพอร์ต</p>
          <p style={{ margin: "6px 0 0", fontSize: 13 }}>กดปุ่มด้านล่างเพื่อเพิ่มหุ้นตัวแรกของคุณ</p>
          <button className="pf-btn pf-btn-primary" onClick={openAdd} style={{ margin: "14px auto 0" }}>
            <Plus size={15} /> เพิ่มหุ้น
          </button>
        </div>
      ) : (
        <div className="pf-grid">
          {holdings.map((h) => (
            <StockCard key={h.id} h={h} onClick={() => openEdit(h)} />
          ))}
        </div>
      )}
    </>
  );
}

function StockCard({ h, onClick }) {
  const up = h.currentPrice >= h.avgPrice; // Thai convention: red = up
  const pct = h.avgPrice ? ((h.currentPrice - h.avgPrice) / h.avgPrice) * 100 : 0;
  const history = useMemo(() => buildHistory(h.ticker, h.avgPrice, h.currentPrice), [h.ticker, h.avgPrice, h.currentPrice]);
  const { line, area } = sparkPath(history, 232, 56);
  const color = up ? "#E0524F" : "#3FA772";

  const hasTarget = h.targetPrice > 0 && h.targetPrice !== h.avgPrice;
  let fillPct = 0;
  if (hasTarget) {
    fillPct = clamp((h.currentPrice - h.avgPrice) / (h.targetPrice - h.avgPrice), 0, 1) * 100;
  }

  return (
    <div className="pf-card" onClick={onClick} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}>
      <div className="pf-card-top">
        <div>
          <p className="pf-ticker pf-display">{h.ticker}</p>
          <p className="pf-company">{h.name || "—"}</p>
        </div>
        <div className="pf-card-price">
          <p className="pf-price-now">฿{fmt(h.currentPrice)}</p>
          <p className={`pf-price-pct ${up ? "up" : "down"}`}>
            {up ? "▲" : "▼"} {fmt(Math.abs(pct), 1)}%
          </p>
        </div>
      </div>

      <div className="pf-spark-wrap">
        <svg viewBox="0 0 232 56" width="100%" height="56" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`grad-${h.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#grad-${h.id})`} stroke="none" />
          <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>

      <div className="pf-row"><span>จำนวน</span><b>{fmtInt(h.quantity)} หุ้น</b></div>
      <div className="pf-row"><span>ราคาทุนเฉลี่ย</span><b>฿{fmt(h.avgPrice)}</b></div>
      <div className="pf-row"><span>มูลค่าปัจจุบัน</span><b>฿{fmt(h.quantity * h.currentPrice)}</b></div>

      {hasTarget && (
        <div className="pf-target-wrap">
          <div className="pf-target-label">
            <span><Target size={11} style={{ verticalAlign: -1, marginRight: 3 }} />เป้าหมาย</span>
            <span className="pf-mono">฿{fmt(h.targetPrice)}</span>
          </div>
          <div className="pf-target-track">
            <div className="pf-target-fill" style={{ width: `${fillPct}%` }} />
            <div className="pf-target-marker" style={{ left: `${fillPct}%` }} />
          </div>
        </div>
      )}

      {h.note && <div className="pf-note">{h.note}</div>}
    </div>
  );
}

function EditModal({ modal, onClose, onSave, onDelete, confirmDelete, onCancelDelete, onConfirmDelete }) {
  const [form, setForm] = useState(modal.data);
  const isEdit = modal.mode === "edit";
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="pf-overlay" onClick={onClose}>
      <div className="pf-modal" onClick={(e) => e.stopPropagation()} style={{ position: "relative" }}>
        <div className="pf-modal-head">
          <p className="pf-modal-title pf-display">{isEdit ? "แก้ไขหุ้น" : "เพิ่มหุ้นใหม่"}</p>
          <button className="pf-close" onClick={onClose} aria-label="ปิด"><X size={18} /></button>
        </div>

        <div className="pf-field-row">
          <div className="pf-field">
            <label>ชื่อย่อหุ้น</label>
            <input className="pf-mono-input" placeholder="เช่น PTT" value={form.ticker} onChange={set("ticker")} />
          </div>
          <div className="pf-field">
            <label>จำนวน (หุ้น)</label>
            <input className="pf-mono-input" type="number" placeholder="0" value={form.quantity} onChange={set("quantity")} />
          </div>
        </div>

        <div className="pf-field">
          <label>ชื่อบริษัท</label>
          <input placeholder="เช่น ปตท." value={form.name} onChange={set("name")} />
        </div>

        <div className="pf-field-row">
          <div className="pf-field">
            <label>ราคาทุนเฉลี่ย (บาท)</label>
            <input className="pf-mono-input" type="number" placeholder="0.00" value={form.avgPrice} onChange={set("avgPrice")} />
          </div>
          <div className="pf-field">
            <label>ราคาล่าสุด (กรอกเอง)</label>
            <input className="pf-mono-input" type="number" placeholder="0.00" value={form.currentPrice} onChange={set("currentPrice")} />
          </div>
        </div>

        <div className="pf-field">
          <label>ราคาเป้าหมาย (บาท)</label>
          <input className="pf-mono-input" type="number" placeholder="0.00" value={form.targetPrice} onChange={set("targetPrice")} />
        </div>

        <div className="pf-field">
          <label>แผนการลงทุน / เหตุผล</label>
          <textarea placeholder="เช่น ถือยาวรับปันผล, ทยอยสะสมทุกเดือน, ขายเมื่อถึงเป้าหมาย" value={form.note} onChange={set("note")} />
        </div>

        <div className="pf-modal-actions">
          {isEdit ? (
            <button className="pf-btn pf-btn-danger" onClick={() => onDelete(form.id)}>
              <Trash2 size={14} /> ลบหุ้น
            </button>
          ) : <span />}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="pf-btn" onClick={onClose}>ยกเลิก</button>
            <button className="pf-btn pf-btn-primary" onClick={() => onSave(form)}>
              {isEdit ? "บันทึกการแก้ไข" : "เพิ่มหุ้น"} <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {confirmDelete === form.id && (
          <div className="pf-confirm">
            <p style={{ margin: 0, fontSize: 14 }}>ต้องการลบ {form.ticker} ออกจากพอร์ตใช่หรือไม่?</p>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="pf-btn" onClick={onCancelDelete}>ยกเลิก</button>
              <button className="pf-btn" style={{ background: "var(--up)", borderColor: "var(--up)", color: "#fff" }}
                onClick={() => onConfirmDelete(form.id)}>ลบเลย</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
