import { NavLink } from 'react-router-dom';
import './Community.css';

export const MESSAGES_PATH = '/dashboard/deaf/messages';
export const COMMUNITY_PATH = '/dashboard/deaf/messages/community';

/** Switches between your conversations and finding people. `unread` is shown beside All Messages. */
export function CommunityTabs({ unread = 0 }: { unread?: number }) {
  return (
    <nav className="cm-tabs" aria-label="Chat sections">
      <NavLink to={MESSAGES_PATH} end>
        All Messages
        {unread > 0 && <span className="cm-tab-count">{unread}</span>}
      </NavLink>
      <NavLink to={COMMUNITY_PATH}>Community Groups</NavLink>
    </nav>
  );
}
