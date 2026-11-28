const fs = require('fs');
const request = require('request');
const progress = require('request-progress');

// Downloads url to dest. Resolves once the file is written; rejects, and removes what
// was written, if the server answers with an error, the connection fails, or nothing
// arrives for idleTimeout ms. Without that timeout a connection that goes quiet is
// waited on forever.
const downloadFile = (url, dest, { idleTimeout = 30000, onProgress = () => {} } = {}) =>
  new Promise((resolve, reject) => {
    const req = request({ url, timeout: idleTimeout });
    const out = fs.createWriteStream(dest);
    let failed = false;

    const fail = (err) => {
      if (failed) return;
      failed = true;
      req.abort();
      // Windows can't delete a file that is still open
      out.once('close', () => fs.rm(dest, { force: true }, () => reject(err)));
      out.destroy();
    };

    progress(req)
      // A report throttled before a failure can still arrive after it
      .on('progress', (state) => !failed && onProgress(state))
      .on('response', (response) => {
        if (response.statusCode !== 200) fail(new Error(`${url} answered ${response.statusCode}`));
      })
      .on('error', fail);

    out.on('error', fail).on('finish', () => {
      if (!failed) resolve();
    });

    req.pipe(out);
  });

module.exports = { downloadFile };
