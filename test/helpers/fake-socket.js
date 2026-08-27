/**
 * A socket that records what was attached to it, for tests that need to fire
 * connect and disconnect by hand.
 */
const fakeSocket = () => {
  const handlers = {};
  const sent = [];

  return {
    on: (event, handler) => {
      handlers[event] = handler;
    },
    off: (event) => {
      delete handlers[event];
    },
    emit: (event, payload) => sent.push({ event, payload }),
    /** Raise an event as socket.io would. */
    fire: (event) => handlers[event] && handlers[event](),
    /** Whether anything is listening for an event. */
    listensFor: (event) => !!handlers[event],
    /** Every payload emitted, in order. */
    sent,
  };
};

module.exports = { fakeSocket };
