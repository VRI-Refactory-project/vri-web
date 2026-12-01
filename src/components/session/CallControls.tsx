import { useEffect, useState } from 'react';
import {
  Captions,
  ChevronUp,
  Ellipsis,
  EllipsisVertical,
  Hand,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  PictureInPicture2,
  Signal,
  Video,
  VideoOff,
  Users,
} from 'lucide-react';
import { REACTIONS } from '../../features/session/reactions';
import type { MediaDevice } from '../../features/session/useLocalMedia';
import {
  QUALITY_ORDER,
  QUALITY_PRESETS,
  type VideoQualityChoice,
} from '../../features/session/videoQuality';

interface Props {
  micOn: boolean;
  camOn: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onEnd: () => void;
  /** Leave the call but keep the session going for the others. Everyone gets this button. */
  onLeave?: () => void;
  /** Only the person who started the session can end it for everyone; others only see Leave. */
  canEnd?: boolean;
  /** The lobby preview only has the mic and camera buttons. */
  lobby?: boolean;
  /** False for "Listen only": no Mute button at all. */
  canMic?: boolean;
  /** False for "Audio only" and "Listen only": no Video button at all. */
  canCam?: boolean;
  /** The microphones and cameras to pick from, and which one is in use. */
  mics?: MediaDevice[];
  cams?: MediaDevice[];
  selectedMic?: string | null;
  selectedCam?: string | null;
  onPickDevice?: (kind: 'audio' | 'video', deviceId: string) => void;
  /** Share screen. Leave out to hide the button. */
  onShareScreen?: () => void;
  sharing?: boolean;
  /** Float the call above other tabs (picture-in-picture). Leave out where the browser cannot. */
  onPopOut?: () => void;
  poppedOut?: boolean;
  /** Video quality. Leave out to hide the button. */
  quality?: VideoQualityChoice;
  onPickQuality?: (choice: VideoQualityChoice) => void;
  /** Chat. Leave out to hide the button. */
  onToggleChat?: () => void;
  chatOpen?: boolean;
  unread?: number;
  onToggleCaptions?: () => void;
  captionsOn?: boolean;
  /** The "More" menu: raise hand, reactions and the participants list. Leave out to keep it off. */
  onToggleHand?: () => void;
  handRaised?: boolean;
  onReact?: (emoji: string) => void;
  onToggleParticipants?: () => void;
  participantCount?: number;
}

interface DeviceMenuProps {
  label: string;
  devices: MediaDevice[];
  selected?: string | null;
  onPick: (deviceId: string) => void;
}

