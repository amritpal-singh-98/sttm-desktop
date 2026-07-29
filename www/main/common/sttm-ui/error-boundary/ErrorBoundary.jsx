import React from 'react';
import PropTypes from 'prop-types';

const remote = require('@electron/remote');

const MAX_AUTO_RETRIES = 3;
const RETRY_DELAY_MS = 250;
// Roll the crash log over at this size, keeping one previous generation, so an
// Akhand Paatth left running for days cannot fill the user's disk with a fault
// that recurs. Post-mortems want the most recent entries, so the newest
// generation is the live file and the older one is what gets discarded.
const MAX_CRASH_LOG_BYTES = 512 * 1024;

/**
 * A render error anywhere in a renderer (the navigator or the viewer deck)
 * otherwise unmounts the whole React tree, leaving a blank white window -- an
 * especially bad failure mode mid-programme. This boundary contains the blast
 * radius, records the full error + component stack for post-mortem, and -- since
 * such faults are often transient -- retries a few times before settling on an
 * unobtrusive fallback.
 *
 * Every fault captured so far has come from the navigator reading the store
 * mid-update, where a stale Immer draft can be revoked under a concurrent
 * re-render (see the note in `GlobalState`); the next render sees fresh state
 * and succeeds. The retry is not specific to that cause, though, and makes no
 * assumption about it.
 *
 * A caught error unmounts the subtree, so the deck loses its scroll state and
 * remounts fresh. `akhandpatt/reading-position` is what lets an Akhand Paatth
 * resume in place rather than restart from the operator's last selection.
 *
 * The crash log is written to `sttm-crash.log` under the app's userData dir so
 * issues that only reproduce on a user's machine can still be diagnosed.
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, retryCount: 0 };
    this.retryTimer = null;
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    const { label } = this.props;
    const { retryCount } = this.state;
    const componentStack = info && info.componentStack ? info.componentStack : '';

    // React already prints the error; add the labelled component stack so the
    // failing subtree is unambiguous in the console and the persisted log.
    // eslint-disable-next-line no-console
    console.error(`[ErrorBoundary:${label}]`, error, componentStack);
    ErrorBoundary.persist(label, error, componentStack);

    // Give transient faults a chance to clear before giving up and showing the
    // fallback, but cap the attempts so a genuinely broken render can't loop.
    if (retryCount < MAX_AUTO_RETRIES) {
      this.retryTimer = setTimeout(() => {
        this.setState((prev) => ({
          hasError: false,
          error: null,
          retryCount: prev.retryCount + 1,
        }));
      }, RETRY_DELAY_MS);
    }
  }

  componentDidUpdate(prevProps, prevState) {
    const { hasError, retryCount } = this.state;
    // A retry that commits without throwing means the fault was transient and
    // has cleared, so hand the budget back. Without this the counter only ever
    // rises, and three unrelated faults recovered hours apart would exhaust it --
    // an Akhand Paatth runs for days. A fault that recurs on the retry render
    // never reaches here, because React unwinds back into `hasError` before this
    // commit completes, so a genuinely broken subtree still stops after
    // MAX_AUTO_RETRIES.
    if (prevState.hasError && !hasError && retryCount > 0) {
      this.retryTimer = null;
      // eslint-disable-next-line react/no-did-update-set-state
      this.setState({ retryCount: 0 });
    }
  }

  componentWillUnmount() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
    }
  }

  static persist(label, error, componentStack) {
    try {
      // eslint-disable-next-line global-require
      const fs = require('fs');
      // eslint-disable-next-line global-require
      const path = require('path');
      const logPath = path.join(remote.app.getPath('userData'), 'sttm-crash.log');
      const entry = `\n[${new Date().toISOString()}] [${label}] ${
        error && error.stack ? error.stack : error
      }\nComponent stack:${componentStack}\n`;
      if (fs.existsSync(logPath) && fs.statSync(logPath).size >= MAX_CRASH_LOG_BYTES) {
        fs.renameSync(logPath, `${logPath}.1`);
      }
      fs.appendFile(logPath, entry, () => {});
    } catch (e) {
      // Never let logging failures compound the original error.
      // eslint-disable-next-line no-console
      console.error('[ErrorBoundary] failed to persist crash log', e);
    }
  }

  render() {
    const { hasError, error, retryCount } = this.state;
    const { children, fallback } = this.props;

    if (hasError && retryCount >= MAX_AUTO_RETRIES) {
      if (fallback) {
        return fallback;
      }
      return (
        <div className="error-boundary-fallback">
          <p>Something went wrong displaying this content.</p>
          {error && error.message ? <pre>{error.message}</pre> : null}
        </div>
      );
    }

    // While retrying (hasError but under the cap) render nothing for a beat, then
    // re-attempt children -- a transient fault clears without user intervention.
    if (hasError) {
      return null;
    }

    return children;
  }
}

ErrorBoundary.propTypes = {
  children: PropTypes.node,
  fallback: PropTypes.node,
  label: PropTypes.string,
};

ErrorBoundary.defaultProps = {
  label: 'app',
};

export default ErrorBoundary;
