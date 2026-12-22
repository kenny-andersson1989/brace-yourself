import { allMarks, describe, zones, tint } from './trayMarks.js';
import { tr } from './changes.js';
// PDF-rapport att visa tandläkaren: schema, bärtid per skena, anteckningar och foton framifrån.

import { schedule } from './schedule.js';
import { fmtFull, fmtShort, todayStr, fmtDuration, diffDays } from './dates.js';
import { averageBetween, average } from './wear.js';
import * as photos from './photos.js';
import { blobToDataUrl } from './native.js';
import { t } from './i18n.js';

const GREEN = [0, 168, 84];
const INK = [20, 24, 26];
const GREY = [110, 120, 122];

export async function buildReport(state) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const sched = schedule(state);
  const W = 210, M = 16;
  let y = M;

  const text = (t, x, yy, { size = 10, color = INK, bold = false, align } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(String(t), x, yy, align ? { align } : undefined);
  };
  const need = (h) => { if (y + h > 297 - M) { doc.addPage(); y = M; } };

  text('Brace Yourself', M, y + 4, { size: 20, bold: true });
  text(t`Rapport ${fmtFull(todayStr())}`, W - M, y + 4, { size: 10, color: GREY, align: 'right' });
  y += 14;
  doc.setDrawColor(...GREEN); doc.setLineWidth(0.8); doc.line(M, y, W - M, y); y += 9;

  if (sched) {
    const avg7 = average(state, 7);
    const avg30 = average(state, 30);
    const rows = [
      [t('Nuvarande skena'), t`${sched.curIdx + 1} av ${sched.total}`],
      [t('Bytesintervall'), t`${sched.current.interval} dagar`],
      [t('Klart'), `${Math.round(sched.progress * 100)} %`],
      [t('Sista skenan klar'), fmtFull(sched.finishDate)],
      [t('Bärtid, snitt 7 dagar'), avg7 != null ? fmtDuration(avg7) : t('för lite data')],
      [t('Bärtid, snitt 30 dagar'), avg30 != null ? fmtDuration(avg30) : t('för lite data')],
      [t('Mål för bärtid'), t`${state.settings.wearGoal} t per dygn`],
    ];
    for (const [k, v] of rows) {
      text(k, M, y, { color: GREY }); text(v, M + 60, y, { bold: true }); y += 6;
    }
    y += 6;

    text(t('Skenor'), M, y, { size: 13, bold: true }); y += 7;
    const cols = [M, M + 16, M + 42, M + 68, M + 84, M + 108, M + 124];
    const head = ['Skena', 'Start', 'Slut', 'Dagar', 'Bärtid', 'Ömhet', 'Anteckning'].map((h) => t(h));
    head.forEach((h, i) => text(h, cols[i], y, { size: 8, color: GREY, bold: true }));
    y += 2; doc.setDrawColor(220); doc.setLineWidth(0.2); doc.line(M, y, W - M, y); y += 4.5;

    const before = sched.list.filter((it) => it.status === 'done' && !it.start);
    if (before.length) {
      text(before.length === 1 ? `${before[0].idx + 1}` : `${before[0].idx + 1}–${before[before.length - 1].idx + 1}`, cols[0], y, { size: 9 });
      text(t('Använda innan appen började användas'), cols[1], y, { size: 9, color: GREY });
      y += 5.5;
    }
    for (const it of sched.list) {
      if (it.status === 'done' && !it.start) continue;
      if (it.status === 'upcoming' && it.idx > sched.curIdx + 3) continue;
      need(6);
      const note = state.notes[it.idx] || {};
      const end = it.status === 'current' ? todayStr() : it.end;
      const wear = it.start && end ? averageBetween(state, it.start, end) : null;
      const cells = [
        `${it.idx + 1}${it.phaseName !== 'Behandling' ? ' *' : ''}`,
        it.start ? fmtShort(it.start) : '–',
        it.status === 'current' ? t('pågår') : it.end ? fmtShort(it.end) : '–',
        it.start && it.end && it.status !== 'upcoming' ? String(diffDays(it.start, it.status === 'current' ? todayStr() : it.end)) : '',
        wear != null ? (wear / 3600000).toFixed(1).replace('.', ',') + ' t' : '',
        note.sore ? `${note.sore}/5` : '',
        [note.fit && t({ bra: 'Sitter bra', tryck: 'Trycker', glapp: 'Glappar' }[note.fit]), note.text].filter(Boolean).join('. '),
      ];
      const weight = it.status === 'current';
      cells.forEach((c, i) => {
        if (i === 6) {
          const lines = doc.splitTextToSize(c, W - M - cols[6]).slice(0, 2);
          text(lines.join('\n'), cols[i], y, { size: 8, color: INK });
        } else text(c, cols[i], y, { size: 9, bold: weight, color: it.status === 'upcoming' ? GREY : INK });
      });
      y += c6Height(doc, cells[6], W - M - cols[6]);
    }
    const marked=sched.list.flatMap(it=>allMarks(state.notes[it.idx]).map(m=>({...m,idx:it.idx})));
    if(marked.length){
      need(25);
      y+=8;
      text(tr('Markerade områden','Marked areas'),M,y,{bold:true});
      y+=8;
      for(const m of marked){
        need(13);
        if(y===M)y+=6;
        // Frontal arch diagram, with the patient's right on the left.
        zones.forEach((id,i)=>{
          const active=id===m.id;
          doc.setFillColor(...(active?tint(m).slice(0,3):[207,216,220]));
          doc.circle(M+2+i*3.4,y+2-.75*(i-3)**2,active?1.6:1.15,'F');
        });
        text(t('Skena')+' '+(m.idx+1)+'   '+describe(m),M+29,y,{size:9});
        y+=12;
      }
    }
    if (state.phases.length > 1) { y += 2; text(t('* extra omgång'), M, y, { size: 8, color: GREY }); y += 4; }
  }

  if (state.appointments.length) {
    y += 6; need(20);
    text(t('Tandläkarbesök'), M, y, { size: 13, bold: true }); y += 7;
    for (const a of [...state.appointments].sort((p, q) => (p.date < q.date ? -1 : 1))) {
      need(6);
      text(`${fmtFull(a.date)}${a.time ? ' ' + a.time : ''}`, M, y, { size: 9 });
      text([a.title, a.note].filter(Boolean).join(' – '), M + 50, y, { size: 9 });
      y += 5.5;
    }
  }

  // Foton framifrån, ett per skena.
  const all = (await photos.all()).filter((p) => p.angle === 'front');
  const perIdx = new Map();
  for (const p of all) perIdx.set(p.idx, p);
  if (perIdx.size) {
    doc.addPage(); y = M;
    text(t('Foton framifrån'), M, y + 4, { size: 13, bold: true }); y += 12;
    const cw = (W - 2 * M - 8) / 3, ch = cw * 0.75;
    let col = 0;
    for (const [idx, p] of perIdx) {
      if (col === 0) need(ch + 10);
      const b = await photos.blob(p.id);
      if (!b) continue;
      const dataUrl = await blobToDataUrl(b);
      const img = await photos.loadImage(dataUrl);
      const x = M + col * (cw + 4);
      // Beskär till 4:3 i mitten.
      const r = img.width / img.height;
      const c = document.createElement('canvas');
      c.width = 600; c.height = 450;
      const g = c.getContext('2d');
      const sw = r > 4 / 3 ? img.height * 4 / 3 : img.width;
      const sh = r > 4 / 3 ? img.height : img.width * 3 / 4;
      g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, 600, 450);
      doc.addImage(c.toDataURL('image/jpeg', 0.8), 'JPEG', x, y, cw, ch);
      text(t`Skena ${idx + 1} · ${fmtShort(p.date)}`, x, y + ch + 4, { size: 8, color: GREY });
      col++;
      if (col === 3) { col = 0; y += ch + 10; }
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    text(t('Brace Yourself ersätter inte råd från din tandläkare.'), M, 297 - 8, { size: 7, color: GREY });
    text(`${i} / ${pages}`, W - M, 297 - 8, { size: 7, color: GREY, align: 'right' });
  }
  return doc.output('blob');
}

function c6Height(doc, s, width) {
  if (!s) return 5.5;
  doc.setFontSize(8);
  const n = Math.min(2, doc.splitTextToSize(s, width).length);
  return n > 1 ? 9 : 5.5;
}
