/**
 * Notification templates + budgets (super admin only; blueprint §9,
 * §19). Delivery rates per channel, the message templates list, and
 * the monthly WhatsApp/SMS budget with how much is used.
 *
 * - Edit a template's text (placeholders like {name} are listed
 *   under each template). WhatsApp templates need Meta approval
 *   before use — and again after any change — so the screen says so
 *   next to the save button.
 * - Set the monthly budget per channel (WhatsApp and SMS are the
 *   §9 budgets; push and email caps are optional). At 80% used the
 *   app falls back to push + email and alerts the super admin — the
 *   screen flags any channel at or over 80%.
 *
 * CONTRACT WARNING: the endpoints behind this screen are ASSUMED
 * (see api.ts) and NO Phase 6 lane owns them in schema-mapping.md —
 * in the Phase 5 base, templates are code constants and no budget
 * exists at all. When the backend has not exposed them yet the screen
 * shows "template/budget API not available yet" instead of faking
 * data. Do not treat an empty screen as "no templates".
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import {
  ApiError,
  getNotificationBudgets,
  listNotificationTemplates,
  updateNotificationBudgets,
  updateNotificationTemplate,
} from '../api';
import type { NotificationBudgets, NotificationTemplate } from '../types';
import {
  budgetRows,
  formatBudgetUsage,
  isBudgetNearLimit,
  isEditableTemplate,
  templatePlaceholders,
} from '../format';
import { styles } from '../styles';

export default function NotificationTemplates(): ReactElement {
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [budgets, setBudgets] = useState<NotificationBudgets | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [acting, setActing] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [budgetsUnavailable, setBudgetsUnavailable] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [budgetEdits, setBudgetEdits] = useState({ whatsappMonthly: '', smsMonthly: '', pushMonthly: '', emailMonthly: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setApiUnavailable(false);
    setBudgetsUnavailable(false);
    try {
      const fetched = await listNotificationTemplates();
      setTemplates(fetched);
      setEdits(Object.fromEntries(fetched.map((t) => [t.key, t.text])));
    } catch (err) {
      setTemplates([]);
      if (err instanceof ApiError && err.status === 404) setApiUnavailable(true);
      else setError(err instanceof ApiError ? err.message : 'Could not load templates');
    }
    try {
      const fetchedBudgets = await getNotificationBudgets();
      setBudgets(fetchedBudgets);
      setBudgetEdits({
        whatsappMonthly: fetchedBudgets.whatsappMonthly?.toString() ?? '',
        smsMonthly: fetchedBudgets.smsMonthly?.toString() ?? '',
        pushMonthly: fetchedBudgets.pushMonthly?.toString() ?? '',
        emailMonthly: fetchedBudgets.emailMonthly?.toString() ?? '',
      });
    } catch (err) {
      setBudgets(null);
      if (err instanceof ApiError && err.status === 404) setBudgetsUnavailable(true);
      else setError(err instanceof ApiError ? err.message : 'Could not load budgets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSaveTemplate(template: NotificationTemplate): Promise<void> {
    const text = (edits[template.key] ?? '').trim();
    if (!text) {
      setError('Template text cannot be empty.');
      return;
    }
    if (
      !window.confirm(
        `Save this template text? For WhatsApp templates, Meta approval is needed again after a change.`,
      )
    ) {
      return;
    }
    setActing(true);
    setError('');
    try {
      await updateNotificationTemplate(template.key, { text });
      setNotice(`Template ${template.key} saved.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setActing(false);
    }
  }

  async function onSaveBudgets(): Promise<void> {
    const parsed = {
      whatsappMonthly: budgetEdits.whatsappMonthly === '' ? undefined : Number(budgetEdits.whatsappMonthly),
      smsMonthly: budgetEdits.smsMonthly === '' ? undefined : Number(budgetEdits.smsMonthly),
      pushMonthly: budgetEdits.pushMonthly === '' ? undefined : Number(budgetEdits.pushMonthly),
      emailMonthly: budgetEdits.emailMonthly === '' ? undefined : Number(budgetEdits.emailMonthly),
    };
    if (Object.values(parsed).some((value) => value !== undefined && (!Number.isFinite(value) || value < 0))) {
      setError('Budgets must be amounts in ₹ (0 or more) — leave a field blank to leave it unset.');
      return;
    }
    setActing(true);
    setError('');
    try {
      const saved = await updateNotificationBudgets(parsed);
      setBudgets(saved);
      setNotice('Monthly budgets saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setActing(false);
    }
  }

  return (
    <section>
      <div style={styles.tabs} role="tablist" aria-label="Notifications">
        <button type="button" style={styles.buttonSecondary} onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      <p style={styles.muted}>
        Every message is a stored template with placeholders — no free-form WhatsApp text is sent.
        WhatsApp templates must be approved by Meta before use, and again after any edit. Super
        admin sets a monthly budget for WhatsApp and SMS; at 80% used the app falls back to push +
        email and alerts the super admin.
      </p>

      {notice ? <p style={styles.ok}>{notice}</p> : null}
      {error ? (
        <p style={styles.error}>
          {error}{' '}
          <button type="button" style={styles.buttonSecondary} onClick={() => void load()}>
            Retry
          </button>
        </p>
      ) : null}

      {loading ? (
        <p style={styles.muted}>Loading templates and budgets…</p>
      ) : (
        <div>
          <h3 style={styles.cardTitle}>Message templates</h3>
          {apiUnavailable ? (
            <div style={styles.empty}>
              Template API not available yet — the backend has not exposed the templates endpoints
              (no Phase 6 lane owns them). Templates are currently code constants in the backend;
              nothing here is editable until the endpoints exist.
            </div>
          ) : templates.length === 0 ? (
            <div style={styles.empty}>No templates returned.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {templates.map((template) => {
                const placeholders = templatePlaceholders(template.text);
                const editable = isEditableTemplate(template);
                return (
                  <li key={template.key} style={styles.card}>
                    <h3 style={styles.cardTitle}>
                      {template.key}
                      {template.channels?.length ? <span style={styles.badge}>{template.channels.join(', ')}</span> : null}
                    </h3>
                    <p style={styles.muted}>
                      Placeholders: {placeholders.length > 0 ? placeholders.map((p) => `{${p}}`).join(', ') : 'none'}
                    </p>
                    {editable ? (
                      <div>
                        <label style={styles.label}>
                          Template text
                          <textarea
                            style={styles.textarea}
                            value={edits[template.key] ?? template.text}
                            onChange={(e) =>
                              setEdits((current) => ({ ...current, [template.key]: e.target.value }))
                            }
                          />
                        </label>
                        <div style={styles.row}>
                          <button
                            type="button"
                            style={acting ? styles.buttonDisabled : styles.button}
                            disabled={acting}
                            onClick={() => void onSaveTemplate(template)}
                          >
                            {acting ? 'Working…' : 'Save template'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p style={styles.muted}>{template.text}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <h3 style={styles.cardTitle}>Monthly budgets</h3>
          {budgetsUnavailable ? (
            <div style={styles.empty}>
              Budget API not available yet — the backend has not exposed the budgets endpoint (no
              Phase 6 lane owns it). No budget is set or enforced until the endpoint exists.
            </div>
          ) : budgets ? (
            <div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {budgetRows(budgets).map((row) => (
                  <li key={row.channel} style={styles.card}>
                    <h3 style={styles.cardTitle}>{row.label}</h3>
                    <p style={isBudgetNearLimit(row.used, row.cap) ? styles.error : styles.muted}>
                      {formatBudgetUsage(row.used, row.cap)}
                      {isBudgetNearLimit(row.used, row.cap)
                        ? ' — over 80% used: the app falls back to push + email.'
                        : ''}
                    </p>
                  </li>
                ))}
              </ul>
              <div style={styles.card}>
                <h3 style={{ ...styles.cardTitle, margin: 0 }}>Set monthly budgets (₹)</h3>
                <div style={styles.row}>
                  <label style={{ ...styles.label, margin: 0 }}>
                    WhatsApp
                    <input
                      style={styles.input}
                      inputMode="numeric"
                      value={budgetEdits.whatsappMonthly}
                      onChange={(e) => setBudgetEdits((c) => ({ ...c, whatsappMonthly: e.target.value }))}
                      placeholder="e.g. 2000"
                    />
                  </label>
                  <label style={{ ...styles.label, margin: 0 }}>
                    SMS
                    <input
                      style={styles.input}
                      inputMode="numeric"
                      value={budgetEdits.smsMonthly}
                      onChange={(e) => setBudgetEdits((c) => ({ ...c, smsMonthly: e.target.value }))}
                      placeholder="e.g. 1000"
                    />
                  </label>
                  <label style={{ ...styles.label, margin: 0 }}>
                    Push
                    <input
                      style={styles.input}
                      inputMode="numeric"
                      value={budgetEdits.pushMonthly}
                      onChange={(e) => setBudgetEdits((c) => ({ ...c, pushMonthly: e.target.value }))}
                      placeholder="optional"
                    />
                  </label>
                  <label style={{ ...styles.label, margin: 0 }}>
                    Email
                    <input
                      style={styles.input}
                      inputMode="numeric"
                      value={budgetEdits.emailMonthly}
                      onChange={(e) => setBudgetEdits((c) => ({ ...c, emailMonthly: e.target.value }))}
                      placeholder="optional"
                    />
                  </label>
                </div>
                <div style={styles.row}>
                  <button
                    type="button"
                    style={acting ? styles.buttonDisabled : styles.button}
                    disabled={acting}
                    onClick={() => void onSaveBudgets()}
                  >
                    {acting ? 'Working…' : 'Save budgets'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div style={styles.empty}>Budgets could not be loaded.</div>
          )}
        </div>
      )}
    </section>
  );
}
