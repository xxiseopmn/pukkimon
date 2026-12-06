# 푸끼먼 — 포켓몬 한국어 통합 도감

포켓몬 정보를 찾아볼 수 있도록 제작한 개인용 한국어 통합 도감입니다. iPad에서 웹 앱처럼 사용하고, 네트워크 연결이 없는 환경에서도 열람할 수 있도록 구성한 프로젝트입니다.

## 현재 도감 기능과 데이터

| 화면 | 수록 건수 | 볼 수 있는 내용 |
| --- | ---: | --- |
| 전국도감 | 1,025 | 도감번호, 타입, 특성, 종족값, 진화 전 정보 등 |
| 기술 | 900 | 타입, 분류, 위력, 명중률, PP, 우선도와 효과 설명 |
| 특성 | 314 | 이름과 효과 |
| 도구 | 583 | 이름과 사용·배틀 효과 |

- 전국도감의 포켓몬 상세에서 기본 정보, 특성 및 효과, 종족값을 확인한다. **습득 기술 보기**는 해당 포켓몬의 전용 기술 목록을 연다.
- 기술 상세에서 효과 설명과 배울 수 있는 포켓몬을 확인한다. 포켓몬과 기술 상세를 양방향으로 이동할 수 있다. 습득 목록은 포켓몬과 확인된 폼별로 챔피언스, 스칼렛·바이올렛, 이전 수록작 순서로 적용한다.
- 전국도감은 세대·타입 필터를 제공한다. 포켓몬 상세에서 전후 진화와 다른 모습·메가진화 전용 페이지, 이로치 이미지, 이전·다음 도감번호를 확인한다. 특성 상세에서는 효과와 보유 포켓몬을 확인한다.
- `index.html`의 `pokedata` JSON은 도감, 파티 편집과 계산기가 공유한다.

## 파티 짜기

왼쪽 상단 메뉴에서 **파티 짜기**를 열어 6개 슬롯에 포켓몬을 넣고, 특성·도구·기술 4개·성격·SP·개체값을 편집한다. 여러 파티는 이 브라우저에 자동 저장되며, 선택한 파티를 삭제할 수 있다. 능력치 표에 종족값, SP, 개체값, 챔피언스 Lv.50 수치를 함께 표시한다.

