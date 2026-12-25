# 아트 디렉션 — 워드 서바이버

- **장르·시점**: 한 화면 탑다운 생존 액션 (960×540 캔버스)
- **세계관**: 밤의 고대 마법 도서관. 견습 마법사가 잉크 괴물과 종이 박쥐, 책 골렘, 저주받은 마도서를 영단어의 힘으로 물리친다.
- **화풍**: 자체 LoRA `dpxl` 픽셀 디오라마. 남색·청록 바탕에 금색·마젠타 포인트.
- **규격**: 캐릭터·일반 몬스터 64×64(화면에서 50~84px로 그림), 보스 96×96(화면 160~180px), 배경 1024×576.
- **스프라이트 프롬프트**: `dpxl style, pixel art (character|monster) sprite of <대상>, full body, front view, chunky readable silhouette, plain light background <lora:dpxl:1.0>` → `pixelize`(remove_bg, pixel_width 64)
- **바닥**: 어두운 남색 판석이라 몬스터는 밝고 채도 높은 색(마젠타, 보라, 주황 눈)으로 만든다. 검은 몬스터는 바닥에 묻혀서 쓰지 않는다.
- **움직임**: 일반 적과 주인공은 그림 두 장(기본 + `_w`)을 번갈아 쓴다. 새 적을 만들면 두 번째 동작도 함께 만든다(방법은 `assets/ASSETS.md`).
- **기준 이미지**: `assets/sprites/hero.png`(주인공), `assets/backgrounds/ws_title.webp`(키 아트)
