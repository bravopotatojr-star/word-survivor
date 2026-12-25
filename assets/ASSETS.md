# 에셋 목록

모두 potato-gpu(로컬 RTX 3070)로 만들었다. 이미지 접미사는 `docs/art-direction.md` 참고.

| 파일 | 도구 | 프롬프트 요지 | seed | 후처리 |
|---|---|---|---|---|
| sprites/hero.png | generate_image 640² | young apprentice wizard student, navy robe with golden trim, glowing spellbook, pointed hat | 11 | pixelize 64, remove_bg |
| sprites/slime.png | generate_image 640² | bright magenta pink ink slime blob, glowing yellow eyes, toothy grin | 35 | pixelize 64, remove_bg |
| sprites/bat.png | generate_image 640² | purple bat made of folded torn paper pages, red glowing eyes | 32 | pixelize 64, remove_bg |
| sprites/golem.png | generate_image 640² | bulky golem built from stacked old leather books, orange glowing eyes | 33 | pixelize 64, remove_bg |
| sprites/boss.png | generate_image 640² | giant cursed grimoire book with a single huge red eye, purple aura, chains | 34 | pixelize 96, remove_bg |
| backgrounds/ws_ground.webp | generate_image 1024×576 | top-down ancient magic library stone floor, navy/teal flagstones, glowing runes, moss (dpxl 0.6) | 21 | 없음 |
| backgrounds/ws_title.webp | generate_image 1024×576 | dpxl diorama of a magic library hall at night, wizard student facing ink monsters | 41 | 없음 |
| bgm/bgm_battle.mp3 | music 80초, 140bpm, A minor | energetic 16-bit chiptune battle theme, adventurous fantasy | 314068609 | ffmpeg mp3 128k |
| sprites/bull.png | generate_image 640² | 잉크로 된 황소 보스(첫 보스) | 51 | pixelize 96, remove_bg |
| sprites/owl.png | generate_image 640² | 부엉이 사서 보스(두 번째 보스) | 52 | pixelize 96, remove_bg |
| sprites/imp.png | generate_image 640² | 원거리 공격을 하는 주황색 임프 | 53 | pixelize 64, remove_bg |
| sprites/chest.png | generate_image 640² | 보물 상자 | 54 | pixelize 48, remove_bg |
| bgm/bgm_title.mp3 | music | 타이틀 화면용 곡 | 648177438 | ffmpeg mp3 |
| bgm/bgm_boss.mp3 | music | 보스전용 곡 | 1883005737 | ffmpeg mp3 |
| sfx/sfx_*.mp3 (13개) | sfx | shoot, kill, gem, correct, wrong, levelup, hurt, boss, win, lose, nova, chest, warn | - | ffmpeg 무음 제거, 모노 96k |

bull·owl·imp·chest와 효과음의 정확한 프롬프트 문구는 기록해 두지 못했다. 다시 만들 때는 위 요지와 `docs/art-direction.md`의 접미사를 쓴다.
| voice/shout_1~3.mp3 | tts (Korean, design) | "스파크!", "썬더!!", "메테오!!!" · voice: A teenage boy wizard shouting a spell name in battle, loud, energetic, powerful anime-style battle cry | 7 | ffmpeg 무음 제거, loudnorm, 모노 96k |

## 서체 (assets/fonts)
- Black Han Sans, Noto Sans KR(500/700/900) — Google Fonts에서 받은 woff2 조각 212개 + fonts.css. 둘 다 SIL Open Font License 1.1.
- 다시 받을 때: Google Fonts css2 주소(family=Black+Han+Sans&family=Noto+Sans+KR:wght@500;700;900)의 woff2를 모두 받아 fonts.css의 주소를 파일명으로 바꾼다.
- 서체 라이선스 전문: assets/fonts/OFL-BlackHanSans.txt, OFL-NotoSansKR.txt (google/fonts 저장소의 OFL.txt 그대로). 전체 저작권 표기는 루트의 LICENSE.
- 배경 두 장은 내려받는 크기를 줄이려고 WebP(품질 84)로 바꿔 넣었다(PNG 1.8MB → 91KB). 원본 PNG는 git 기록에 있다.

