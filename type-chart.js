'use strict';

const TYPE_NAMES = {
  normal:'노말', fire:'불꽃', water:'물', electric:'전기', grass:'풀', ice:'얼음',
  fighting:'격투', poison:'독', ground:'땅', flying:'비행', psychic:'에스퍼',
  bug:'벌레', rock:'바위', ghost:'고스트', dragon:'드래곤', dark:'악', steel:'강철', fairy:'페어리'
};
const TYPE_IDS = Object.keys(TYPE_NAMES);

// Each row lists the defending types that take 2×, ½×, and 0× damage.
const TYPE_EFFECTS = {
  normal:   [[], ['rock','steel'], ['ghost']],
  fire:     [['grass','ice','bug','steel'], ['fire','water','rock','dragon']],
  water:    [['fire','ground','rock'], ['water','grass','dragon']],
  electric: [['water','flying'], ['electric','grass','dragon'], ['ground']],
  grass:    [['water','ground','rock'], ['fire','grass','poison','flying','bug','dragon','steel']],
  ice:      [['grass','ground','flying','dragon'], ['fire','water','ice','steel']],
  fighting: [['normal','ice','rock','dark','steel'], ['poison','flying','psychic','bug','fairy'], ['ghost']],
  poison:   [['grass','fairy'], ['poison','ground','rock','ghost'], ['steel']],
  ground:   [['fire','electric','poison','rock','steel'], ['grass','bug'], ['flying']],
  flying:   [['grass','fighting','bug'], ['electric','rock','steel']],
  psychic:  [['fighting','poison'], ['psychic','steel'], ['dark']],
  bug:      [['grass','psychic','dark'], ['fire','fighting','poison','flying','ghost','steel','fairy']],
  rock:     [['fire','ice','flying','bug'], ['fighting','ground','steel']],
  ghost:    [['psychic','ghost'], ['dark'], ['normal']],
  dragon:   [['dragon'], ['steel'], ['fairy']],
  dark:     [['psychic','ghost'], ['fighting','dark','fairy']],
  steel:    [['ice','rock','fairy'], ['fire','water','electric','steel']],
  fairy:    [['fighting','dragon','dark'], ['fire','poison','steel']]
};

const TYPE_RESULT = new Map([
  [4, ['4×','weak']], [2, ['2×','weak']], [1, ['1×','neutral']],
  [0.5, ['½×','resist']], [0.25, ['¼×','resist']], [0, ['0×','immune']]
]);

function typeEffectiveness(attack, defense) {
  const [strong, weak, immune] = TYPE_EFFECTS[attack];
  if (immune?.includes(defense)) return 0;
  if (strong.includes(defense)) return 2;
  if (weak.includes(defense)) return 0.5;
  return 1;
}

function defendingEffectiveness(attack, primary, secondary) {
  return typeEffectiveness(attack, primary) * (secondary ? typeEffectiveness(attack, secondary) : 1);
}

function initTypeChart(root) {
  const first = root.querySelector('#typePrimary');
  const second = root.querySelector('#typeSecondary');
  const attack = root.querySelector('#typeAttack');

  function addOptions(select, emptyName) {
    if (emptyName) select.append(new Option(emptyName, ''));
    for (const id of TYPE_IDS) select.append(new Option(TYPE_NAMES[id], id));
  }

  function renderChips(container, ids) {
    const chips = ids.map(id => {
      const chip = document.createElement('span');
      chip.className = 'type-chip';
      chip.textContent = TYPE_NAMES[id];
      return chip;
    });
    if (!chips.length) {
      const empty = document.createElement('span');
      empty.className = 'type-empty';
      empty.textContent = '없음';
      chips.push(empty);
    }
    container.replaceChildren(...chips);
  }

  function renderDefense() {
    if (second.value === first.value) second.value = '';
    for (const option of second.options) option.disabled = option.value === first.value;
    root.querySelector('#typeDefenseName').textContent = [first.value,second.value]
      .filter(Boolean).map(id => TYPE_NAMES[id]).join(' / ');
    for (const group of root.querySelectorAll('[data-defense-multiplier]')) {
      const multiplier = Number(group.dataset.defenseMultiplier);
      const ids = TYPE_IDS.filter(id => defendingEffectiveness(id, first.value, second.value) === multiplier);
      renderChips(group.querySelector('.type-chip-list'), ids);
    }
  }

  function renderOffense() {
    for (const group of root.querySelectorAll('[data-attack-multiplier]')) {
      const multiplier = Number(group.dataset.attackMultiplier);
      renderChips(group.querySelector('.type-chip-list'),
        TYPE_IDS.filter(id => typeEffectiveness(attack.value,id) === multiplier));
    }
  }

  function renderMatrix() {
    const heading = root.querySelector('#typeTable thead tr');
    for (const type of TYPE_IDS) {
      const column = document.createElement('th');
      column.scope = 'col';
      column.textContent = TYPE_NAMES[type];
      heading.append(column);
    }
    const rows = TYPE_IDS.map(attackingType => {
      const row = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = TYPE_NAMES[attackingType];
      row.append(label);
      for (const defendingType of TYPE_IDS) {
        const cell = document.createElement('td');
        const [display, kind] = TYPE_RESULT.get(typeEffectiveness(attackingType, defendingType));
        cell.className = 'type-' + kind;
        cell.textContent = display;
        row.append(cell);
      }
      return row;
    });
    root.querySelector('#typeTable tbody').replaceChildren(...rows);
  }

  addOptions(first);
  addOptions(second, '없음');
  addOptions(attack);
  first.value = 'normal';
  attack.value = 'normal';
  first.addEventListener('change', renderDefense);
  second.addEventListener('change', renderDefense);
  attack.addEventListener('change', renderOffense);
  renderDefense();
  renderOffense();
  renderMatrix();
}
