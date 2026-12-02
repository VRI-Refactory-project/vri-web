import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CallControls } from './CallControls';
import { ChatPanel } from './ChatPanel';

afterEach(cleanup);

const base = {
  micOn: true,
  camOn: true,
  onToggleMic: vi.fn(),
  onToggleCam: vi.fn(),
  onEnd: vi.fn(),
};

describe('CallControls', () => {
  it('lists the microphones, marks the one in use and switches to the one picked', async () => {
    const onPickDevice = vi.fn();
    render(
      <CallControls
        {...base}
        mics={[
          { id: 'a', label: 'Laptop microphone' },
          { id: 'b', label: 'Headset' },
        ]}
        selectedMic="a"
        onPickDevice={onPickDevice}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /choose microphone/i }));
    expect(screen.getByRole('menuitemradio', { name: 'Laptop microphone' })).toBeChecked();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Headset' }));

    expect(onPickDevice).toHaveBeenCalledWith('audio', 'b');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('keeps Chat visible and offers Share Screen from More when supported', async () => {
    const { rerender } = render(<CallControls {...base} onLeave={vi.fn()} />);
    expect(screen.queryByRole('menuitem', { name: /share screen/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^chat$/i })).not.toBeInTheDocument();

    rerender(<CallControls {...base} onShareScreen={vi.fn()} onToggleChat={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitem', { name: /share screen/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^chat$/i })).toBeInTheDocument();
  });

  it('says "Stop Sharing" while sharing and counts unread chat messages', async () => {
    render(
      <CallControls {...base} onShareScreen={vi.fn()} sharing onToggleChat={vi.fn()} unread={3} />,
    );

    expect(screen.getByLabelText('3 unread messages')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /stop sharing/i }));
    expect(screen.getByRole('button', { name: /stop sharing/i })).toBeInTheDocument();
  });

  it('keeps the lobby preview to just the mic and camera buttons', () => {
    render(<CallControls {...base} lobby onToggleChat={vi.fn()} onShareScreen={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /chat/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /share screen/i })).not.toBeInTheDocument();
  });
});

describe('CallControls quality menu', () => {
  it('lists the qualities, marks the one in use and passes on the one picked', async () => {
    const onPickQuality = vi.fn();
    render(<CallControls {...base} quality="auto" onPickQuality={onPickQuality} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Quality' }));
    await userEvent.click(screen.getByRole('button', { name: /quality/i }));
    expect(screen.getByRole('menuitemradio', { name: /auto/i })).toBeChecked();
    await userEvent.click(screen.getByRole('menuitemradio', { name: /data saver/i }));

    expect(onPickQuality).toHaveBeenCalledWith('data_saver');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('is not in the lobby preview', () => {
    render(<CallControls {...base} lobby onPickQuality={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /quality/i })).not.toBeInTheDocument();
  });
});

describe('ChatPanel', () => {
  it('shows the messages and sends what is typed, then clears the box', async () => {
    const onSend = vi.fn();
    render(
      <ChatPanel
        messages={[
          { id: '1', from: 'Amina Okafor', text: 'Hello', mine: false, at: 1 },
          { id: '2', from: 'You', text: 'Hi Amina', mine: true, at: 2 },
        ]}
        onSend={onSend}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Hello')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send message/i })).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Message'), 'Thanks{enter}');

    expect(onSend).toHaveBeenCalledWith('Thanks');
    expect(screen.getByLabelText('Message')).toHaveValue('');
  });

  it('can be closed', async () => {
    const onClose = vi.fn();
    render(<ChatPanel messages={[]} onSend={vi.fn()} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', { name: /close chat/i }));

    expect(onClose).toHaveBeenCalled();
  });

  it('has no More menu when nothing is offered in it', () => {
    render(<CallControls {...base} />);
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });

  it('raises and lowers the hand from the More menu', async () => {
    const onToggleHand = vi.fn();
    const { rerender } = render(<CallControls {...base} onToggleHand={onToggleHand} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: /Raise hand/ }));
    expect(onToggleHand).toHaveBeenCalledTimes(1);

    rerender(<CallControls {...base} onToggleHand={onToggleHand} handRaised />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitemcheckbox', { name: /Lower hand/ })).toBeChecked();
  });

  it('sends a reaction from the More menu and closes it', async () => {
    const onReact = vi.fn();
    render(<CallControls {...base} onReact={onReact} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Send clapping' }));

    expect(onReact).toHaveBeenCalledWith('👏');
    expect(screen.queryByRole('menu', { name: 'More' })).not.toBeInTheDocument();
  });

  it('opens the participants list from the More menu, with the count', async () => {
    const onToggleParticipants = vi.fn();
    render(
      <CallControls {...base} onToggleParticipants={onToggleParticipants} participantCount={3} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /Participants \(3\)/ }));

    expect(onToggleParticipants).toHaveBeenCalledTimes(1);
  });
});

