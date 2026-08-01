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
 * otherwise unmounts the whole React tree and leaves a blank window. This
 * boundary limits the failure to its subtree, records the error and component
 * stack, and attempts a bounded number of remounts before showing a fallback.
 * A remount gives the child tree another opportunity to render from current
 * state without assuming a cause for the error.
 *
 * A caught error unmounts the subtree, so the deck loses its scroll state and
 * remounts fresh. `akhandpatt/reading-position` holds the position in module
 * state, so a fault caught by the viewer's own boundary resumes in place. A
 * fault caught by the navigator's boundary recreates the `<webview>` that hosts
 * the preview deck, which reloads `viewer.html` into a new JavaScript context
 * and loses that module state, so the reading restarts from the operator's last
 * selection. That is still a recovery: without a boundary a render fault in
 * either renderer leaves a blank window and no reading at all.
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

    // Remount the children before showing the fallback, but cap the attempts so
    // a render that keeps failing cannot loop.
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
    // A retry that commits without throwing has succeeded, so reset the budget.
    // Otherwise errors separated across the process lifetime would consume it.
    // A retry that throws does not reach this commit because React unwinds back
    // into `hasError`, so repeated failures still stop after MAX_AUTO_RETRIES.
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

    // While under the retry cap, render nothing until the timer remounts the
    // children.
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
