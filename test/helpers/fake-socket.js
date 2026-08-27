/**
 * A socket that records what was attached to it, for tests that need to fire
 * connect and disconnect by hand.
 */
const fakeSocket = () => {
  const handlers = {};
  const sent = [];
  let connectCalls = 0;

  return {
    on: (event, handler) => {
      handlers[event] = handler;
    },
    off: (event) => {
      delete handlers[event];
    },
    emit: (event, payload) => sent.push({ event, payload }),
    connect: () => {
      connectCalls += 1;
    },
    /** Raise an event as socket.io would, with its reason where there is one. */
    fire: (event, reason) => handlers[event] && handlers[event](reason),
    /** Whether anything is listening for an event. */
    listensFor: (event) => !!handlers[event],
    /** How many times something asked this socket to reconnect. */
    get connectCalls() {
      return connectCalls;
    },
    /** Every payload emitted, in order. */
    sent,
  };
};

module.exports = { fakeSocket };
