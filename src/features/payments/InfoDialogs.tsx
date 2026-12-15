import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { whole } from '../../services/wallet';

/** The numbers the server gives, so the words always match what is charged. */
export interface Terms {
  rate: number;
  /** Whole UGX in the wallet needed to start a call; 0 when not known yet. */
  minimum: number;
  freeMinutes: number;
  trialCallsLeft: number;
}

function Frame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose(): void;
  children: ReactNode;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="pay-dialog">
        <div className="pay-dialog-head">
          <h2>{title}</h2>
          <button type="button" className="pay-dialog-x" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
        <button
          type="button"
          className="pay-btn pay-btn--primary pay-dialog-main"
          onClick={onClose}
        >
          Got it
        </button>
      </div>
    </Modal>
  );
}

/** The steps of paying for calls, from adding money to withdrawing what is left. */
export function HowItWorksDialog({ terms, onClose }: { terms: Terms; onClose(): void }) {
  const minutes = terms.minimum > 0 && terms.rate > 0 ? Math.round(terms.minimum / terms.rate) : 15;
  return (
    <Frame title="How It Works" onClose={onClose}>
      <ol className="pay-rules">
        <li>Add money to your wallet with MTN or Airtel Money.</li>
        <li>
          Your wallet turns that money into minutes of calls. The number on your wallet is the
          minutes you can still use.
        </li>
        <li>
          Start a call when you have at least {minutes} minutes. Minutes are used only while you are
          in a call.
        </li>
        <li>The call ends if your minutes run out, so add money during a call to keep talking.</li>
        <li>Money you do not use can be withdrawn.</li>
      </ol>
    </Frame>
  );
}

/** What a minute costs and the rules around it. */
export function PricingDialog({ terms, onClose }: { terms: Terms; onClose(): void }) {
  const minimum = terms.minimum || 15 * terms.rate;
  return (
    <Frame title="Pricing & Rules" onClose={onClose}>
      <ul className="pay-rules">
        <li>Calls cost {whole(terms.rate, 'UGX')} a minute, rounded up to the next minute.</li>
        <li>
          You need {whole(minimum, 'UGX')} in your wallet to start a call. Emergency calls always
          work.
        </li>
        <li>
          {terms.trialCallsLeft > 0
            ? `You have ${terms.trialCallsLeft} free trial ${terms.trialCallsLeft === 1 ? 'call' : 'calls'} left, each starting with ${terms.freeMinutes} free minutes`
            : 'Your free trial calls are used up'}
        </li>
        <li>Unused money can be withdrawn.</li>
        <li>A withdrawal waits for approval. The money is on hold until it is sent.</li>
      </ul>
    </Frame>
  );
}