- SP는 능력치당 32, 합계 66까지 배분한다. 챔피언스 수치는 개체값 31을 기준으로 계산하며, 사용자가 입력한 개체값은 참고용으로 따로 저장한다.
- 파티 짜기와 계산기는 도감과 같은 습득 목록을 사용한다. 선택한 폼에 개별 자료가 있으면 해당 목록을 우선 사용한다.
- 챔피언스에서 확인된 기술은 챔피언스 PP를 표시하며, 그 밖의 기술은 기존 PP를 표시한다. 저장한 기술이 새 습득 목록에서 빠졌으면 편집기에서 기존 선택을 표시한다. 이 자료는 랭크 규정별 참가 가능 여부를 확인하는 데 쓰이지 않는다.
- 능력치 계산 기준은 [Stat point](https://bulbapedia.bulbagarden.net/wiki/Stat_point), PP 규칙은 [Pokémon Champions](https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_Champions)를 참고한다.

## 타입 상성표

왼쪽 메뉴 또는 도감의 **타입 상성표**에서 18타입의 공격·방어 배율을 확인한다. 받는 기술의 배율은 주 타입과 보조 타입에 대한 값을 곱한다. 기술 타입을 선택하면 효과가 좋거나 약하거나 무효인 방어 타입을 볼 수 있다. [6세대 이후 타입 상성표](https://bulbapedia.bulbagarden.net/wiki/Type/Type_chart)를 기준으로 한다.

## 계산기와 파티 상성 분석

왼쪽 메뉴의 **계산기**에서 대미지와 스피드 계산을 전환한다. 두 화면에서 저장한 파티의 포켓몬을 불러올 수 있다.

- 대미지는 [Smogon Damage Calculator](https://github.com/smogon/damage-calc/tree/70dfff311e16ec61a71c6d1cbf315b5e7cfb1a8b)의 MIT 라이선스 Champions 엔진을 사용한다. 돌격조끼·근성 등의 직접 보정은 엔진이 처리한다.
- 타수는 기술이 명중한다는 조건의 누적 확률이다. 상대의 자뭉열매 같은 일회성 열매, 먹다남은음식, 포이즌힐, 기합의띠, 상태 이상과 구슬 발동을 계산한다. 직접 입력한 회복과 피해는 이 효과에 더한다. 기술이 유발하는 랭크 변화·반동이나 상대가 행동으로 사용하는 회복은 자동 계산하지 않는다.
- 스피드는 스피드 SP·성격·랭크, 구애스카프, 마비, 순풍, 날씨·필드 특성, 기술 우선도와 트릭룸을 비교한다. 한국어와 영어 명칭 대응은 [PokéAPI의 데이터](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv)를 사용한다.
- 파티 상성 분석은 각 공격 타입의 약점·반감·무효 멤버와 그 타입에 효과 좋은 기술을 가진 멤버를 보여 준다. 배율에는 선택한 특성의 타입별 무효·반감·피해 증가 효과를 반영한다. 틀깨기, 중력, 접촉 여부 등 상대나 기술에 따라 달라지는 조건은 개별 대미지 계산에서 확인한다.

## 구성 및 동작 원리

이 저장소에는 웹 앱의 핵심 파일이 포함되어 있습니다.

| 파일 | 역할 |
| --- | --- |
| `index.html` | 도감의 웹 페이지와 앱 콘텐츠 |
| `manifest.webmanifest` | 앱 이름, 아이콘, 홈 화면 실행 형태 등의 설정 |
| `party.js` | 파티 편집, 능력치 계산, 기기 내 저장 |
| `type-chart.js` | 타입 상성표와 복합 타입 배율 |
| `battle.js` | 대미지·스피드 계산기 화면과 타수 계산 |
| `calc-engine.js`, `calc-names.js` | Smogon Champions 엔진 및 한국어 명칭 매핑 |
| `sprites.bin` | 도감이 사용하는 기본·이로치·메가 스프라이트 묶음 |
| `sw.js` | Service Worker: 주요 파일을 브라우저 캐시에 저장하고 오프라인 요청에 재사용 |
| `icon-192.png`, `icon-512.png` | 홈 화면 및 앱 아이콘 |

이러한 형태를 **PWA(Progressive Web App)** 라고 합니다. 일반 웹사이트를 iPad 홈 화면에 추가해 앱처럼 실행하도록 설계할 수 있습니다.

## 사용 방법

1. Safari에서 [푸끼먼](https://xxiseopmn.github.io/pukkimon/)을 엽니다.
2. Safari 공유 메뉴에서 **홈 화면에 추가**를 선택합니다.
3. 앱이 온라인 상태에서 처음 로드되고 Service Worker가 주요 파일을 캐시한 뒤에는, 캐시된 콘텐츠를 오프라인에서도 열 수 있도록 설계되어 있습니다.

2026년 12월 5일에 사용자가 iPad 홈 화면 실행 및 오프라인 동작을 확인했다. 배포된 Service Worker는 별도 테스트에서 캐시 분리, 온라인 갱신, 오프라인 재열기를 확인했다.

상세 화면의 기본·이로치·메가 스프라이트는 [PokéAPI Sprites](https://github.com/PokeAPI/sprites/tree/d7b009d97244ac1454f6ef44ed808ad5b9f8edab)의 기존 이미지를 사용한다. 원본 PNG 2,648장을 `sprites.bin`에 묶고, 앱이 온라인에서 처음 로드되면 Service Worker가 자동으로 캐시한다. 묶음은 4바이트 리틀엔디언 JSON 길이, UTF-8 JSON 인덱스, PNG 본문 순이다. 원본이 없는 모습은 이미지가 표시되지 않는다.

오프라인에서 화면이 열리지 않거나 이전 버전이 보이면 네트워크에 연결하고, 푸끼먼 Safari 탭과 홈 화면 앱을 닫은 뒤 홈 화면 아이콘으로 다시 열어 캐시를 갱신한다.

## 유지 관리

- 2026년 12월 5일 기준 습득 기술은 [Pokémon Showdown Champions learnsets](https://github.com/smogon/pokemon-showdown/blob/7aa073fb2e466ad984fa24619312f87e42543a46/data/mods/champions/learnsets.ts), 기술 수치와 효과 변경은 [Champions Attackdex](https://serebii.net/attackdex-champions/)와 [Updated Attacks](https://serebii.net/pokemonchampions/updatedattacks.shtml), 이전 수록작의 습득 자료는 [PokéAPI CSV](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv)를 바탕으로 작성했다. Showdown 데이터의 라이선스는 [SHOWDOWN-DATA-LICENSE.txt](SHOWDOWN-DATA-LICENSE.txt)에 포함되어 있다.

- 도감의 내용을 변경할 때는 주로 `index.html`을 수정합니다.
- 온라인에서 도감을 열면 최신 페이지를 받아 오프라인용으로 저장합니다. Service Worker를 수정할 때는 `sw.js`의 캐시 버전을 올려 이전 캐시를 정리합니다.
- 데이터 구조와 버전·출처 관리 기준은 [이슈 #3](https://github.com/xxiseopmn/pukkimon/issues/3)에서 추적합니다.
