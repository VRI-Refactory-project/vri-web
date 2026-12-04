import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, ChevronRight, CircleHelp, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';

import { BrowserNotificationsCard } from '../../components/BrowserNotificationsCard';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ToggleRow } from '../../components/interpreter/settings/ToggleRow';
import { FieldError } from '../../components/FieldError';

import { useAuth } from '../../hooks/useAuth';
import { useFieldErrors } from '../../lib/useFieldErrors';

import { collectErrors, validatePassword, validatePasswordPresent } from '../../lib/validation';

import { describeError } from '../../services/api';
import { changePassword } from '../../services/auth';

import {
  loadNotificationSettings,
  saveNotificationSettings,
} from '../interpreter/notificationSettings';

import type { NotificationSettings } from '../interpreter/settings';

import '../../pages/deaf/SessionsPages.css';
import './StaffPages.css';

type Field = 'current' | 'next' | 'confirm';

type ChatPreference = boolean;

const ORDER: readonly Field[] = ['current', 'next', 'confirm'];

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  sessionRequests: true,
  sessionReminders: true,
  productUpdates: false,
};

/** Staff settings: notifications, password security and account. */
export function StaffSettingsPage() {
  const { login, logout } = useAuth();

  // Password state
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  // Password form visibility
  const [showPasswordForm, setShowPasswordForm] = useState(false);

  // Notification state
  const [notifications, setNotifications] = useState<NotificationSettings>(DEFAULT_NOTIFICATIONS);

  // Chat is local only because the current API has no chat preference.
  const [chatEnabled, setChatEnabled] = useState<ChatPreference>(true);

  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);

  // Load saved notification preferences from the backend.
  useEffect(() => {
    let active = true;

    const loadPreferences = async () => {
      try {
        const saved = await loadNotificationSettings();

        if (active) {
          setNotifications(saved);
        }
      } catch {
        if (active) {
          setNotificationError('Could not load notification preferences. Please refresh the page.');
        }
      } finally {
        if (active) {
          setLoadingNotifications(false);
        }
      }
    };

    void loadPreferences();

    return () => {
      active = false;
    };
  }, []);

  // Password validation
  const errors = collectErrors<Field>({
    current: validatePasswordPresent(current),
    next: validatePassword(next),
    confirm: confirm === next ? undefined : 'Passwords do not match.',
  });

  const { shown, fieldProps, check } = useFieldErrors(errors, ORDER, (name) => `staff-pw-${name}`);

  // Save notification preferences through the existing API.
  const toggleNotification = async (key: keyof NotificationSettings) => {
    if (savingNotifications || loadingNotifications) return;

    const previous = notifications;

    const updated: NotificationSettings = {
      ...previous,
      [key]: !previous[key],
    };

    setNotifications(updated);
    setSavingNotifications(true);
    setNotificationError('');

    try {
      const saved = await saveNotificationSettings(updated);
      setNotifications(saved);
    } catch {
      setNotifications(previous);
      setNotificationError('Could not save this notification preference. Please try again.');
    } finally {
      setSavingNotifications(false);
    }
  };

  // Chat preference currently has no backend field.
  const toggleChat = () => {
    setChatEnabled((previous) => !previous);
  };

  // Change password
  const submit = async (e: FormEvent) => {
    e.preventDefault();

    setError('');
    setDone(false);

    if (!check()) return;

    setSaving(true);

    try {
      // The server signs out every device and returns a fresh session.
      login(await changePassword(current, next));

      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
      setShowPasswordForm(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="staff-settings">
      {/* Page heading */}
      <header className="staff-settings__header">
        <h1>Settings</h1>
        <p>Manage your notifications, security and account preferences.</p>
      </header>

      <div className="staff-settings__sections">
        {/* NOTIFICATIONS */}
        <section
          className="staff-settings__card"
          aria-labelledby="staff-settings-notifications-title"
        >
          <div className="staff-settings__card-heading">
            <h2 id="staff-settings-notifications-title">Notifications</h2>
            <p>Choose what you want to be notified about.</p>
          </div>

          {loadingNotifications ? (
            <div className="staff-settings__loading" role="status">
              Loading notification preferences...
            </div>
          ) : (
            <div className="staff-settings__notification-rows">
              <ToggleRow
                title="Session updates"
                description="Get notified when a session starts, ends or drops."
                on={notifications.sessionReminders}
                onToggle={() => {
                  void toggleNotification('sessionReminders');
                }}
              />

              <ToggleRow
                title="Chat"
                description="Get notified about new chat messages."
                on={chatEnabled}
                onToggle={toggleChat}
              />

              <ToggleRow
                title="Session requests"
                description="Get notified when an interpreter is scheduled for you."
                on={notifications.sessionRequests}
                onToggle={() => {
                  void toggleNotification('sessionRequests');
                }}
              />

              <ToggleRow
                title="System notifications"
                description="Product updates and maintenance notices."
                on={notifications.productUpdates}
                onToggle={() => {
                  void toggleNotification('productUpdates');
                }}
              />
            </div>
          )}

          {notificationError && (
            <p className="staff-settings__notification-error" role="alert">
              {notificationError}
            </p>
          )}

          <p className="staff-settings__notification-note">
            Chat preferences are currently temporary and are not saved to your account because the
            existing API does not support them.
          </p>

          {savingNotifications && (
            <p className="staff-settings__saving" role="status">
              Saving notification preferences...
            </p>
          )}
        </section>

        {/* BROWSER NOTIFICATIONS */}
        <div className="staff-settings__browser-notifications">
          <BrowserNotificationsCard />
        </div>

        {done && (
          <p className="staff-settings__success" role="status">
            Your password has been changed.
          </p>
        )}

        {/* SECURITY */}
        <section className="staff-settings__card" aria-labelledby="staff-settings-security-title">
          <div className="staff-settings__card-heading">
            <h2 id="staff-settings-security-title">Security</h2>
            <p>Manage how your account is protected.</p>
          </div>

          {/* Clickable change password row */}
          <button
            type="button"
            className="staff-settings__action-row"
            aria-expanded={showPasswordForm}
            aria-controls="staff-password-form"
            onClick={() => {
              setShowPasswordForm((previous) => !previous);
              setError('');
              setDone(false);
            }}
          >
            <div className="staff-settings__row-info">
              <h3>Change password</h3>
              <p>Update the password used to sign in.</p>
            </div>

            <span className="staff-settings__action-label">
              {showPasswordForm ? 'Close' : 'Change password'}

              {showPasswordForm ? <ChevronDown size={19} /> : <ChevronRight size={19} />}
            </span>
          </button>

          {/* Password form appears only when requested */}
          {showPasswordForm && (
            <form
              id="staff-password-form"
              className="staff-settings__form"
              onSubmit={submit}
              noValidate
            >
              <div className="sp-field">
                <label htmlFor="staff-pw-current">Current password</label>

                <input
                  {...fieldProps('current')}
                  id="staff-pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />

                <FieldError id="staff-pw-current" message={shown('current')} />
              </div>

              <div className="sp-field">
                <label htmlFor="staff-pw-next">New password</label>

                <input
                  {...fieldProps('next')}
                  id="staff-pw-next"
                  type="password"
                  autoComplete="new-password"
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />

                <FieldError id="staff-pw-next" message={shown('next')} />
              </div>

              <div className="sp-field">
                <label htmlFor="staff-pw-confirm">Confirm new password</label>

                <input
                  {...fieldProps('confirm')}
                  id="staff-pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />

                <FieldError id="staff-pw-confirm" message={shown('confirm')} />
              </div>

              {error && (
                <p className="sp-error" role="alert">
                  {error}
                </p>
              )}

              <div className="staff-settings__form-actions">
                <button
                  type="button"
                  className="staff-settings__button staff-settings__button--secondary"
                  onClick={() => {
                    setShowPasswordForm(false);
                    setCurrent('');
                    setNext('');
                    setConfirm('');
                    setError('');
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="staff-settings__button staff-settings__button--primary"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Update password'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* ACCOUNT */}
        <section className="staff-settings__card" aria-labelledby="staff-settings-account-title">
          <div className="staff-settings__card-heading">
            <h2 id="staff-settings-account-title">Account</h2>
            <p>Manage your session on this device.</p>
          </div>

          <div className="staff-settings__action-row">
            <div className="staff-settings__row-info">
              <h3>Sign out</h3>
              <p>Sign out of SignConnect on this device.</p>
            </div>

            <button
              type="button"
              className="staff-settings__button staff-settings__button--danger"
              onClick={() => setShowSignOutDialog(true)}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </div>

          <ConfirmDialog
            open={showSignOutDialog}
            variant="danger"
            title="Sign out?"
            message="Are you sure you want to sign out of SignConnect on this device?"
            confirmLabel="Sign out"
            cancelLabel="Cancel"
            onConfirm={() => {
              setShowSignOutDialog(false);
              logout();
            }}
            onClose={() => setShowSignOutDialog(false)}
          />
        </section>

        <section className="staff-settings__card" aria-labelledby="staff-settings-help-title">
          <div className="staff-settings__card-heading">
            <h2 id="staff-settings-help-title">Help &amp; Support</h2>
            <p>Quick answers or contact the SignConnect administrators.</p>
          </div>
          <Link
            className="staff-settings__action-row staff-settings__action-row--link"
            to="/dashboard/staff/help"
          >
            <div className="staff-settings__row-info">
              <h3>Open Help &amp; Support</h3>
              <p>Browse answers and get help with your account.</p>
            </div>
            <CircleHelp size={20} aria-hidden="true" />
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </main>
  );
}