## 추가 보스 3종 (자리마다 둘 중 하나가 나온다)
| 파일 | 도구 | 프롬프트 요지 | seed | 후처리 |
|---|---|---|---|---|
| sprites/worm.png | generate_image 640² | giant fat bookworm queen caterpillar boss, lime green segmented body, golden crown, magenta eyes, chewing a torn book page | 61 | pixelize 96, remove_bg |
| sprites/knight.png | generate_image 640² | haunted empty suit of armor knight boss, silver and cyan plate armor, blue ghost flame in the helmet, giant golden quill pen as a lance | 62 | pixelize 96, remove_bg |
| sprites/dragon.png | generate_image 640² | ink dragon boss, coiled serpent dragon of magenta and violet ink, glowing yellow eyes, golden horns, dripping ink | 63 | pixelize 96, remove_bg |

프롬프트 틀은 `docs/art-direction.md`의 스프라이트 프롬프트(`dpxl style, pixel art monster sprite of …, full body, front view, chunky readable silhouette, plain light background <lora:dpxl:1.0>`).

## 드롭 아이템 (64×64)

| 파일 | 도구 | 프롬프트 요지 | seed | 후처리 |
|---|---|---|---|---|
| sprites/it_bomb.png | generate_image 640² (dpxl 1.0) | round black bomb with a lit sparkling fuse, item icon | 71 | pixelize 64 + remove_bg |
| sprites/it_magnet.png | 〃 | red and silver horseshoe magnet with blue sparks | 72 | 〃 |
| sprites/it_heart.png | 〃 | red heart potion in a round glass bottle with a cork | 73 | 〃 |
| sprites/it_clock.png | 〃 | golden hourglass with glowing cyan sand | 74 | 〃 |

## 새 무기 (64×64)

| 파일 | 도구 | 프롬프트 요지 | seed | 후처리 |
|---|---|---|---|---|
| sprites/w_drone.png | generate_image 640² (dpxl 1.0) | small round floating brass magic drone, one glowing cyan eye, propeller wings | 81 | pixelize 64 + remove_bg |
| sprites/w_rocket.png | 〃 | small red and white rocket pointing right, flame at the back | 82 | 〃 |
| sprites/w_boom.png | 〃 | wooden V-shaped boomerang with blue runes and golden tips | 83 | 〃 |

## 스테이지 바닥 (2~5스테이지)

generate_image 1024×576 (dpxl 0.6)로 만든 뒤, 벽이 보이는 가장자리를 잘라내고(ffmpeg crop) 밝기·채도를 낮춰 webp로 저장했다. 게임에서는 좌우·상하로 뒤집어 이어 붙인다.

| 파일 | 프롬프트 요지 | seed | 후처리 |
|---|---|---|---|
| backgrounds/ws_ground2.webp | ancient magic archive floor, warm sandstone and amber flagstones, scroll fragments, golden arcane circles | 22 | crop 780×370, brightness −0.26, saturation 0.7 |
| backgrounds/ws_ground3.webp | flooded overgrown library floor, dark green mossy flagstones, roots and mushrooms | 23 | crop 780×400, brightness −0.14, saturation 0.4 |
| backgrounds/ws_ground4.webp | dark obsidian throne hall floor, black and crimson flagstones, glowing red cracks | 24 | crop 780×400, brightness +0.07, contrast 1.15 |
| backgrounds/ws_ground5.webp | celestial observatory library floor, violet marble, golden star map inlaid | 25 | crop 760×390, brightness −0.08 |

## 손님 보스: 🐉 엘 드라곤 사부 (「AMIGOS PARAÍSO」의 사부님)

