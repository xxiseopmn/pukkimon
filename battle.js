'use strict';

const CALC_STAT_IDS = ['hp','atk','def','spa','spd','spe'];
const CALC_STAT_NAMES = ['HP','공격','방어','특수공격','특수방어','스피드'];
const CALC_NATURES = {
  성실:'Serious', 노력:'Hardy', 온순:'Docile', 수줍음:'Bashful', 변덕:'Quirky',
  외로움:'Lonely', 용감:'Brave', 고집:'Adamant', 개구쟁이:'Naughty',
  대담:'Bold', 무사태평:'Relaxed', 장난꾸러기:'Impish', 촐랑:'Lax',
  조심:'Modest', 의젓:'Mild', 냉정:'Quiet', 덜렁:'Rash',
  차분:'Calm', 얌전:'Gentle', 건방:'Sassy', 신중:'Careful',
  겁쟁이:'Timid', 성급:'Hasty', 명랑:'Jolly', 천진:'Naive'
};
const CALC_STATUS = {
  '':'없음', brn:'화상', par:'마비', psn:'독', tox:'맹독', slp:'잠듦', frz:'얼음'
};
const CALC_WEATHER = {
  '':'없음', Sun:'쾌청', Rain:'비', Sand:'모래바람', Snow:'눈'
};
const CALC_TERRAIN = {
  '':'없음', Electric:'일렉트릭', Grassy:'그래스', Misty:'미스트', Psychic:'사이코'
};

function calcClamp(value, min, max, fallback = min) {
  const num = value === '' || value == null ? NaN : Number(value);
  return Number.isFinite(num) ? Math.min(max, Math.max(min, Math.trunc(num))) : fallback;
}

function calcTurnOrder(speedA, speedB, priorityA, priorityB, trickRoom) {
  if (priorityA !== priorityB) return Math.sign(priorityA - priorityB);
  return Math.sign(speedA - speedB) * (trickRoom ? -1 : 1);
}

function addOutcome(outcomes, damage, probability) {
  outcomes.set(damage, (outcomes.get(damage) || 0) + probability);
}

// Multi-hit rolls are combined independently. Short numeric arrays from the
// engine are fixed damage for each hit; the normal single hit has 16 rolls.
function calcDamageOutcomes(damage) {
  if (typeof damage === 'number') return new Map([[damage,1]]);
  if (Array.isArray(damage[0])) {
    return damage.reduce((totals, hit) => {
      const next = new Map();
      for (const [total, probability] of totals) {
        for (const amount of hit) addOutcome(next, total + amount, probability / hit.length);
      }
      return next;
    }, new Map([[0,1]]));
  }
  if (!damage.length) return new Map([[0,1]]);
  if (damage.length < 16) return new Map([[damage.reduce((sum,value) => sum + value,0),1]]);
  const results = new Map();
  for (const amount of damage) addOutcome(results, amount, 1 / damage.length);
  return results;
}

function calcKO(first, repeated, hp, maxHP, healing = 0, chip = 0, limit = 8) {
  let survivors = new Map([[hp,1]]);
  let probability = 0;
  let guaranteed = 0;
  const turns = [];
  for (let turn = 1; turn <= limit; turn++) {
    const next = new Map();
    const outcomes = turn === 1 ? first : repeated;
    for (const [startHP, startProbability] of survivors) {
      for (const [damage, chance] of outcomes) {
        let remaining = startHP - damage;
        const branch = startProbability * chance;
        if (remaining > 0) remaining = Math.min(maxHP, remaining + healing) - chip;
        if (remaining <= 0) probability += branch;
        else addOutcome(next, remaining, branch);
      }
    }
    survivors = next;
    if (!survivors.size && !guaranteed) guaranteed = turn;
    turns.push({turn, probability:survivors.size ? Math.min(probability,1) : 1, guaranteed:!survivors.size});
    if (guaranteed && turn >= 4) break;
  }
  if (!guaranteed && healing === 0 && chip === 0) {
    const firstMin = Math.min(...first.keys());
    const nextMin = Math.min(...repeated.keys());
    if (nextMin > 0) guaranteed = 1 + Math.max(0, Math.ceil((hp - firstMin) / nextMin));
  }
  return {turns, guaranteed};
}