describe('CallControls on a phone', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    // A small screen: the (max-width: 800px) query matches.
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  const everything = {
    ...base,
    onLeave: vi.fn(),
    onShareScreen: vi.fn(),
    onPopOut: vi.fn(),
    onPickQuality: vi.fn(),
    onToggleChat: vi.fn(),
    onToggleCaptions: vi.fn(),
    onToggleHand: vi.fn(),
    onToggleParticipants: vi.fn(),
  };

  it('shows only mic, camera, chat, More and leave on the bar', () => {
    render(<CallControls {...everything} />);

    for (const name of ['Mute', 'Stop Video', 'Chat', 'More', 'Leave Call']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: /share screen/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pop out/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^quality$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /live captions/i })).not.toBeInTheDocument();
  });

  it('toggles the compact Chat button and exposes the open state', async () => {
    everything.onToggleChat.mockClear();
    const { rerender } = render(<CallControls {...everything} chatOpen={false} />);
    const chat = screen.getByRole('button', { name: 'Chat' });

    expect(chat).toHaveAttribute('aria-expanded', 'false');
    expect(chat).toHaveAttribute('aria-controls', 'call-chat-panel');
    await userEvent.click(chat);
    expect(everything.onToggleChat).toHaveBeenCalled();

    rerender(<CallControls {...everything} chatOpen />);
    expect(screen.getByRole('button', { name: 'Chat' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('replaces Chat with a selected More action and closes the sheet', async () => {
    const onShareScreen = vi.fn();
    render(<CallControls {...everything} onShareScreen={onShareScreen} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More options' });
    expect(sheet).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /live captions/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /share screen/i }));

    expect(onShareScreen).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chat' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /share screen/i })).toBeInTheDocument();
  });

  it('picks a video quality from the sheet', async () => {
    const onPickQuality = vi.fn();
    render(<CallControls {...everything} quality="auto" onPickQuality={onPickQuality} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: /data saver/i }));

    expect(onPickQuality).toHaveBeenCalledWith('data_saver');
  });

  it('closes the sheet with Escape', async () => {
    render(<CallControls {...everything} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('leaves from the red button, and ends for everyone from the sheet', async () => {
    const onLeave = vi.fn();
    const onEnd = vi.fn();
    render(<CallControls {...everything} onLeave={onLeave} onEnd={onEnd} canEnd />);

    await userEvent.click(screen.getByRole('button', { name: 'Leave Call' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: /end call for everyone/i }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('never offers to end the call for everyone to someone who cannot', async () => {
    render(<CallControls {...everything} canEnd={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'More' }));

    expect(
      screen.queryByRole('button', { name: /end call for everyone/i }),
    ).not.toBeInTheDocument();
  });

  it('says Unmute and shows the unread count', () => {
    render(<CallControls {...everything} micOn={false} unread={4} />);

    expect(screen.getByRole('button', { name: 'Unmute' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('4 unread messages')).toBeInTheDocument();
  });

  it('has no mic or camera button for a listen-only guest', () => {
    render(<CallControls {...everything} canMic={false} canCam={false} />);

    expect(screen.queryByRole('button', { name: /mute/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /video/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave Call' })).toBeInTheDocument();
  });

  it('keeps the lobby preview to the mic and camera, even on a phone', () => {
    render(<CallControls {...base} lobby onToggleChat={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /chat/i })).not.toBeInTheDocument();
  });
});
