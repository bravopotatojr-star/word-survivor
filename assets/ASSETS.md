# 에셋 목록

모두 potato-gpu(로컬 RTX 3070)로 만들었다. 이미지 접미사는 `docs/art-direction.md` 참고.

| 파일 | 도구 | 프롬프트 요지 | seed | 후처리 |
|---|---|---|---|---|
| sprites/hero.png | generate_image 640² | young apprentice wizard student, navy robe with golden trim, glowing spellbook, pointed hat | 11 | pixelize 64, remove_bg |
| sprites/slime.png | generate_image 640² | bright magenta pink ink slime blob, glowing yellow eyes, toothy grin | 35 | pixelize 64, remove_bg |
| sprites/bat.png | generate_image 640² | purple bat made of folded torn paper pages, red glowing eyes | 32 | pixelize 64, remove_bg |
| sprites/golem.png | generate_image 640² | bulky golem built from stacked old leather books, orange glowing eyes | 33 | pixelize 64, remove_bg |
| sprites/boss.png | generate_image 640² | giant cursed grimoire book with a single huge red eye, purple aura, chains | 34 | pixelize 96, remove_bg |
| backgrounds/ws_ground.png | generate_image 1024×576 | top-down ancient magic library stone floor, navy/teal flagstones, glowing runes, moss (dpxl 0.6) | 21 | 없음 |
| backgrounds/ws_title.png | generate_image 1024×576 | dpxl diorama of a magic library hall at night, wizard student facing ink monsters | 41 | 없음 |
| bgm/bgm_battle.mp3 | music 80초, 140bpm, A minor | energetic 16-bit chiptune battle theme, adventurous fantasy | 314068609 | ffmpeg mp3 128k |
