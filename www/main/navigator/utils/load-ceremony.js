import Noty from 'noty';
import banidb from '../../banidb';

const remote = require('@electron/remote');

const { i18n } = remote.require('./app');

export const loadCeremony = (ceremonyId) =>
  banidb
    .loadCeremony(ceremonyId)
    .then((result) =>
      result
        .map((rowDb) => {
          let row = rowDb;

          if (rowDb.Verse) {
            row = rowDb.Verse;
          }

          if (rowDb.Custom && rowDb.Custom.ID) {
            row = rowDb.Custom;
          }

          row.shabadID = `ceremony-${rowDb.Ceremony.Token}`;
          row.ceremonyName = rowDb.Ceremony.Gurmukhi;
          row.ceremonyId = rowDb.Ceremony.ID;
          // What a phone calls this line. `load-bani` does the same with its
          // own row id, and the ceremonies API gives the phone `verseId` values
          // that are these ids: verified against every ceremony in the database.
          // Without it a line picked on a phone can never be resolved here.
          row.crossPlatformID = rowDb.ID;

          if (rowDb.VerseRange && rowDb.VerseRange.length) {
            // A range is one line of the ceremony holding several verses, and
            // has no id of its own, so each answers to the row's id.
            row = rowDb.VerseRange.map((verse) =>
              Object.assign(verse, { crossPlatformID: rowDb.ID }),
            );
          }

          if (rowDb.VerseIDRangeStart && rowDb.VerseIDRangeEnd) {
            row = banidb.loadVerses(rowDb.VerseIDRangeStart, rowDb.VerseIDRangeEnd);
          }
          row.sessionKey = `ceremony-${ceremonyId}`;
          return row;
        })
        .filter((verse) => {
          if (verse) {
            return true;
          }
          return false;
        }),
    )
    .catch((err) => {
      new Noty({
        type: 'error',
        text: `${i18n.t('BANI.LOAD_ERROR', { erroneousOperation: 'Ceremony' })} : ${err}`,
        timeout: 5000,
        modal: true,
      }).show();
    });
