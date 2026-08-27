import { SOCKET_SCRIPT_SOURCE } from './api-urls';

const socketScript = () => document.querySelector(`script[src="${SOCKET_SCRIPT_SOURCE}"]`);

const globalInit = {
  // Inject socket.io script
  socket: () => {
    if (socketScript() === null) {
      const script = document.createElement('script');
      script.src = SOCKET_SCRIPT_SOURCE;
      document.body.appendChild(script);
    }
  },

  /**
   * Drop the tag so the next `socket()` fetches again.
   *
   * A fetch that failed leaves a tag behind that never loaded, and `socket()`
   * reads any tag as a request already under way. Without this, one failed
   * attempt would stop the library ever being asked for again.
   */
  forgetSocket: () => {
    const script = socketScript();
    if (script) {
      script.remove();
    }
  },
};

export default globalInit;
