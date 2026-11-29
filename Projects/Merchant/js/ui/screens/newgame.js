// New game (DESIGN 4.2): two choices on one paper, then Begin.
//   How long?  Three acts (default) or every year. The second is shown, disabled, "Coming later".
//   Which house?  Each house from houses.json, with its seal mark, name, blurb and a difficulty word.
import { h } from '../dom.js';
import { seal } from './paper.js';

const DIFFICULTY = { 1: 'Easier', 2: 'Middle', 3: 'Harder' };
/** Each house's own seal (MER-167, art batch 5): the spice house, the cloth house and the newcomer each have their own picture, none borrowed from an agent.
    A house row that carries a `seal` of its own wins; a house with no entry here and no `seal` keeps the plain disc. */
export const HOUSE_SEALS = { spice: 'seal-house-spice', cloth: 'seal-house-cloth', newcomer: 'seal-house-newcomer' };

/** The body of the panel. onBegin({ length, house }) and onCancel() are called by the buttons. */
export function newGameBody({ content, art = new Map(), onBegin, onCancel }) {
  const houses = content.houses ?? [];
  let length = 'acts', house = houses[0]?.id;
  const radio = (name, value, checked, disabled, ...kids) => {
    const id = `${name}-${value}`;
    const input = h('input', { type: 'radio', name, id, value, checked, disabled,
      onchange: () => { if (name === 'length') length = value; else house = value; },
      // MER-138 (play b002): Enter on a radio chooses it, as it does on every other button of the game; Space and the arrows already did. Begin is the next Tab.
      onkeydown: e => { if (e.key === 'Enter' && !e.repeat && !disabled) { e.preventDefault(); if (!e.currentTarget.checked) e.currentTarget.click(); } } });
    return h('div', { class: `option ${disabled ? 'is-disabled' : ''}` }, input, h('label', { for: id }, ...kids));
  };
  const fullYears = content.calendar?.lengths?.full;
  return [
    h('fieldset', { class: 'how-long' },
      h('legend', null, 'How long?'),
      radio('length', 'acts', true, false, h('strong', null, 'Three acts'), ' (about 30 minutes)'),
      radio('length', 'full', false, true, h('strong', null, 'Every year, 1324 to 1347'), ' (several sittings)',
        h('span', { class: 'soon' }, fullYears ? 'Coming later' : 'Coming later'))),
    h('fieldset', { class: 'which-house' },
      h('legend', null, 'Which house?'),
      houses.map((x, i) => radio('house', x.id, i === 0, false,
        seal({ art }, x.seal ?? HOUSE_SEALS[x.id]),
        h('span', { class: 'house-text' },
          h('strong', null, x.name), ' ', h('span', { class: 'difficulty' }, DIFFICULTY[x.difficulty] ?? ''),
          h('span', { class: 'blurb' }, x.blurb))))),
    h('div', { class: 'panel-actions' },
      h('button', { class: 'button', type: 'button', id: 'newgame-cancel', onclick: onCancel }, 'Cancel'),
      h('button', { class: 'button primary', type: 'button', id: 'newgame-begin', onclick: () => onBegin({ length, house }) }, 'Begin')),
  ];
}
