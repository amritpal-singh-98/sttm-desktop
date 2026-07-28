import React from 'react';
import { useStoreActions, useStoreState } from 'easy-peasy';

/**
 * The Akhand Paatth analogue of Padding Tools.
 *
 * Padding Tools insets a fixed slide from four edges, which means little in a
 * continuously scrolling document: top and bottom only pad the two extreme ends
 * of a Shabad that never stops, and a fixed pixel inset would break the deck's
 * scaled-replica property (see `_verse-slide.scss`). The equivalent adjustment
 * here is the air *between* verses, so this offers a single line-spacing value
 * through the same collapsible header and minus / value / plus controls.
 *
 * The value is in reference-design pixels, on the same 0-48 scale and in the
 * same steps of 4 as Padding Tools, so the number carries over from a reader's
 * existing feel for the padding controls. `_verse-slide.scss` converts it to
 * viewport units.
 */
const SPACING_MIN = 0;
const SPACING_MAX = 48;
const SPACING_STEP = 4;

const LineSpacingTools = () => {
  const { lineSpacing, paddingToolsOpen } = useStoreState((state) => state.viewerSettings);
  const { setPaddingToolsOpen } = useStoreActions((state) => state.viewerSettings);

  const sendLineSpacing = (value) => {
    global.platform.ipc.send(
      'update-global-setting',
      JSON.stringify({
        actionName: 'setLineSpacing',
        payload: value,
        settingType: 'viewerSettings',
      }),
    );
  };

  const createSpacingIcon = (name) => {
    const isMinusIcon = name === 'minus';
    const isIconDisabled = isMinusIcon ? lineSpacing <= SPACING_MIN : lineSpacing >= SPACING_MAX;
    const nextValue = isMinusIcon ? lineSpacing - SPACING_STEP : lineSpacing + SPACING_STEP;

    return (
      <i
        className={`${isMinusIcon ? 'fa fa-minus-circle' : 'fa fa-plus-circle'} ${isIconDisabled ? 'disabled' : ''}`}
        onClick={() => {
          if (!isIconDisabled) {
            sendLineSpacing(nextValue);
          }
        }}
      />
    );
  };

  return (
    <div className="slide-paddingtools">
      <div className="quicktool-header" onClick={() => setPaddingToolsOpen(!paddingToolsOpen)}>
        Line Spacing
        <i className={`fa fa-caret-${paddingToolsOpen ? 'up' : 'down'}`}></i>
      </div>
      {paddingToolsOpen && (
        <div className="paddingtool-body paddingtool-gurbani">
          <div className="paddingtool">
            <h4 className="paddingtool-title">Spacing</h4>
            <div className="paddingtool-icons">
              {createSpacingIcon('minus')}
              <p className="paddingtool-icon-value">{lineSpacing}</p>
              {createSpacingIcon('plus')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LineSpacingTools;
