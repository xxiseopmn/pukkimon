'use strict';

function initPartyBuilder(data, root) {
  const statNames = ['HP', '공격', '방어', '특수공격', '특수방어', '스피드'];
  const maxStatPoints = 32;
  const totalStatPoints = 66;
  const storageKey = 'pukkimon-parties-v1';
  const numberOfSlots = 6;
  const natures = [
    ['성실'], ['외로움',1,2], ['용감',1,5], ['고집',1,3], ['개구쟁이',1,4],
    ['대담',2,1], ['온순'], ['무사태평',2,5], ['장난꾸러기',2,3], ['촐랑',2,4],
    ['조심',3,1], ['의젓',3,2], ['냉정',3,5], ['수줍음'], ['덜렁',3,4],
    ['차분',4,1], ['얌전',4,2], ['건방',4,5], ['신중',4,3], ['변덕'],
    ['겁쟁이',5,1], ['성급',5,2], ['명랑',5,3], ['천진',5,4], ['노력']
  ];
  // A neutral nature leaves the two alignment indexes undefined.
  const natureMap = new Map(natures.map(nature => [nature[0], nature]));
  const lookup = {
    species: new Map(),
    forms: new Map(),
    abilities: new Map(),
    items: new Map(),
    moves: new Map()
  };

  function records(category) {
    const {열: columns, 행: rows} = data[category];
    return rows.map(row => Object.fromEntries(columns.map((column, index) => [column, row[index]])));
  }

  function pokemonFrom(row, isForm = false) {
    return {
      name: row[isForm ? '폼 이름' : '이름'],
      types: [row['타입1'], row['타입2']].filter(Boolean),
      abilities: [...new Set([row['특성1'], row['특성2'], row['숨은특성']].filter(Boolean))],
      base: statNames.map(stat => Number(row[isForm && stat === 'HP' ? '체력' : stat]))
    };
  }

  for (const row of records('전국도감')) {
    const id = String(Number(row['도감번호']));
    lookup.species.set(id, {id, ...pokemonFrom(row)});
  }
  for (const row of records('폼')) {
    const id = String(Number(row['도감번호']));
    if (!lookup.forms.has(id)) lookup.forms.set(id, new Map());
    const forms = lookup.forms.get(id);
    if (!forms.has(row['폼 이름'])) forms.set(row['폼 이름'], pokemonFrom(row, true));
  }
  for (const row of records('특성')) lookup.abilities.set(row['이름'], row['효과 설명']);
  for (const row of records('도구')) lookup.items.set(row['이름'], row['효과 설명']);
  for (const row of records('기술')) {
    lookup.moves.set(row['이름'], {
      type: row['타입'],
      pp: row['기술 사용 횟수'],
      damaging: row['분류'] === '물리' || row['분류'] === '특수',
      champions: row['챔피언스 수록 정보'] === '챔피언스 자료'
    });
  }
  const compareNames = (a, b) => a.localeCompare(b, 'ko');
  const speciesList = [...lookup.species.values()];
  const itemNames = [...lookup.items.keys()].sort(compareNames);
  const el = id => root.querySelector('#' + id);
  const picker = el('partyPokemonPicker');
  const config = el('partySetEditor');
  const numberTable = el('partyStatTable');
  const notices = el('partyNotice');
  const persistence = el('partyPersistence');
  const sum = values => values.reduce((left,right) => left + right, 0);
  const integerBetween = (value, min, max, fallback) =>
    value === '' || value == null || !Number.isFinite(Number(value)) ? fallback
      : Math.max(min, Math.min(max, Math.trunc(Number(value))));

  function newSlot(species = '') {
    return {
      species, form: '', ability: '', item: '', nature: '성실',
      moves: Array(4).fill(''), sp: Array(6).fill(0), iv: Array(6).fill(31)
    };
  }

  function normalizeSlot(raw) {
    if (!raw || !lookup.species.has(raw.species)) return newSlot();
    const slot = newSlot(raw.species);
    const form = lookup.forms.get(slot.species)?.get(raw.form);
    const pokemon = form || lookup.species.get(slot.species);
    slot.form = form ? raw.form : '';
    slot.ability = pokemon.abilities.includes(raw.ability) ? raw.ability : '';
    slot.item = lookup.items.has(raw.item) ? raw.item : '';
    slot.nature = natureMap.has(raw.nature) ? raw.nature : '성실';
    const used = new Set();
    let remaining = totalStatPoints;
    slot.sp = slot.sp.map((_, index) => {
      const points = integerBetween(raw.sp?.[index], 0, Math.min(maxStatPoints, remaining), 0);
      remaining -= points;
      return points;
    });
    slot.iv = slot.iv.map((_, index) => integerBetween(raw.iv?.[index], 0, 31, 31));
    slot.moves = slot.moves.map((_, index) => {
      const move = raw.moves?.[index];
      if (!lookup.moves.has(move) || used.has(move)) return '';
      used.add(move);
      return move;
    });
    return slot;
  }

  function newParty(name) {
    return {name, slots: Array.from({length:numberOfSlots}, () => newSlot())};
  }

  function readParties() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved?.parties) && saved.parties.length) {
        return {
          active: integerBetween(saved.active, 0, saved.parties.length-1, 0),
          parties: saved.parties.map(party => ({
            name: typeof party?.name === 'string' ? party.name.trim().slice(0, 60) : '',
            slots: Array.from({length:numberOfSlots}, (_, index) => normalizeSlot(party?.slots?.[index]))
          }))
        };
      }
    } catch {
      persistence.textContent = '이 기기에서 기존 파티를 불러올 수 없습니다.';
    }
    return {active:0, parties:[newParty('파티 1')]};
  }

  const state = readParties();
  let activeSlot = 0;
  const party = () => state.parties[state.active];
  const slot = () => party().slots[activeSlot];
  const currentSpecies = () => lookup.species.get(slot().species);
  const currentPokemon = () => lookup.forms.get(slot().species)?.get(slot().form) || currentSpecies();

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      persistence.textContent = '이 기기에 자동 저장됨';
    } catch {
      persistence.textContent = '기기 저장을 사용할 수 없습니다. 이 탭이 열려 있는 동안 편집할 수 있습니다.';
    }
  }

  function option(value, label = value, disabled = false) {
    const entry = new Option(label, value);
    entry.disabled = disabled;
    return entry;
  }

  function setOptions(select, options, value) {
    select.replaceChildren(...options);
    select.value = value;
  }

  function makeButton(label, onClick, className = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  function renderParties() {
    setOptions(el('partyList'), state.parties.map((entry,index) =>
      option(String(index), entry.name || '이름 없는 파티')), String(state.active));
    el('partyName').value = party().name;
  }

  function renderSlots() {
    el('partySlots').replaceChildren(...party().slots.map((member,index) => {
      const name = lookup.forms.get(member.species)?.get(member.form)?.name ||
        lookup.species.get(member.species)?.name || '포켓몬 선택';
      const label = String(index+1).padStart(2,'0') + ' · ' + name;
      const button = makeButton(label, () => {
        activeSlot = index;
        el('partyPokemonSearch').value = '';
        renderEditor();
        if (slot().species) el('partyConfigName').focus({preventScroll:true});
        else el('partyPokemonSearch').focus({preventScroll:true});
      }, 'party-slot');
      button.setAttribute('aria-pressed', String(index === activeSlot));
      return button;
    }));
  }

  function showPicker() {
    picker.hidden = false;
    el('partyCancelPick').hidden = !slot().species;
    renderPokemonResults();
  }

  function renderPokemonResults() {
    const query = el('partyPokemonSearch').value.trim().toLocaleLowerCase('ko');
    const numericQuery = /^#?\d+$/.test(query) ? Number(query.replace('#','')) : null;
    const matches = speciesList.filter(species => !query ||
      (numericQuery === null ? species.name.toLocaleLowerCase('ko').includes(query) : Number(species.id) === numericQuery));
    el('partyPokemonCount').textContent = matches.length > 40 ? '검색 결과 ' + matches.length + '종 · 처음 40종 표시' :
      (matches.length ? '검색 결과 ' + matches.length + '종' : '검색 결과가 없습니다.');
    el('partyPokemonResults').replaceChildren(...matches.slice(0,40).map(species =>
      makeButton('No. ' + species.id.padStart(4,'0') + ' · ' + species.name, () => {
        if (slot().species !== species.id) {
          party().slots[activeSlot] = newSlot(species.id);
          slot().ability = species.abilities[0] || '';
          save();
        }
        renderEditor();
        el('partyConfigName').focus({preventScroll:true});
      }, 'party-pick-result')
    ));
  }

  function renderEditor() {
    renderSlots();
    renderCoverage();
    const pokemon = currentPokemon();
    config.hidden = !pokemon;
    picker.hidden = Boolean(pokemon);
    notices.textContent = '';
    if (!pokemon) {
      showPicker();
      return;
    }

    el('partyConfigName').textContent = pokemon.name;
    el('partyPokemonTypes').textContent = pokemon.types.join(' / ');
    const forms = lookup.forms.get(slot().species);
    el('partyFormField').hidden = !forms?.size;
    setOptions(el('partyForm'), [option('', '기본 모습'), ...[...(forms?.keys() || [])].map(name => option(name))], slot().form);
    setOptions(el('partyAbility'), [option('', '특성 선택'), ...pokemon.abilities.map(name => option(name))], slot().ability);
    setOptions(el('partyNature'), natures.map(([name,up,down]) => option(name,
      up ? name + ' (' + statNames[up] + '↑ ' + statNames[down] + '↓)' : name + ' (보정 없음)')), slot().nature);
    el('partyAbilityInfo').textContent = lookup.abilities.get(slot().ability) || '';
    el('partyItemSearch').value = '';
    renderItems();
    renderMoves();
    renderStats();
  }

  const defenseAbilityFactors = {
    부유: {ground: 0},
    흙먹기: {ground: 0},
    타오르는불꽃: {fire: 0},
    노릇노릇바디: {fire: 0},
    저수: {water: 0},
    마중물: {water: 0},
    건조피부: {water: 0, fire: 1.25},
    축전: {electric: 0},
    피뢰침: {electric: 0},
    전기엔진: {electric: 0},
    초식: {grass: 0},
    두꺼운지방: {fire: 0.5, ice: 0.5},
    내열: {fire: 0.5},
    수포: {fire: 0.5},
    정화의소금: {ghost: 0.5},
    복슬복슬: {fire: 2}
  };
  const superEffectiveReducers = new Set(['필터', '하드록', '프리즘아머']);

  function defenseMultiplier(type, ability, base) {
    if (ability === '불가사의부적' && base <= 1) return 0;
    if (superEffectiveReducers.has(ability) && base > 1) return base * 0.75;
    return base * (defenseAbilityFactors[ability]?.[type] ?? 1);
  }

  function renderCoverage() {
    const koToType = new Map(Object.entries(TYPE_NAMES).map(([id,name])=>[name,id]));
    const members = party().slots.flatMap((member,index)=>{
      const species = lookup.forms.get(member.species)?.get(member.form) || lookup.species.get(member.species);
      if (!species) return [];
      const learnset = getPokemonLearnset(member.species, member.form);
      const typedMoves = new Set(member.moves.flatMap(name=>{
        if (!learnset?.has(name)) return [];
        const move = lookup.moves.get(name);
        const id = koToType.get(move?.type);
        return move?.damaging && id ? [id] : [];
      }));
      return [{
        label:(index+1)+'번 '+species.name, typedMoves, ability:member.ability,
        types:species.types.map(type=>koToType.get(type)).filter(Boolean)
      }];
    });
    const content = el('partyCoverageContent');
    el('partyCoverageCount').textContent = members.length+' / 6마리';
    if (!members.length) {
      content.textContent = '포켓몬을 추가하면 상성 분석이 표시됩니다.';
      return;
    }
    const table = document.createElement('table');
    table.className = 'coverage-table';
    table.setAttribute('aria-label','파티 타입별 상성');
    const heading = table.createTHead().insertRow();
    for (const label of ['타입','약점','교대 후보','효과 좋은 기술 보유']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      heading.append(th);
    }
    const body = table.createTBody();
    for (const type of TYPE_IDS) {
      const weak = [];
      const cover = [];
      const strong = [];
      for (const member of members) {
        const base = member.types.reduce((value,def)=>value*typeEffectiveness(type,def),1);
        const multiplier = defenseMultiplier(type, member.ability, base);
        const ability = multiplier !== base ? ' · ' + member.ability : '';
        const result = ' (' + (multiplier === 0 ? '무효' : multiplier + '배') + ability + ')';
        if (multiplier > 1) weak.push(member.label + (multiplier === 2 && !ability ? '' : result));
        if (multiplier < 1) cover.push(member.label + result);
        if ([...member.typedMoves].some(move=>typeEffectiveness(move,type)>1)) strong.push(member.label);
      }
      const row = body.insertRow();
      if (weak.length && !cover.length) row.className = 'coverage-alert';
      const rowHeading = document.createElement('th');
      rowHeading.scope = 'row';
      rowHeading.textContent = TYPE_NAMES[type];
      row.append(rowHeading);
      row.insertCell().textContent = weak.length ? weak.length+'마리 · '+weak.join(', ') : '—';
      row.insertCell().textContent = cover.join(', ') || '—';
      row.insertCell().textContent = strong.join(', ') || '—';
    }
    content.replaceChildren(table);
  }

  function renderItems() {
    const query = el('partyItemSearch').value.trim().toLocaleLowerCase('ko');
    const names = itemNames.filter(name => name.toLocaleLowerCase('ko').includes(query) || name === slot().item);
    setOptions(el('partyItem'), [option('', '도구 없음'), ...names.map(name => option(name))], slot().item);
    el('partyItemInfo').textContent = lookup.items.get(slot().item) || '';
  }

  function renderMoves() {
    const learnset = getPokemonLearnset(slot().species, slot().form);
    const moves = [...(learnset?.keys() || [])].sort((a,b) =>
      Number(Boolean(lookup.moves.get(b)?.champions)) - Number(Boolean(lookup.moves.get(a)?.champions)) || compareNames(a,b));
    const groups = [...el('partyMoveList').querySelectorAll('select')];
    const source = learnset?.values().next().value;
    el('partyMoveHint').textContent = source || '습득 기술 데이터가 없습니다.';
    for (const [index,select] of groups.entries()) {
      const label = el('partyMovePP' + index);
      const selected = slot().moves[index];
      const unavailable = selected && !learnset?.has(selected);
      select.disabled = !moves.length && !selected;
      const otherMoves = new Set(slot().moves.filter((_, position) => position !== index));
      setOptions(select, [option('', '기술 선택'),
        ...(unavailable ? [option(selected, selected + ' · 현재 목록에 없음')] : []),
        ...moves.map(name => {
        const move = lookup.moves.get(name);
        return option(name, name + (move?.pp ? ' · PP ' + move.pp : ''), otherMoves.has(name));
      })], selected);
      const move = lookup.moves.get(selected);
      label.textContent = unavailable ? '이전에 저장한 기술입니다. 현재 습득 목록에서 다시 선택할 수 있습니다.' : !move ? '' :
        (move.type ? move.type + ' · ' : '') +
        (move.pp ? 'PP ' + move.pp : 'PP 미기재') +
        (move.champions ? ' · 챔피언스 자료' : ' · 기존 PP');
    }
  }

  function calculateStat(base, points, index, nature, id) {
    if (index === 0) return id === '292' ? 1 : base + points + 75;
    const [,up,down] = nature;
    const alignment = up === index ? 110 : down === index ? 90 : 100;
    return Math.floor((base + points + 20) * alignment / 100);
  }

  function updateSP() {
    const member = slot();
    const pokemon = currentPokemon();
    const allocated = sum(member.sp);
    el('partySPTotal').textContent = allocated + ' / ' + totalStatPoints + ' SP';
    numberTable.querySelectorAll('[data-sp]').forEach((input,index) => {
      const maximum = Math.min(maxStatPoints, totalStatPoints - allocated + member.sp[index]);
      input.max = String(maximum);
      if (input.value !== String(member.sp[index])) input.value = member.sp[index];
    });
    numberTable.querySelectorAll('[data-champions-stat]').forEach((cell,index) => {
      const base = pokemon.base[index];
      cell.textContent = Number.isFinite(base) && base > 0
        ? calculateStat(base, member.sp[index], index, natureMap.get(member.nature), member.species)
        : '—';
    });
  }

  function makeStatInput(kind,index,value,maximum,onChange) {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = String(maximum);
    input.step = '1';
    input.inputMode = 'numeric';
    input.value = value;
    input.dataset[kind] = String(index);
    input.setAttribute('aria-label', statNames[index] + (kind === 'sp' ? ' SP' : ' 개체값'));
    input.addEventListener('input', () => {
      if (input.value !== '') onChange();
    });
    input.addEventListener('change', onChange);
    input.addEventListener('blur', () => {
      if (input.value === '') onChange();
    });
    return input;
  }

  function renderStats() {
    const member = slot();
    const pokemon = currentPokemon();
    const body = numberTable.tBodies[0];
    body.replaceChildren(...statNames.map((label,index) => {
      const tr = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      const base = document.createElement('td');
      base.textContent = pokemon.base[index] || '—';
      const points = document.createElement('td');
      const spInput = makeStatInput('sp', index, member.sp[index], maxStatPoints, () => {
        const max = Math.min(maxStatPoints, totalStatPoints - sum(member.sp) + member.sp[index]);
        const value = integerBetween(spInput.value, 0, max, 0);
        const limited = Number(spInput.value) > max;
        member.sp[index] = value;
        updateSP();
        notices.textContent = limited ? '현재 배분에서 ' + label + '에 넣을 수 있는 최대치는 ' + max + ' SP입니다.' : '';
        save();
      });
      points.append(spInput);
      const iv = document.createElement('td');
      const ivInput = makeStatInput('iv', index, member.iv[index], 31, () => {
        member.iv[index] = integerBetween(ivInput.value, 0, 31, 31);
        if (ivInput.value !== String(member.iv[index])) ivInput.value = member.iv[index];
        save();
      });
      iv.append(ivInput);
      const actual = document.createElement('td');
      actual.dataset.championsStat = '';
      tr.append(heading, base, points, iv, actual);
      return tr;
    }));
    el('partyBaseTotal').textContent = sum(pokemon.base);
    updateSP();
  }

  el('partyList').addEventListener('change', event => {
    state.active = Number(event.target.value);
    activeSlot = 0;
    el('partyPokemonSearch').value = '';
    save();
    renderParties();
    renderEditor();
  });
  el('partyName').addEventListener('change', event => {
    party().name = event.target.value.trim().slice(0,60);
    save();
    renderParties();
  });
  el('partyNew').onclick = () => {
    state.parties.push(newParty('파티 ' + (state.parties.length+1)));
    state.active = state.parties.length-1;
    activeSlot = 0;
    el('partyPokemonSearch').value = '';
    save();
    renderParties();
    renderEditor();
    el('partyName').focus();
  };
  el('partyDelete').onclick = () => {
    const name = party().name || '이름 없는 파티';
    if (!confirm('“' + name + '” 파티를 삭제할까요?')) return;
    state.parties.splice(state.active,1);
    if (!state.parties.length) state.parties.push(newParty('파티 1'));
    state.active = Math.min(state.active,state.parties.length-1);
    activeSlot = 0;
    el('partyPokemonSearch').value = '';
    save();
    renderParties();
    renderEditor();
    el('partyList').focus();
  };
  el('partyPokemonSearch').addEventListener('input', renderPokemonResults);
  el('partyChangePokemon').onclick = () => {
    el('partyPokemonSearch').value = '';
    showPicker();
    el('partyPokemonSearch').focus();
  };
  el('partyCancelPick').onclick = () => {
    picker.hidden = true;
    el('partyChangePokemon').focus();
  };
  el('partyClearSlot').onclick = () => {
    if (!confirm('이 슬롯의 포켓몬과 설정을 비울까요?')) return;
    party().slots[activeSlot] = newSlot();
    el('partyPokemonSearch').value = '';
    save();
    renderEditor();
    el('partyPokemonSearch').focus();
  };
  el('partyForm').onchange = event => {
    slot().form = event.target.value;
    const abilities = currentPokemon().abilities;
    if (!abilities.includes(slot().ability)) slot().ability = abilities[0] || '';
    save();
    renderEditor();
    el('partyForm').focus();
  };
  el('partyAbility').onchange = event => {
    slot().ability = event.target.value;
    el('partyAbilityInfo').textContent = lookup.abilities.get(slot().ability) || '';
    save();
    renderCoverage();
  };
  el('partyNature').onchange = event => {
    slot().nature = event.target.value;
    updateSP();
    save();
  };
  el('partyItemSearch').addEventListener('input', renderItems);
  el('partyItem').onchange = event => {
    slot().item = event.target.value;
    el('partyItemInfo').textContent = lookup.items.get(slot().item) || '';
    save();
  };
  el('partyMoveList').querySelectorAll('select').forEach((select,index) => {
    select.onchange = () => {
      slot().moves[index] = select.value;
      save();
      renderMoves();
      renderCoverage();
    };
  });

  renderParties();
  renderEditor();
}