| 파일 | 도구 | 프롬프트 요지 / 대사 | seed | 후처리 |
|---|---|---|---|---|
| sprites/sifu.png | generate_image 640² (dpxl 1.0) | fit kung fu master about 60, half bald (bald top, short black hair on sides and back), clean shaven, yellow one-piece tracksuit with black side stripes, yellow sneakers, wooden nunchaku, low stance | 93 | pixelize 96, remove_bg |
| voice/sifu_1.mp3 | tts (English, 목소리 디자인) | "Knowing is not enough. We must apply." — deep resonant baritone, calm, slow dramatic delivery | 11 | 음량 1.6배, mp3 96k |
| voice/sifu_2.mp3 | tts | "Willing is not enough. We must do." (같은 목소리 묘사) | 11 | 위와 같음 |
| voice/sifu_kiai.mp3 | tts | 기합 "Whaaa-taaah!" — sharp explosive kung fu battle cry | 5 | 위와 같음 |

얼굴은 실존 인물을 본뜨지 않았고, 차림(검은 줄 노란 츄리닝·노란 운동화·쌍절곤)으로 옛 쿵푸 영화에 대한 오마주를 살렸다. 인용구는 괴테의 말.

## 스테이지 2~5 전용 적·보스 (sprites/s{2..5}_{slime,bat,imp,b1,b2,b3}.png)

generate_image 640² (dpxl 1.0, "pixel art game monster sprite of …, full body, front view, thick dark outline, plain light background") → pixelize(remove_bg, 적 64 / 보스 96). 움직임은 기존 적·보스의 틀을 그대로 쓰고 모습과 이름만 바뀐다.

| 스테이지 | slime / bat / imp 자리 (seed) | 보스 1 / 2 / 3 (seed) |
|---|---|---|
| 2 | 잉크 단지 201 / 종이새 202 / 해골 궁수 203 | 궁수 대장 221 / 쇠뇌 골렘 222 / 잉크 궁수왕 223 |
| 3 | 독두꺼비 204 / 늪 모기 205 / 독버섯 206 | 늪 두꺼비 대왕 224 / 독버섯 마녀 225 / 늪의 괴수 226 |
| 4 | 흑갑 병사 207 / 가고일 208 / 붉은 마법사 209 | 흑철 대장군 227 / 쌍검 처형자 228 / 핏빛 왕 229 |
| 5 | 별 도깨비 210 / 우주 나방 211 / 점성술사 212 | 별자리 거인 230 / 혜성 마법사 231 / 천구의 용 232 |

## NPC (sprites/npc_*.png, 96×96)

generate_image 640² (dpxl 1.0, "pixel art game character portrait sprite of …, half body, front view") → pixelize 96, remove_bg.

| 파일 | 누구 | seed |
|---|---|---|
| npc_goblin.png | 상점의 비열한 고블린 상인 (큰 배낭, 돈주머니) | 301 |
| npc_lib.png | 도감의 유령 사서 (둥근 안경, 빛나는 책) | 302 |
| npc_rev.png | 리벤지의 외눈 검객 (안대, 붉은 목도리) | 303 |

## 주인공·일반 적 새 그림과 두 번째 동작 (2026-12-25)

어두워서 바닥에 묻히던 그림을 밝은 색으로 다시 만들고, 모든 일반 적과 주인공에 걷기·날갯짓용 두 번째 그림(`*_w.png`, 주인공은 `hero_w1`·`hero_w2`)을 붙였다.

- 기본 그림: generate_image 640² (dpxl 1.0, "pixel art game monster sprite of …, full body, front view, thick dark outline, bright saturated colors, chunky readable silhouette, plain light background") → pixelize 64 + remove_bg
- 두 번째 동작: 기본 그림의 640² 원본을 `ref_images`로 넣고 "exactly the same creature, same colors, same size and position … now walking mid-stride / wings folded down low" → pixelize 64 + remove_bg, `palette_from`은 기본 그림 원본
- 잘 안 바뀌는 날짐승·덩치는 "same position"을 빼고 "wing tips pointing down to the ground", "left knee raised high"처럼 자세를 구체적으로 적어야 바뀐다