function initBattleCalculator(data, root) {
  const engine = window.calc;
  if (!engine?.Generations) {
    root.querySelector('#calcStartup').textContent = '계산기 모듈을 불러오지 못했습니다. 온라인 상태에서 다시 열어 주세요.';
    return;
  }
  const gen = engine.Generations.get(0);
  const legacy = engine.Generations.get(9);
  const aliases = PUKKIMON_CALC_NAMES;
  const koTypeToEngine = Object.fromEntries(TYPE_IDS.map(id =>
    [TYPE_NAMES[id], id[0].toUpperCase()+id.slice(1)]));
  const statDisplay = {Physical:'물리',Special:'특수',Status:'변화'};
  const startup = root.querySelector('#calcStartup');

  function readTable(name) {
    const {열: columns, 행: rows} = data[name];
    return rows.map(row => Object.fromEntries(columns.map((key,index) => [key,row[index]])));
  }

  const dex = new Map();
  function speciesData(row, isForm) {
    const number = String(Number(row['도감번호']));
    const stats = Object.fromEntries(CALC_STAT_IDS.map((stat,index) => [
      stat, Number(row[isForm && stat === 'hp' ? '체력' : CALC_STAT_NAMES[index]])
    ]));
    if (Object.values(stats).some(value => !Number.isFinite(value) || value <= 0)) return null;
    return {
      number, stats, name:row[isForm ? '폼 이름' : '이름'],
      types:[row['타입1'],row['타입2']].map(type => koTypeToEngine[type]).filter(Boolean),
      abilities:[...new Set([row['특성1'],row['특성2'],row['숨은특성']].filter(Boolean))],
      weight: Number(row['몸무게(kg)']) || aliases.weights[number] || 1
    };
  }
  for (const row of readTable('전국도감')) {
    const species = speciesData(row,false);
    if (species?.types.length) dex.set(species.number,{base:species,forms:new Map(),moves:new Set()});
  }
  for (const row of readTable('폼')) {
    const form = speciesData(row,true);
    if (form?.types.length) dex.get(form.number)?.forms.set(form.name,form);
  }
  const itemRows = readTable('도구').map(row => row['이름']).sort((a,b) => a.localeCompare(b,'ko'));
  const moveRows = new Map(readTable('기술').map(row => [row['이름'],row]));
  const {열: learnCols, 행: learnRows} = data['습득 기술'];
  const idColumn = learnCols.indexOf('도감번호');
  const kindColumn = learnCols.indexOf('폼');
  const moveColumn = learnCols.indexOf('기술');
  for (const row of learnRows) {
    if (row[kindColumn] === '기본 모습 참고') dex.get(String(Number(row[idColumn])))?.moves.add(row[moveColumn]);
  }

  function make(tag, attributes = {}, text) {
    const node = document.createElement(tag);
    for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
    if (text != null) node.textContent = text;
    return node;
  }
  function control(type, props = {}) {
    return make('input',{type,...props});
  }
  function intInput(min,max,initial,accessible) {
    const input = control('number',{min,max,step:1,value:initial,inputmode:'numeric'});
    if (accessible) input.setAttribute('aria-label', accessible);
    return input;
  }
  function selectOptions(options) {
    const select = make('select');
    setOptions(select, options);
    return select;
  }
  function setOptions(select, options, selected) {
    select.replaceChildren(...options.map(([value,label]) => new Option(label,value)));
    if (selected !== undefined) select.value = selected;
  }
  function objOptions(obj) {
    return Object.entries(obj);
  }
  function label(text, input) {
    const node = make('label',{class:'party-field'},text);
    node.append(input);
    return node;
  }
  function check(text) {
    const input = control('checkbox');
    const node = make('label',{class:'calc-check'});
    node.append(input,text);
    return {input, node};
  }
  function button(text, action) {
    const node = make('button',{class:'party-action',type:'button'},text);
    node.onclick = action;
    return node;
  }
  function numberFrom(input,fallback) {
    return calcClamp(input.value,Number(input.min),Number(input.max),fallback);
  }

  function savedSets() {
    try {
      const parties = JSON.parse(localStorage.getItem('pukkimon-parties-v1'))?.parties || [];
      return parties.flatMap(party => (party.slots || []).filter(member => dex.has(member.species)).map(member => ({
        label:(party.name || '이름 없는 파티') + ' · ' + (member.form || dex.get(member.species).base.name), member
      })));
    } catch {
      return [];
    }
  }

  function englishSpecies(pokemon, formName) {
    const base = aliases.species[pokemon.number] || pokemon.name;
    if (!formName) return base;
    let form;
    if (formName.startsWith('메가')) {
      const variant = /\s([XYZ])$/.exec(formName)?.[1];
      form = base + '-Mega' + (variant ? '-' + variant : '');
    } else {
      for (const [ko,suffix] of [['알로라','Alola'],['가라르','Galar'],['히스이','Hisui'],['팔데아','Paldea']]) {
        if (formName.startsWith(ko)) form = base + '-' + suffix;
      }
    }
    if (form && (gen.species.get(engine.toID(form)) || legacy.species.get(engine.toID(form)))) return form;
    return formName;
  }

  function buildSide(container, title, speedOnly, update) {
    const form = control('search',{placeholder:'이름 또는 도감번호',autocomplete:'off'});
    const speciesList = selectOptions([]);
    const forme = selectOptions([['','기본 모습']]);
    const ability = selectOptions([['','특성 없음']]);
    const itemSearch = control('search',{placeholder:'예: 구애스카프',autocomplete:'off'});
    const item = selectOptions([]);
    const nature = selectOptions(Object.keys(CALC_NATURES).map(value => [value,value]));
    const status = selectOptions(objOptions(CALC_STATUS));
    const stored = selectOptions([]);
    const active = check('조건부 특성 발동');
    const tailwind = check('순풍');
    const health = intInput(1,100,100,title+' 현재 HP 비율');
    const priority = intInput(-7,6,0,title+' 기술 우선도');
    const choices = {
      hp:[0,0], atk:[0,0], def:[0,0], spa:[0,0], spd:[0,0], spe:[0,0]
    };
    const points = {};
    const stages = {};
    const total = make('strong',{class:'party-sp'},'0 / 66 SP');

    const head = make('h3',{},title);
    const presets = label('저장한 파티에서 불러오기', stored);
    const lookupGrid = make('div',{class:'calc-fields'});
    lookupGrid.append(label('포켓몬 검색',form),label('포켓몬 선택',speciesList),label('폼',forme),label('성격',nature));
    const options = make('div',{class:'calc-fields'});
    options.append(label('특성',ability),label('상태이상',status),label('도구 검색',itemSearch),label('도구',item));
    const stats = make('div',{class:'calc-stat-grid'});
    const fields = speedOnly ? ['spe'] : CALC_STAT_IDS;
    for (const id of fields) {
      const name = CALC_STAT_NAMES[CALC_STAT_IDS.indexOf(id)];
      points[id] = intInput(0,32,0,title+' '+name+' SP');
      if (id !== 'hp') stages[id] = intInput(-6,6,0,title+' '+name+' 랭크');
      const row = make('div',{class:'calc-stat-field'});
      row.append(label(name+' SP',points[id]));
      if (stages[id]) row.append(label(name+' 랭크',stages[id]));
      stats.append(row);
      points[id].addEventListener('input',() => {
        if (points[id].value !== '') {
          const remaining = 66 - Object.entries(choices).filter(([key])=>key!==id).reduce((sum,[,v])=>sum+v[0],0);
          choices[id][0] = calcClamp(points[id].value,0,Math.min(32,remaining));
          if (points[id].value !== String(choices[id][0])) points[id].value = choices[id][0];
        }
        updateLimits();
        update();
      });
      points[id].addEventListener('blur',() => {
        if (points[id].value === '') points[id].value = choices[id][0];
      });
      stages[id]?.addEventListener('input',() => {
        choices[id][1] = numberFrom(stages[id],0);
        if (stages[id].value && stages[id].value !== '-' && stages[id].value !== String(choices[id][1])) stages[id].value = choices[id][1];
        update();
      });
    }

    const conditions = make('div',{class:'calc-fields'});
    conditions.append(active.node);
    if (speedOnly) conditions.append(tailwind.node,label('기술 우선도',priority));
    else conditions.append(label('현재 HP (%)',health));

    const statHeading = make('div',{class:'party-card-heading calc-stat-heading'});
    statHeading.append(make('h4',{},speedOnly?'스피드 배분':'SP·랭크'),total);
    container.append(head,presets,lookupGrid,options,conditions,statHeading,stats);
    let currentId = '';
    let sets = [];
    let selectedMoves = [];

    function updateLimits() {
      const used = Object.values(choices).reduce((sum,entry)=>sum+entry[0],0);
      total.textContent = speedOnly ? choices.spe[0]+' / 32 SP' : used+' / 66 SP';
      for (const id of fields) points[id].max = String(Math.min(32,66-used+choices[id][0]));
    }

    function filterSpecies() {
      const query = form.value.trim().toLocaleLowerCase('ko');
      const matches = [...dex.entries()].filter(([id,{base}]) => id === currentId ||
        (query ? (/^#?\d+$/.test(query) ? Number(query.replace('#','')) === Number(id) : base.name.includes(query)) : true));
      const options = matches.slice(0,55);
      if (currentId && !options.some(([id]) => id === currentId)) options.unshift([currentId,dex.get(currentId)]);
      setOptions(speciesList,[['','포켓몬을 선택하세요'],...options.map(([id,{base}])=>
        [id,'No. '+id.padStart(4,'0')+' · '+base.name])],currentId);
      if (!currentId && matches.length === 1) {
        speciesList.value = matches[0][0];
        updateSpecies(true);
        update();
      }
    }
    function filterItems() {
      const current = item.value;
      const query = itemSearch.value.trim().toLocaleLowerCase('ko');
      setOptions(item,[['','도구 없음'],...itemRows.filter(name => name === current || name.toLocaleLowerCase('ko').includes(query))
        .map(name => [name,name])],current);
    }
    function updateAbility() {
      const pokemon = getSpecies();
      const previous = ability.value;
      const abilities = pokemon?.abilities || [];
      setOptions(ability,[['','특성 없음'],...abilities.map(value=>[value,value])],
        abilities.includes(previous) ? previous : (abilities[0] || ''));
    }
    function getSpecies() {
      const entry = dex.get(currentId);
      return entry?.forms.get(forme.value) || entry?.base;
    }
    function updateSpecies(reset) {
      const next = speciesList.value;
      if (next !== currentId) {
        currentId = next;
        selectedMoves = [];
      }
      const previous = reset ? '' : forme.value;
      const forms = dex.get(currentId)?.forms;
      setOptions(forme,[['','기본 모습'],...[...(forms?.keys() || [])].map(name=>[name,name])],
        forms?.has(previous) ? previous : '');
      forme.disabled = !forms?.size;
      updateAbility();
    }

    form.addEventListener('input', filterSpecies);
    speciesList.addEventListener('change',() => {
      updateSpecies(true);
      update();
    });
    forme.addEventListener('change',() => {updateAbility();update();});
    itemSearch.addEventListener('input',filterItems);
    for (const input of [ability,item,nature,status,active.input,tailwind.input]) input.addEventListener('change',update);
    for (const input of [health,priority]) input.addEventListener('input',update);
    stored.addEventListener('change',() => {
      const member = stored.value ? sets[Number(stored.value)]?.member : undefined;
      if (!member) return;
      currentId = member.species;
      const saved = dex.get(currentId);
      form.value = saved.base.name;
      filterSpecies();
      speciesList.value = currentId;
      updateSpecies(true);
      if (saved.forms.has(member.form)) {
        forme.value = member.form;
        updateAbility();
      }
      if ([...ability.options].some(option => option.value === member.ability)) ability.value = member.ability;
      itemSearch.value = '';
      filterItems();
      item.value = itemRows.includes(member.item) ? member.item : '';
      nature.value = Object.hasOwn(CALC_NATURES,member.nature) ? member.nature : '성실';
      selectedMoves = Array.isArray(member.moves) ? member.moves : [];
      let remaining = 66;
      CALC_STAT_IDS.forEach((id,index)=>{
        const sp = speedOnly && id !== 'spe' ? 0 : calcClamp(member.sp?.[index],0,Math.min(remaining,32),0);
        remaining -= sp;
        choices[id] = [sp,0];
        if (points[id]) points[id].value = sp;
        if (stages[id]) stages[id].value = 0;
      });
      updateLimits();
      update();
    });

    filterSpecies();
    filterItems();
    updateLimits();

    return {
      refreshSets() {
        sets = savedSets();
        setOptions(stored,[['','파티에서 불러오기'],...sets.map((entry,index)=>[String(index),entry.label])]);
        stored.disabled = !sets.length;
      },
      get() {
        const species = getSpecies();
        if (!species) return null;
        const en = englishSpecies(species,forme.value);
        return {
          species, en, form:forme.value, status:status.value,
          ability:aliases.abilities[ability.value], abilityOn:active.input.checked,
          item:aliases.items[item.value], itemLabel:item.value,
          nature:CALC_NATURES[nature.value] || 'Serious',
          health:numberFrom(health,100), priority:numberFrom(priority,0),
          tailwind:tailwind.input.checked, moves:dex.get(currentId).moves, selectedMoves,
          sp:Object.fromEntries(CALC_STAT_IDS.map(id=>[id,choices[id][0]])),
          boosts:Object.fromEntries(CALC_STAT_IDS.map(id=>[id,choices[id][1]]))
        };
      }
    };
  }

  function buildPokemon(side,currentHP,removeItem = false) {
    const known = gen.species.get(engine.toID(side.en)) || legacy.species.get(engine.toID(side.en));
    return new engine.Pokemon(gen,side.en,{
      nature:side.nature, ability:side.ability || 'No Ability', abilityOn:side.abilityOn,
      item:removeItem ? undefined : side.item,status:side.status, evs:side.sp, boosts:side.boosts,
      curHP:currentHP,
      overrides:{
        ...(known || {}), name:side.en, types:side.species.types, baseStats:side.species.stats,
        weightkg: known?.weightkg || side.species.weight
      }
    });
  }

  function lookupMove(name) {
    const typedHidden = /^잠재파워\((.+)\)$/.exec(name);
    const en = typedHidden ? 'Hidden Power ' + koTypeToEngine[typedHidden[1]] : aliases.moves[name];
    const id = en ? engine.toID(en) : '';
    return {en, current:gen.moves.get(id), old:legacy.moves.get(id)};
  }

  function buildMove(name, manual, attacker, critical, selectedHits) {
    if (name === '@custom') {
      return new engine.Move(gen,'Custom Move',{isCrit:critical,overrides:{
        name:'Custom Move',type:manual.type,category:manual.category,basePower:manual.power,flags:{},
        target:manual.spread ? 'allAdjacentFoes' : 'normal'
      }});
    }
    const {en,current,old} = lookupMove(name);
    if (en && (current || old)) {
      return new engine.Move(gen,en,{
        isCrit:critical, ability:attacker.ability, item:attacker.item,
        hits:selectedHits || undefined,overrides:!current ? old : undefined
      });
    }
    const row = moveRows.get(name);
    const type = koTypeToEngine[row?.['타입']];
    const category = {물리:'Physical',특수:'Special',변화:'Status'}[row?.['분류']];
    const power = Number(row?.['위력']);
    if (!type || !category || (!power && category !== 'Status')) return null;
    return new engine.Move(gen,'Custom Move',{isCrit:critical,overrides:{
      name:'Custom Move',type,category,basePower:power,flags:{}
    }});
  }

  function pickMove(select, side, repeat) {
    const selected = select.value;
    const values = [...(side?.moves || [])].sort((a,b) => a.localeCompare(b,'ko'));
    const preferred = (side?.selectedMoves || []).filter(name => values.includes(name));
    const ordered = [...new Set([...preferred,...values])];
    const signature = (side?.species.number || '-')+':'+preferred.join('|');
    if (select.dataset.signature !== signature) {
      select.dataset.signature = signature;
      const options = repeat ? [['','첫 번째 기술 반복']] : [['','기술을 선택하세요'],['@custom','직접 입력']];
      for (const name of ordered) {
        const pp = moveRows.get(name)?.['기술 사용 횟수'];
        options.push([name,name+(pp?' · PP '+pp:'')]);
      }
      const next = options.some(([value])=>value===selected) && selected ? selected : (!repeat && preferred[0]) || '';
      setOptions(select,options,next);
    }
  }

  function formatPercent(value) {
    if (value === 0 || value === 1) return (value*100).toFixed(0)+'%';
    const rounded = Math.round(value*1000)/10;
    if (rounded === 0) return '<0.1%';
    if (rounded === 100) return '>99.9%';
    return rounded.toFixed(1)+'%';
  }

  function makeDamageUI() {
    const view = root.querySelector('#damagePane');
    const results = view.querySelector('#damageResult');
    const firstMoves = selectOptions([['','기술을 선택하세요']]);
    const nextMoves = selectOptions([['','첫 번째 기술 반복']]);
    const type = selectOptions(Object.entries(koTypeToEngine).map(([label,value])=>[value,label]));
    const category = selectOptions([['Physical','물리'],['Special','특수']]);
    const power = intInput(1,250,80);
    const spread = check('복수 대상 기술');
    const hits = intInput(0,10,0);
    const critical = check('급소로 계산');
    const reflect = check('리플렉터');
    const light = check('빛의장막');
    const veil = check('오로라베일');
    const protect = check('방어 사용');
    const protectFirstOnly = check('방어는 첫 공격에만');
    const helping = check('도우미');
    const guard = check('프렌드가드');
    const rock = check('스텔스록 진입 피해');
    const removeItem = check('두 번째 공격부터 상대 도구 없음');
    const weather = selectOptions(objOptions(CALC_WEATHER));
    const terrain = selectOptions(objOptions(CALC_TERRAIN));
    const format = selectOptions([['Singles','싱글'],['Doubles','더블']]);
    const spike = selectOptions([['0','없음'],['1','1겹'],['2','2겹'],['3','3겹']]);
    const heal = intInput(0,999,0);
    const chip = intInput(0,999,0);
    const manual = make('div',{class:'calc-fields calc-manual'});
    manual.append(label('기술 타입',type),label('분류',category),label('위력',power),spread.node);
    let reversed = false;
    const left = buildSide(view.querySelector('#damageA'),'내 포켓몬',false,update);
    const right = buildSide(view.querySelector('#damageB'),'상대 포켓몬',false,update);
    const direction = view.querySelector('#damageDirection');
    const options = view.querySelector('#damageOptions');
    const moveControls = make('div',{class:'calc-fields'});
    moveControls.append(label('첫 공격 기술',firstMoves),label('이후 공격 기술',nextMoves),label('연속 기술 명중 수 (0 = 기본)',hits));
    const field = make('div',{class:'calc-fields'});
    field.append(label('배틀 형식',format),label('날씨',weather),label('필드',terrain));
    const flags = make('div',{class:'calc-checks'});
    flags.append(critical.node,reflect.node,light.node,veil.node,protect.node,protectFirstOnly.node,helping.node,guard.node,rock.node,removeItem.node);
    const residual = make('div',{class:'calc-fields'});
    residual.append(label('압정 진입 피해',spike),label('턴 종료 회복 HP (직접 입력)',heal),label('턴 종료 추가 피해 HP (직접 입력)',chip));
    const swap = button('공격 방향 바꾸기',() => {
      reversed = !reversed;
      firstMoves.value = '';
      nextMoves.value = '';
      update();
    });
    view.querySelector('#damageSwap').append(swap);
    options.append(moveControls,manual,field,flags,residual);
    options.addEventListener('input',update);
    options.addEventListener('change',update);

    function update() {
      const attacker = (reversed ? right : left).get();
      const defender = (reversed ? left : right).get();
      const directionLabel = reversed ? '상대 → 나' : '나 → 상대';
      direction.textContent = attacker && defender ?
        directionLabel + ' · ' + attacker.species.name + ' → ' + defender.species.name : directionLabel;
      pickMove(firstMoves,attacker,false);
      pickMove(nextMoves,attacker,true);
      manual.hidden = firstMoves.value !== '@custom';
      protectFirstOnly.input.disabled = !protect.input.checked;
      if (!attacker || !defender || !firstMoves.value) {
        results.textContent = '양쪽 포켓몬과 첫 공격 기술을 선택하세요.';
        return;
      }
      try {
        const a = buildPokemon(attacker);
        const d = buildPokemon(defender);
        const maxHP = d.maxHP();
        const startHP = Math.max(1,Math.floor(maxHP*defender.health/100));
        const typeIds = defender.species.types.map(value=>value.toLowerCase());
        const grounded = !typeIds.includes('flying') && defender.ability !== 'Levitate' && defender.item !== 'Air Balloon' ||
          defender.item === 'Iron Ball';
        const hazardImmune = defender.item === 'Heavy-Duty Boots' || defender.ability === 'Magic Guard';
        const rockMultiplier = typeIds.reduce((value,typeId)=>value*typeEffectiveness('rock',typeId),1);
        const rockDamage = rock.input.checked && !hazardImmune ? Math.max(1,Math.floor(maxHP*rockMultiplier/8)) : 0;
        const spikeDamage = !hazardImmune && grounded ? [0,Math.floor(maxHP/8),Math.floor(maxHP/6),Math.floor(maxHP/4)][Number(spike.value)] : 0;
        const hp = Math.max(0,startHP-rockDamage-spikeDamage);
        if (!hp) {
          results.textContent = '진입 피해만으로 기절합니다.';
          return;
        }
        const manualMove = {type:type.value,category:category.value,power:numberFrom(power,80),spread:spread.input.checked};
        const move = buildMove(firstMoves.value,manualMove,attacker,critical.input.checked,numberFrom(hits,0));
        const follow = nextMoves.value ?
          buildMove(nextMoves.value,manualMove,attacker,critical.input.checked,numberFrom(hits,0)) : move;
        if (!move || !follow) {
          results.textContent = '이 기술의 위력 또는 효과 데이터가 부족합니다. 첫 공격에서 직접 입력을 사용할 수 있습니다.';
          return;
        }
        const battleField = new engine.Field({
          gameType:format.value,weather:weather.value || undefined,terrain:terrain.value || undefined,
          attackerSide:{isHelpingHand:helping.input.checked},
          defenderSide:{
            isReflect:reflect.input.checked,isLightScreen:light.input.checked,isAuroraVeil:veil.input.checked,
            isProtected:protect.input.checked,isFriendGuard:guard.input.checked
          }
        });
        const firstResult = engine.calculate(gen,buildPokemon(attacker,Math.max(1,Math.floor(a.maxHP()*attacker.health/100))),
          buildPokemon(defender,hp),move,battleField);
        const first = calcDamageOutcomes(firstResult.damage);
        const [low,high] = firstResult.range();
        const followHP = Math.max(1,hp-Math.max(0,low));
        const followField = battleField.clone();
        if (protectFirstOnly.input.checked) followField.defenderSide.isProtected = false;
        const followResult = engine.calculate(gen,buildPokemon(attacker,Math.max(1,Math.floor(a.maxHP()*attacker.health/100))),
          buildPokemon(defender,followHP,removeItem.input.checked),follow,followField);
        const repeated = calcDamageOutcomes(followResult.damage);
        const canUseHitProtection = !protect.input.checked && hp === maxHP &&
          (defender.item==='Focus Sash' || defender.ability==='Sturdy') && move.hits === 1 &&
          !Array.isArray(firstResult.damage?.[0]) &&
          (defender.item==='Focus Sash' || !['Mold Breaker','Teravolt','Turboblaze'].includes(attacker.ability));
        const actualFirst = canUseHitProtection ? new Map() : first;
        if (canUseHitProtection) {
          for (const [damage,chance] of first) addOutcome(actualFirst,Math.min(damage,hp-1),chance);
        }
        const ko = calcKO(actualFirst,repeated,hp,maxHP,numberFrom(heal,0),numberFrom(chip,0));
        const notice = [];
        if (firstMoves.value !== '@custom') {
          const source = lookupMove(firstMoves.value);
          if (!source.current) notice.push(source.old ? '이 기술은 기존 세대의 기술 데이터로 계산했습니다.' :
            '이 기술은 도감의 타입·분류·위력만 사용했습니다.');
        }
        if (defender.itemLabel && !defender.item) notice.push('상대 도구 효과 데이터 없음');
        if (attacker.itemLabel && !attacker.item) notice.push('공격 도구 효과 데이터 없음');
        if (canUseHitProtection) notice.push('기합의띠 또는 옹골참으로 첫 공격의 기절을 막는 경우를 타수에 반영했습니다.');
        if (!high) notice.push('방어, 타입·특성 무효 또는 변화 기술로 직접 피해 없음');
        renderResult(results,firstResult,followResult,ko,low,high,hp,maxHP,rockDamage+spikeDamage,notice);
      } catch (error) {
        console.warn('푸끼먼 대미지 계산',error);
        results.textContent = '이 기술·폼 조합의 계산 데이터가 부족합니다. 다른 기술 또는 직접 입력으로 계산할 수 있습니다.';
      }
    }

    function renderResult(container, first, follow, ko, low, high, hp, maxHP, hazards, messages) {
      const title = make('h3',{}, '대미지 결과');
      const headline = make('strong',{class:'calc-number'},low+'–'+high+' HP');
      const percent = make('p',{},(low/maxHP*100).toFixed(1)+'–'+(high/maxHP*100).toFixed(1)+'% · 상대 현재 HP '+hp+' / '+maxHP+
        (hazards ? ' · 진입 피해 '+hazards : ''));
      const summary = make('p',{class:'calc-ko'},ko.guaranteed ?
        (ko.guaranteed === 1 ? '확정 1타' : '확정 '+ko.guaranteed+'타') : '8회 내 확정 기절 없음');
      const tape = make('div',{class:'calc-ko-list'});
      for (const turn of ko.turns.filter(entry=>entry.turn<=4)) {
        tape.append(make('span',{},turn.turn+'회 내 '+formatPercent(turn.probability)));
      }
      const followRange = follow.range();
      const firstHits = first.move.hits > 1 ? ' · 첫 기술 '+first.move.hits+'회 명중' : '';
      const extra = make('p',{class:'party-note'},'이후 공격 기준 '+followRange[0]+'–'+followRange[1]+' HP · '+(statDisplay[first.move.category] || '')+firstHits);
      const foot = make('p',{class:'party-note'},'명중을 전제로 한 누적 확률입니다. 이후 공격은 표시된 범위를 반복하며, 자동 도구 소모·랭크 변화·회복기는 추적하지 않습니다.');
      container.replaceChildren(title,headline,percent,summary,tape,extra,foot);
      for (const message of messages) container.append(make('p',{class:'party-note'},message));
    }

    return {refreshSets:()=>{left.refreshSets();right.refreshSets();},update};
  }

  function makeSpeedUI() {
    const view = root.querySelector('#speedPane');
    const weather = selectOptions(objOptions(CALC_WEATHER));
    const terrain = selectOptions(objOptions(CALC_TERRAIN));
    const trickRoom = check('트릭룸');
    const field = view.querySelector('#speedOptions');
    field.append(label('날씨',weather),label('필드',terrain),trickRoom.node);
    const left = buildSide(view.querySelector('#speedA'),'내 포켓몬',true,update);
    const right = buildSide(view.querySelector('#speedB'),'상대 포켓몬',true,update);
    field.addEventListener('input',update);
    field.addEventListener('change',update);
    const result = view.querySelector('#speedResult');

    const waitMove = new engine.Move(gen,'Protect');
    function getSpeed(a,b,sp = a.sp.spe) {
      const lead = buildPokemon({...a,sp:{...a.sp,spe:sp}});
      const opponent = buildPokemon(b);
      const field = new engine.Field({
        weather:weather.value || undefined,terrain:terrain.value || undefined,
        attackerSide:{isTailwind:a.tailwind}, defenderSide:{isTailwind:b.tailwind}
      });
      const result = engine.calculate(gen,lead,opponent,waitMove,field);
      return {
        mine:{raw:lead.rawStats.spe,final:result.attacker.stats.spe},
        other:{raw:opponent.rawStats.spe,final:result.defender.stats.spe}
      };
    }
    function update() {
      const a = left.get(), b = right.get();
      if (!a || !b) {
        result.textContent = '양쪽 포켓몬을 선택하면 행동 순서가 표시됩니다.';
        return;
      }
      const {mine,other} = getSpeed(a,b);
      const order = calcTurnOrder(mine.final,other.final,a.priority,b.priority,trickRoom.input.checked);
      const title = make('h3',{},'행동 순서');
      const headline = make('strong',{class:'calc-number'},order > 0 ? '내 '+a.species.name+' 선공' :
        order < 0 ? '상대 '+b.species.name+' 선공' : '동속 · 선공 50%');
      const values = make('div',{class:'calc-ko-list'});
      values.append(make('span',{},a.species.name+' '+mine.final+' (기본 '+mine.raw+')'),
        make('span',{},b.species.name+' '+other.final+' (기본 '+other.raw+')'));
      const rule = make('p',{class:'party-note'},a.priority!==b.priority ? '우선도가 높은 기술이 먼저 행동합니다.' :
        trickRoom.input.checked ? '같은 우선도에서 트릭룸으로 느린 쪽이 먼저 행동합니다.' :
          '같은 우선도에서 최종 스피드가 높은 쪽이 먼저 행동합니다.');
      const winning = [];
      if (a.priority === b.priority) {
        for (let sp=0;sp<=32;sp++) {
          const candidate = getSpeed(a,b,sp);
          if (calcTurnOrder(candidate.mine.final,candidate.other.final,a.priority,b.priority,trickRoom.input.checked)>0) winning.push(sp);
        }
      }
      const target = a.priority !== b.priority ? '현재 우선도에서는 SP를 바꿔도 순서가 달라지지 않습니다.' :
        winning.length ? '내 선공 가능 스피드 SP '+winning[0]+'–'+winning.at(-1) :
          '현재 조건에서 0–32 SP로 선공을 확정할 수 없습니다.';
      result.replaceChildren(title,headline,values,rule,make('p',{class:'calc-ko'},target));
      if (a.itemLabel && !a.item || b.itemLabel && !b.item) {
        result.append(make('p',{class:'party-note'},'일부 도구의 스피드 효과 데이터가 없습니다.'));
      }
    }
    return {refreshSets:()=>{left.refreshSets();right.refreshSets();},update};
  }

  const damage = makeDamageUI();
  const speed = makeSpeedUI();
  const panes = {damage:root.querySelector('#damagePane'),speed:root.querySelector('#speedPane')};
  function show(mode) {
    Object.entries(panes).forEach(([id,pane])=>{pane.hidden=id!==mode;});
    root.querySelectorAll('[data-calc-mode]').forEach(button=>
      button.setAttribute('aria-pressed',String(button.dataset.calcMode===mode)));
    const page = mode==='damage' ? damage : speed;
    page.refreshSets();
    page.update();
  }
  root.querySelectorAll('[data-calc-mode]').forEach(button=>button.onclick=()=>show(button.dataset.calcMode));
  startup.hidden = true;
  show('damage');
  return {refreshSets:()=>{damage.refreshSets();speed.refreshSets();}};
}
