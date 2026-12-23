/**
 * The traveller's choices on Account (K1, account round, comp phones 00 to
 * 02): a tile's value and a sheet for each. Every value lives in the store
 * Explore and Plan read, so nothing here keeps a copy.
 *
 *   const v = useChoiceValue('sleep');   the tile: name, label, picture ...
 *   <ChoiceSheet id="sleep" open={open} onClose={close} />
 */
export { CHOICE_IDS, useChoiceValue } from './choiceValues.js';
export { ChoiceSheet } from './ChoiceSheet.jsx';