/** The small arrow beside Mute / Video that lists the devices to pick from. */
function DeviceMenu({ label, devices, selected, onPick }: DeviceMenuProps) {
  const [open, setOpen] = useState(false);
  if (devices.length === 0) return null;
  return (
    <div className="cc__menu-wrap">
      <button
        type="button"
        className="cc__chevron"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronUp size={14} />
      </button>
      {open && (
        <ul className="cc__menu" role="menu" aria-label={label}>
          {devices.map((device) => (
            <li key={device.id} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={device.id === selected}
                className={device.id === selected ? 'is-selected' : undefined}
                onClick={() => {
                  onPick(device.id);
                  setOpen(false);
                }}
              >
                {device.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Quality": a button that opens the list of video qualities to choose from. */
function QualityMenu({
  quality,
  onPick,
}: {
  quality: VideoQualityChoice;
  onPick: (choice: VideoQualityChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cc__menu-wrap">
      <button
        type="button"
        className="cc__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="cc__icon">
          <Signal size={18} />
        </span>
        Quality
      </button>
      {open && (
        <ul className="cc__menu" role="menu" aria-label="Video quality">
          {QUALITY_ORDER.map((choice) => (
            <li key={choice} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={choice === quality}
                className={choice === quality ? 'is-selected' : undefined}
                onClick={() => {
                  onPick(choice);
                  setOpen(false);
                }}
              >
                {QUALITY_PRESETS[choice].label}
                <small className="cc__hint">{QUALITY_PRESETS[choice].hint}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface MoreMenuProps {
  onToggleHand?: () => void;
  handRaised?: boolean;
  onReact?: (emoji: string) => void;
  onToggleParticipants?: () => void;
  participantCount?: number;
  actions?: Array<{ label: string; onSelect: () => void; selected?: boolean }>;
}

/** "More": raise or lower your hand, send a reaction, and open the participants list. */
function MoreMenu({
  onToggleHand,
  handRaised,
  onReact,
  onToggleParticipants,
  participantCount,
  actions = [],
}: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div className="cc__menu-wrap">
      <button
        type="button"
        className="cc__btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="cc__icon">
          <Ellipsis size={18} />
        </span>
        More
      </button>
      {open && (
        <ul className="cc__menu" role="menu" aria-label="More">
          {onReact && (
            <li role="none" className="cc__reactions">
              {REACTIONS.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  role="menuitem"
                  aria-label={`Send ${r.label}`}
                  title={r.label}
                  onClick={() => {
                    onReact(r.emoji);
                    close();
                  }}
                >
                  {r.emoji}
                </button>
              ))}
            </li>
          )}
          {onToggleHand && (
            <li role="none">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(handRaised)}
                onClick={() => {
                  onToggleHand();
                  close();
                }}
              >
                <Hand size={16} /> {handRaised ? 'Lower hand' : 'Raise hand'}
              </button>
            </li>
          )}
          {onToggleParticipants && (
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleParticipants();
                  close();
                }}
              >
                <Users size={16} /> Participants
                {participantCount !== undefined && ` (${participantCount})`}
              </button>
            </li>
          )}
          {actions.map((action) => (
            <li role="none" key={action.label}>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  action.onSelect();
                  close();
                }}
              >
                {action.label}
                {action.selected ? ' (on toolbar)' : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Phones and small tablets get the short bar (the call layout switches at the same width). */
const COMPACT_QUERY = '(max-width: 800px)';

function useCompactScreen(): boolean {
  const [compact, setCompact] = useState(() => window.matchMedia?.(COMPACT_QUERY).matches ?? false);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mediaQuery = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);
  return compact;
}

/**
 * The bar under the call. On a computer it shows every button. On a phone it is a short bar like
 * Google Meet's (mic, camera, chat, More, leave), and everything else sits under More.
 */
export function CallControls(props: Props) {
  const compact = useCompactScreen();
  return compact && !props.lobby ? <CompactControls {...props} /> : <FullControls {...props} />;
}

/** The phone version: five round buttons, and a sheet that slides up from More. */
function CompactControls({
  micOn,
  camOn,
  onToggleMic,
  onToggleCam,
  onEnd,
  onLeave,
  canEnd = true,
  canMic = true,
  canCam = true,
  mics = [],
  cams = [],
  selectedMic,
  selectedCam,
  onPickDevice,
  onShareScreen,
  sharing,
  onPopOut,
  poppedOut,
  quality = 'auto',
  onPickQuality,
  onToggleChat,
  chatOpen,
  unread = 0,
  onToggleHand,
  handRaised,
  onReact,
  onToggleParticipants,
  participantCount,
  onToggleCaptions,
  captionsOn,
}: Props) {
  const [toolbarItem, setToolbarItem] = useState<
    'chat' | 'share' | 'popout' | 'quality' | 'captions'
  >('chat');
  const [sheetOpen, setSheetOpen] = useState(false);
  const close = () => setSheetOpen(false);
  // Pick something in the sheet, and the sheet goes away.
  const run = (action: () => void) => () => {
    action();
    close();
  };

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  // The red button is Leave. Where there is no Leave, it is End Call.
  const redAction = onLeave ?? onEnd;
  const redLabel = onLeave ? 'Leave Call' : 'End Call';

  return (
    <>
      <div className="cc cc--compact" role="toolbar" aria-label="Call controls">
        {canMic && (
          <button
            type="button"
            className="cc__round"
            onClick={onToggleMic}
            aria-pressed={!micOn}
            aria-label={micOn ? 'Mute' : 'Unmute'}
          >
            {micOn ? <Mic size={22} /> : <MicOff size={22} />}
          </button>
        )}
        {canCam && (
          <button
            type="button"
            className="cc__round"
            onClick={onToggleCam}
            aria-pressed={!camOn}
            aria-label={camOn ? 'Stop Video' : 'Start Video'}
          >
            {camOn ? <Video size={22} /> : <VideoOff size={22} />}
          </button>
        )}
        {toolbarItem !== 'chat' && (
          <button
            type="button"
            className="cc__round"
            aria-label={
              toolbarItem === 'share'
                ? sharing
                  ? 'Stop sharing'
                  : 'Share screen'
                : toolbarItem === 'popout'
                  ? poppedOut
                    ? 'Pop in'
                    : 'Pop out'
                  : toolbarItem === 'quality'
                    ? 'Quality'
                    : captionsOn
                      ? 'Turn captions off'
                      : 'Live captions'
            }
            aria-pressed={
              toolbarItem === 'share'
                ? Boolean(sharing)
                : toolbarItem === 'popout'
                  ? Boolean(poppedOut)
                  : toolbarItem === 'captions'
                    ? Boolean(captionsOn)
                    : undefined
            }
            onClick={() => {
              if (toolbarItem === 'share') onShareScreen?.();
              else if (toolbarItem === 'popout') onPopOut?.();
              else if (toolbarItem === 'quality') setSheetOpen(true);
              else onToggleCaptions?.();
            }}
          >
            {toolbarItem === 'share' ? (
              <MonitorUp size={22} />
            ) : toolbarItem === 'popout' ? (
              <PictureInPicture2 size={22} />
            ) : toolbarItem === 'quality' ? (
              <Signal size={22} />
            ) : (
              <Captions size={22} />
            )}
          </button>
        )}
        {toolbarItem === 'chat' && onToggleChat && (
          <button
            type="button"
            className="cc__round"
            onClick={onToggleChat}
            aria-pressed={Boolean(chatOpen)}
            aria-expanded={Boolean(chatOpen)}
            aria-controls="call-chat-panel"
            aria-label="Chat"
          >
            <MessageSquare size={22} />
            {unread > 0 && (
              <span className="cc__badge" aria-label={`${unread} unread messages`}>
                {unread}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          className="cc__round"
          aria-label="More"
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen((open) => !open)}
        >
          <EllipsisVertical size={22} />
        </button>
        <button
          type="button"
          className="cc__round cc__round--end"
          aria-label={redLabel}
          onClick={redAction}
        >
          <PhoneOff size={22} />
        </button>
      </div>

      {sheetOpen && (
        <>
          <div className="cc-sheet__backdrop" onClick={close} aria-hidden="true" />
          <div className="cc-sheet" role="dialog" aria-modal="true" aria-label="More options">
            <div className="cc-sheet__grab" aria-hidden="true" />

            {onReact && (
              <div className="cc-sheet__emoji">
                {REACTIONS.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    aria-label={`Send ${r.label}`}
                    title={r.label}
                    onClick={run(() => onReact(r.emoji))}
                  >
                    {r.emoji}
                  </button>
                ))}
              </div>
            )}

            {onToggleHand && (
              <button
                type="button"
                className="cc-sheet__item"
                aria-pressed={Boolean(handRaised)}
                onClick={run(onToggleHand)}
              >
                <Hand size={20} /> {handRaised ? 'Lower hand' : 'Raise hand'}
              </button>
            )}
            {onToggleParticipants && (
              <button type="button" className="cc-sheet__item" onClick={run(onToggleParticipants)}>
                <Users size={20} /> Participants
                {participantCount !== undefined && ` (${participantCount})`}
              </button>
            )}
            {onToggleChat && toolbarItem !== 'chat' && (
              <button
                type="button"
                className="cc-sheet__item"
                onClick={run(() => {
                  setToolbarItem('chat');
                  onToggleChat();
                })}
              >
                <MessageSquare size={20} /> Chat
              </button>
            )}
            {onShareScreen && (
              <button
                type="button"
                className="cc-sheet__item"
                aria-pressed={Boolean(sharing)}
                onClick={run(() => {
                  setToolbarItem('share');
                  onShareScreen();
                })}
              >
                <MonitorUp size={20} /> {sharing ? 'Stop sharing' : 'Share screen'}
              </button>
            )}
            {onPopOut && (
              <button
                type="button"
                className="cc-sheet__item"
                aria-pressed={Boolean(poppedOut)}
                onClick={run(() => {
                  setToolbarItem('popout');
                  onPopOut();
                })}
              >
                <PictureInPicture2 size={20} /> {poppedOut ? 'Pop in' : 'Pop out'}
              </button>
            )}
            {onToggleCaptions && (
              <button
                type="button"
                className="cc-sheet__item"
                aria-pressed={Boolean(captionsOn)}
                onClick={run(() => {
                  setToolbarItem('captions');
                  onToggleCaptions();
                })}
              >
                <Captions size={20} /> {captionsOn ? 'Turn captions off' : 'Live captions'}
              </button>
            )}

            {onPickQuality && (
              <>
                <h3>Video quality</h3>
                {QUALITY_ORDER.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className={`cc-sheet__item${choice === quality ? ' is-selected' : ''}`}
                    aria-pressed={choice === quality}
                    onClick={run(() => {
                      setToolbarItem('quality');
                      onPickQuality(choice);
                    })}
                  >
                    <Signal size={20} />
                    <span>
                      {QUALITY_PRESETS[choice].label}
                      <small className="cc-sheet__hint">{QUALITY_PRESETS[choice].hint}</small>
                    </span>
                  </button>
                ))}
              </>
            )}

            {onPickDevice && mics.length > 1 && (
              <>
                <h3>Microphone</h3>
                {mics.map((device) => (
                  <button
                    key={device.id}
                    type="button"
                    className={`cc-sheet__item${device.id === selectedMic ? ' is-selected' : ''}`}
                    aria-pressed={device.id === selectedMic}
                    onClick={run(() => onPickDevice('audio', device.id))}
                  >
                    <Mic size={20} /> {device.label}
                  </button>
                ))}
              </>
            )}
            {onPickDevice && cams.length > 1 && (
              <>
                <h3>Camera</h3>
                {cams.map((device) => (
                  <button
                    key={device.id}
                    type="button"
                    className={`cc-sheet__item${device.id === selectedCam ? ' is-selected' : ''}`}
                    aria-pressed={device.id === selectedCam}
                    onClick={run(() => onPickDevice('video', device.id))}
                  >
                    <Video size={20} /> {device.label}
                  </button>
                ))}
              </>
            )}

            {/* The person who started the session can still end it for everyone. */}
            {canEnd && onLeave && (
              <button
                type="button"
                className="cc-sheet__item cc-sheet__item--danger"
                onClick={run(onEnd)}
              >
                <PhoneOff size={20} /> End call for everyone
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** The computer version keeps call essentials visible and puts optional actions under More. */
function FullControls({
  micOn,
  camOn,
  onToggleMic,
  onToggleCam,
  onEnd,
  onLeave,
  canEnd = true,
  lobby,
  canMic = true,
  canCam = true,
  mics = [],
  cams = [],
  selectedMic,
  selectedCam,
  onPickDevice,
  onShareScreen,
  sharing,
  onPopOut,
  poppedOut,
  quality = 'auto',
  onPickQuality,
  onToggleChat,
  chatOpen,
  unread = 0,
  onToggleHand,
  handRaised,
  onReact,
  onToggleParticipants,
  participantCount,
  onToggleCaptions,
  captionsOn,
}: Props) {
  const [toolbarItem, setToolbarItem] = useState<
    'chat' | 'share' | 'popout' | 'quality' | 'captions'
  >('chat');
  return (
    <div className="cc" role="toolbar" aria-label="Call controls">
      {canMic && (
        <div className="cc__group">
          <button type="button" className="cc__btn" onClick={onToggleMic} aria-pressed={!micOn}>
            <span className="cc__icon">{micOn ? <Mic size={18} /> : <MicOff size={18} />}</span>
            {micOn ? 'Mute' : 'Unmute'}
          </button>
          {onPickDevice && (
            <DeviceMenu
              label="Choose microphone"
              devices={mics}
              selected={selectedMic}
              onPick={(id) => onPickDevice('audio', id)}
            />
          )}
        </div>
      )}
      {canCam && (
        <div className="cc__group">
          <button type="button" className="cc__btn" onClick={onToggleCam} aria-pressed={!camOn}>
            <span className="cc__icon">{camOn ? <Video size={18} /> : <VideoOff size={18} />}</span>
            {camOn ? 'Stop Video' : 'Start Video'}
          </button>
          {onPickDevice && (
            <DeviceMenu
              label="Choose camera"
              devices={cams}
              selected={selectedCam}
              onPick={(id) => onPickDevice('video', id)}
            />
          )}
        </div>
      )}
      {!lobby && (
        <>
          {onShareScreen && toolbarItem === 'share' && (
            <button
              type="button"
              className="cc__btn"
              onClick={onShareScreen}
              aria-pressed={Boolean(sharing)}
            >
              <span className="cc__icon">
                <MonitorUp size={18} />
              </span>
              {sharing ? 'Stop Sharing' : 'Share Screen'}
            </button>
          )}
          {onPopOut && toolbarItem === 'popout' && (
            <button
              type="button"
              className="cc__btn"
              onClick={onPopOut}
              aria-pressed={Boolean(poppedOut)}
            >
              <span className="cc__icon">
                <PictureInPicture2 size={18} />
              </span>
              {poppedOut ? 'Pop in' : 'Pop out'}
            </button>
          )}
          {onPickQuality && toolbarItem === 'quality' && (
            <QualityMenu quality={quality} onPick={onPickQuality} />
          )}
          {onToggleCaptions && toolbarItem === 'captions' && (
            <button
              type="button"
              className="cc__btn"
              onClick={onToggleCaptions}
              aria-pressed={Boolean(captionsOn)}
            >
              <span className="cc__icon">
                <Captions size={18} />
              </span>
              {captionsOn ? 'Captions on' : 'Live Captions'}
            </button>
          )}
          {onToggleChat && toolbarItem === 'chat' && (
            <button
              type="button"
              className="cc__btn"
              onClick={onToggleChat}
              aria-pressed={Boolean(chatOpen)}
              aria-expanded={Boolean(chatOpen)}
              aria-controls="call-chat-panel"
            >
              <span className="cc__icon">
                <MessageSquare size={18} />
                {unread > 0 && (
                  <span className="cc__badge" aria-label={`${unread} unread messages`}>
                    {unread}
                  </span>
                )}
              </span>
              Chat
            </button>
          )}
          {onLeave && (
            // Anyone who cannot end the call for everyone gets Leave in red, like End Call.
            <button
              type="button"
              className={canEnd ? 'cc__btn' : 'cc__btn cc__btn--end'}
              onClick={onLeave}
            >
              <span className="cc__icon">
                <LogOut size={18} />
              </span>
              Leave Call
            </button>
          )}
          {canEnd && (
            <button type="button" className="cc__btn cc__btn--end" onClick={onEnd}>
              <span className="cc__icon">
                <PhoneOff size={20} />
              </span>
              End Call
            </button>
          )}
          {(onToggleHand ||
            onReact ||
            onToggleParticipants ||
            onShareScreen ||
            onPopOut ||
            onPickQuality ||
            onToggleCaptions ||
            onToggleChat) && (
            <MoreMenu
              onToggleHand={onToggleHand}
              handRaised={handRaised}
              onReact={onReact}
              onToggleParticipants={onToggleParticipants}
              participantCount={participantCount}
              actions={[
                ...(onToggleChat && toolbarItem !== 'chat'
                  ? [
                      {
                        label: 'Chat',
                        onSelect: () => {
                          setToolbarItem('chat');
                          onToggleChat();
                        },
                      },
                    ]
                  : []),
                ...(onShareScreen
                  ? [
                      {
                        label: sharing ? 'Stop sharing' : 'Share screen',
                        selected: toolbarItem === 'share',
                        onSelect: () => {
                          setToolbarItem('share');
                          onShareScreen();
                        },
                      },
                    ]
                  : []),
                ...(onPopOut
                  ? [
                      {
                        label: poppedOut ? 'Pop in' : 'Pop out',
                        selected: toolbarItem === 'popout',
                        onSelect: () => {
                          setToolbarItem('popout');
                          onPopOut();
                        },
                      },
                    ]
                  : []),
                ...(onPickQuality
                  ? [
                      {
                        label: 'Quality',
                        selected: toolbarItem === 'quality',
                        onSelect: () => setToolbarItem('quality'),
                      },
                    ]
                  : []),
                ...(onToggleCaptions
                  ? [
                      {
                        label: captionsOn ? 'Turn captions off' : 'Live captions',
                        selected: toolbarItem === 'captions',
                        onSelect: () => {
                          setToolbarItem('captions');
                          onToggleCaptions();
                        },
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
