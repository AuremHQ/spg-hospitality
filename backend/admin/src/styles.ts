/** Inline styles shared by the admin views (no bundler/CSS pipeline yet). */
import type { CSSProperties } from 'react';

export const NAVY = '#002E50';
export const GOLD = '#B08D3E';

export const styles: Record<string, CSSProperties> = {
  page: { maxWidth: 960, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif', color: '#1A2B3C' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' },
  title: { fontFamily: 'Georgia, serif', color: NAVY, margin: '0 0 4px', fontSize: 28 },
  sub: { color: '#6B7A8A', margin: '0 0 24px' },
  tabs: { display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  tab: { padding: '8px 14px', borderRadius: 8, border: '1px solid #E3DDD2', background: '#fff', cursor: 'pointer', fontSize: 14 },
  tabActive: { padding: '8px 14px', borderRadius: 8, border: `1px solid ${NAVY}`, background: NAVY, color: '#fff', cursor: 'pointer', fontSize: 14 },
  card: { border: '1px solid #E3DDD2', borderRadius: 12, padding: 16, marginBottom: 12, background: '#fff' },
  cardTitle: { margin: '0 0 4px', fontSize: 17 },
  muted: { color: '#6B7A8A', margin: '4px 0' },
  detail: { border: `1px solid ${NAVY}`, borderRadius: 12, padding: 20, marginTop: 16, background: '#FAF9F5' },
  detailTitle: { margin: '0 0 8px', fontSize: 20, fontFamily: 'Georgia, serif', color: NAVY },
  row: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 },
  button: { padding: '10px 18px', borderRadius: 8, border: 0, background: NAVY, color: '#fff', cursor: 'pointer', fontSize: 15 },
  buttonApprove: { padding: '10px 18px', borderRadius: 8, border: 0, background: '#1E7B4D', color: '#fff', cursor: 'pointer', fontSize: 15 },
  buttonReject: { padding: '10px 18px', borderRadius: 8, border: '1px solid #B42318', background: '#fff', color: '#B42318', cursor: 'pointer', fontSize: 15 },
  buttonSecondary: { padding: '10px 18px', borderRadius: 8, border: '1px solid #E3DDD2', background: '#fff', cursor: 'pointer', fontSize: 15 },
  buttonDisabled: { padding: '10px 18px', borderRadius: 8, border: 0, background: '#9AA7B4', color: '#fff', fontSize: 15 },
  input: { width: '100%', boxSizing: 'border-box', minHeight: 48, border: '1px solid #E3DDD2', borderRadius: 8, padding: '10px 12px', fontSize: 15, fontFamily: 'inherit' },
  textarea: { width: '100%', boxSizing: 'border-box', border: '1px solid #E3DDD2', borderRadius: 8, padding: '10px 12px', fontSize: 15, fontFamily: 'inherit', minHeight: 72 },
  error: { color: '#B42318', background: '#FDECEA', border: '1px solid #F5C6C2', borderRadius: 8, padding: 12, marginBottom: 12 },
  ok: { color: '#1E7B4D', background: '#E6F4EA', border: '1px solid #A8D5B5', borderRadius: 8, padding: 12, marginBottom: 12 },
  empty: { border: '1px dashed #C9C2B4', borderRadius: 12, padding: 24, textAlign: 'center', color: '#6B7A8A' },
  label: { display: 'block', fontSize: 13, margin: '16px 0 6px' },
  list: { listStyle: 'none', padding: 0, margin: 0 },
  listItem: { padding: '6px 0', borderBottom: '1px solid #F0EDE6' },
  badge: { display: 'inline-block', padding: '2px 8px', borderRadius: 999, background: '#EDE9E0', fontSize: 12, marginLeft: 8 },
};
