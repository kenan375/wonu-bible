# 원어서재

개역개정과 히브리어·헬라어 원문을 나란히 읽고, 단어를 눌러 문법·사전·용례(컨코던스)를 보고, 노트를 옵시디언 말씀서재용 마크다운으로 내보내는 개인용 원어 성경 웹앱(PWA)입니다.

- 앱 주소: https://kenan375.github.io/wonu-bible/
- 안드로이드 크롬에서 열고 메뉴 ⋮ → **홈 화면에 추가(앱 설치)**

## 한글 본문
이 저장소에는 한글 성경 본문이 들어 있지 않습니다. 사용자가 자기 기기에서 갖고 있는 성경 파일(.bdb, SQLite)을 앱 설정에서 불러오면 그 기기의 브라우저 저장소에만 보관됩니다.

## 원어 데이터 출처
히브리어 구약(TAHOT), 헬라어 신약(TAGNT), 스트롱 사전(TBESH·TBESG), 문법 코드(TEHMC·TEGMC):
**STEPBible.org — Tyndale House, Cambridge**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
https://github.com/STEPBible/STEPBible-Data

앱용 JSON으로 바꾸면서 형식을 바꾸고 문법 설명을 한국어로 옮겼습니다.

관주(약 43만 개, 추천 수 순): **OpenBible.info** Cross References, [CC BY](https://creativecommons.org/licenses/by/4.0/) (scrollmapper/bible_databases 경유).

70인역: **Swete 판** (Open Greek and Latin First1KGreek, nathans/lxx-swete), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). 장절을 개역개정에 맞춰 다시 배열했고, 문법 분해는 신약 같은 형태에서 추정한 값입니다. 이 70인역 파생 데이터(data/lxx)는 CC BY-SA 4.0으로 공개합니다.

역본: **개역한글(1961)** — 발행 후 50년 보호 기간 만료, **KJV·ASV·YLT·Darby·BSB** — 퍼블릭 도메인 (scrollmapper/bible_databases 경유). 개역개정 등 저작권이 있는 역본은 저장소에 없고, 사용자가 자기 기기에서 불러옵니다.

영어 주석(카테타 패드): 존 길, 칼빈, 매튜 헨리, 아담 클라크, JFB, 카일-델리취 — 퍼블릭 도메인. 앱이 [Free Use Bible API](https://bible.helloao.org)에서 필요할 때 불러옵니다(저장소에는 포함하지 않음).

인물·지명 사전: STEPBible.org **TIPNR**, CC BY 4.0. 자주 나오는 720개 항목에 한글 이름, 300개에 한국어 짧은 설명을 덧붙였습니다.

복음서 대조표: **A. T. Robertson, A Harmony of the Gospels (1922)** — 퍼블릭 도메인 (Project Gutenberg #36264). 사건 185개의 장절을 옮기고 제목은 한국어로 새로 붙였습니다(data/harmony.json).

신약의 구약 인용: **Bible Quotation Database** (Luke Plant, https://github.com/spookylukey/bible-quotation-database) — 퍼블릭 도메인. 신약→구약 806쌍(직접 인용 327)을 앱용으로 옮겼습니다(data/quotes.json).

SQLite 읽기: [sql.js](https://github.com/sql-js/sql.js) (MIT).