| 파일 | 대상 | 기본 seed | 동작 seed |
|---|---|---|---|
| hero, hero_w1, hero_w2 | 밝은 파란 로브의 견습 마법사, 금빛 주문서 | 11 | 11, 12 |
| slime(_w) | 마젠타 잉크 슬라임(눌린 모습) | 35 | 35 |
| bat(_w) | 보라 종이 박쥐(날개 접음) | 32 | 132 |
| imp(_w) | 깃펜 든 주황 임프 | 53 | 53 |
| golem(_w) | 책 골렘 | 33 | 133 |
| s2_slime(_w) | 청록 잉크 단지 | 201 | 201 |
| s2_bat_w, s2_imp_w | 종이새, 해골 궁수(기본 그림은 그대로) | — | 302, 203 |
| s3_slime_w, s3_bat_w, s3_imp_w | 독두꺼비(도약), 늪 모기, 독버섯(기본 그림은 그대로) | — | 304, 205, 206 |
| s4_slime(_w) | 은빛 갑옷에 붉은 깃 병사 | 407 | 407 |
| s4_bat(_w) | 회색 석상 가고일, 붉은 날개 | 408 | 508 |
| s4_imp(_w) | 붉은 로브 전투 마법사 | 409 | 409 |
| s5_slime_w | 별 도깨비(기본 그림은 그대로) | — | 210 |
| s5_bat(_w) | 별무늬 날개의 우주 나방 | 211 | 211 |
| s5_imp(_w) | 하늘색 별 로브 점성술사 | 212 | 212 |

남은 것: 보스들은 두 번째 동작이 없다.

## 4스테이지 보스 새 그림 (2026-12-25)

어두워서 코드로 밝혀 쓰던 셋을 밝은 색으로 다시 만들고 덧입힘 코드를 없앴다. generate_image 640² (dpxl 1.0, "pixel art game boss monster sprite of …, full body, front view, thick dark outline, bright saturated colors, chunky readable silhouette, plain light background") → pixelize 96 + remove_bg.

| 파일 | 대상 | seed |
|---|---|---|
| s4_b1 | 금테 두른 강철빛 파란 갑옷의 대장군, 붉은 망토와 대검 | 627 |
| s4_b2 | 진홍 두건에 해골 가면, 쌍검 처형자 | 628 |
| s4_b3 | 진홍·금 갑옷과 보라 망토의 해골 왕, 금 홀 | 630 |

## 효과음 추가 17종 (2026-12-25)

sfx(MOSS-SoundEffect v2, seed 1 또는 7) → 이 PC의 ffmpeg로 소리 나는 구간만 자르고 최고점 -3dB로 맞춘 뒤 모노 96k mp3. **0.5~0.6초로 시키면 무음이 나온다. 짧은 소리도 2초로 뽑아서 잘라 쓴다.**
게임 안 음량은 game.js의 MIX 표 한 곳에서 정한다(파일의 평균 음량을 재서 잔소리 -30dB대, 알림 -24dB대, 큰 사건 -12~-16dB대가 되게 맞춤).

| 파일 | 쓰임 | 프롬프트 요지 |
|---|---|---|
| sfx_click | 모든 단추 | wooden UI button click |
| sfx_hit | 적이 맞고 버틸 때 | punch hitting a soft body |
| sfx_eshot | 적의 원거리 공격 | magic bolt zap, low tone |
| sfx_block | 책이 탄을 막을 때 | projectile deflected by a metal shield |
| sfx_boom | 드론 로켓·유성 폭발 | small muffled explosion |
| sfx_whoosh | 부메랑 던지기 | spinning boomerang whoosh |
| sfx_tick | 문제 마지막 3초 | clock tick |
| sfx_open | 문제가 뜰 때 | page turn swish |
| sfx_coin | 상점 구매·결과 정산 | gold coin clink |
| sfx_pick | 강화 고르기 | power-up select pluck |
| sfx_evolve | 진화·최종 진화 | rising shimmer fanfare |
| sfx_ready | 필살 게이지 가득 | charged bell ping |
| sfx_stamp | 맞힌 단어가 다시 찍힐 때 | rubber stamp thump |
| sfx_slip | 자물쇠 글자 틀림 | padlock rattle |
| sfx_heal / sfx_magnet / sfx_ice | 하트·자석·빙결 아이템 | healing chime / vacuum whoosh / ice crackle |
