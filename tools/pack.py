"""Собирает картинки сцены из одобренных листов Codex: python tools/pack.py
Листы лежат вне git (work/agent-exchange/jobs). Результат — public/assets/*.webp и src/scene/geometry.json
(координаты в единицах сцены 1536×1024). Печатает вес каждой картинки и сумму."""
from __future__ import annotations

import json
import os
import sys
from collections import deque
from dataclasses import dataclass

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOBS = os.path.join(ROOT, 'work', 'agent-exchange', 'jobs')
OUT = os.path.join(ROOT, 'public', 'assets')
GEOMETRY = os.path.join(ROOT, 'src', 'scene', 'geometry.json')

DAYS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18',
        '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25',
        '2026-12-28', '2026-12-29']

# Одобренные владельцем задания (10.12): задание → файл в workspace/assets.
APPROVED = {
    'house': ('house-001', 'terem-candidate.png'),
    'snowman': ('snowman-001', 'snowman.png'),
    'shutters': ('shutters-001', 'terem-shutters.png'),
    'bg': ('bg-001', 'winter-background.png'),
    'interior': ('interior-001', 'interior.png'),
    'interior_wide': ('interior-001', 'interior-wide.png'),
    'showcase': ('showcase-001', 'showcase-shutters.png'),
    'mailbox': ('mailbox-001', 'mailbox-sheet.png'),
}

# Руководители групп: номер фигурки → задание Codex. Фото — только в refs/ и work/ (вне git);
# фигурка попадает сюда лишь после «нравится» владельца.
LEADERS: dict[int, str] = {
    1: 'rg-01-003', 2: 'rg-02-002', 3: 'rg-03-003', 4: 'rg-04-003', 5: 'rg-05-003',
    6: 'rg-06-002', 7: 'rg-07-002', 8: 'rg-08-002', 9: 'rg-09-002', 10: 'rg-10-002',
}
# Рост фигурки в сцене на средней дорожке; ближняя дорожка крупнее в FIGURE_MAX_SCALE раз (src/scene/crowd.ts).
FIGURE_H = 118
FIGURE_MAX_SCALE = 1.12

SCENE_W, SCENE_H = 1536, 1024
# Положение деталей в сцене — по утверждённому эскизу refs/keyart-terem.png.
HOUSE_W, HOUSE_CX, HOUSE_BOTTOM = 860, 768, 824
SNOWMAN_H, SNOWMAN_LEFT, SNOWMAN_BOTTOM = 480, 62, 892
MAILBOX_H, MAILBOX_CX, MAILBOX_BOTTOM = 330, 1296, 852
# Труба на листе фасада (центр верхнего среза), в пикселях листа house.
CHIMNEY_IN_HOUSE = (1115, 74)
# Ось флажка: золотая кнопка на боку ящика и кольцо на конце штанги флажка — в пикселях листа mailbox.
MAILBOX_KNOB_IN_SHEET = (388, 283)
FLAG_PIVOT_IN_SHEET = (558, 501)
# Запас разрешения: картинки храним не крупнее 2× их размера в сцене.
MAX_DENSITY = 2.0


@dataclass
class Rect:
    x: int
    y: int
    w: int
    h: int
    wide: bool = False


def magenta_mask(img: Image.Image) -> np.ndarray:
    a = np.array(img.convert('RGBA')).astype(int)
    return (a[..., 0] > 200) & (a[..., 1] < 80) & (a[..., 2] > 200) & (a[..., 3] > 200)


def components(mask: np.ndarray, min_area: int) -> list[tuple[int, int, int, int, int]]:
    """Связные области маски (4-связность): (x0, y0, x1, y1, площадь), мельче min_area отбрасываются."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    out = []
    ys, xs = np.nonzero(mask)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if seen[sy, sx]:
            continue
        seen[sy, sx] = True
        q = deque([(sy, sx)])
        x0 = x1 = sx
        y0 = y1 = sy
        area = 0
        while q:
            y, x = q.popleft()
            area += 1
            x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    q.append((ny, nx))
        if area >= min_area:
            out.append((x0, y0, x1, y1, area))
    return out


def find_windows(img: Image.Image) -> list[Rect]:
    """12 проёмов фасада по маджента-маске, в порядке дней: ряды сверху вниз, в ряду слева направо. Самый широкий — витрина."""
    mask = magenta_mask(img)
    found = components(mask, min_area=max(20, mask.size // 5000))
    if len(found) != 12:
        raise ValueError(f'ожидалось 12 проёмов, найдено {len(found)}')
    rects = [Rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1) for x0, y0, x1, y1, _ in found]
    rects.sort(key=lambda r: r.y + r.h / 2)
    rows: list[list[Rect]] = []
    for r in rects:
        if rows and abs((r.y + r.h / 2) - (rows[-1][0].y + rows[-1][0].h / 2)) < rows[-1][0].h / 2:
            rows[-1].append(r)
        else:
            rows.append([r])
    ordered = [r for row in rows for r in sorted(row, key=lambda r: r.x)]
    widest = max(ordered, key=lambda r: r.w)
    widest.wide = True
    return ordered


def key_out_magenta(img: Image.Image, grow: int = 2) -> Image.Image:
    """Проёмы (маджента) становятся прозрачными; маска расширяется на grow px, чтобы не осталось розовой каймы."""
    a = np.array(img.convert('RGBA'))
    mask = magenta_mask(img)
    grown = mask.copy()
    for _ in range(grow):
        g = grown.copy()
        g[1:, :] |= grown[:-1, :]
        g[:-1, :] |= grown[1:, :]
        g[:, 1:] |= grown[:, :-1]
        g[:, :-1] |= grown[:, 1:]
        grown = g
    a[grown] = 0
    return Image.fromarray(a, 'RGBA')


def clean_alpha(img: Image.Image) -> Image.Image:
    """Почти прозрачная дымка фона (альфа < 8) → 0, цвет под прозрачным — чёрный."""
    a = np.array(img.convert('RGBA'))
    a[a[..., 3] < 8] = 0
    return Image.fromarray(a, 'RGBA')


def trim(img: Image.Image) -> tuple[Image.Image, tuple[int, int, int, int]]:
    box = img.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return img.crop(box), box


def save_webp(img: Image.Image, name: str, scene_w: float, quality: int = 86) -> int:
    """Сохраняет не крупнее MAX_DENSITY × ширины в сцене. Возвращает вес в байтах."""
    max_w = round(scene_w * MAX_DENSITY)
    if img.width > max_w:
        img = img.resize((max_w, round(img.height * max_w / img.width)), Image.LANCZOS)
    path = os.path.join(OUT, name)
    img.save(path, 'WEBP', quality=quality, method=6)
    return os.path.getsize(path)


def job_image(key: str) -> Image.Image:
    job, file = APPROVED[key]
    return Image.open(os.path.join(JOBS, job, 'workspace', 'assets', file)).convert('RGBA')


def job_asset(job: str) -> Image.Image:
    """Первая картинка из manifest.json задания."""
    workspace = os.path.join(JOBS, job, 'workspace')
    with open(os.path.join(workspace, 'manifest.json'), encoding='utf-8') as f:
        path = json.load(f)['assets'][0]['path']
    return Image.open(os.path.join(workspace, path)).convert('RGBA')


def leader_figure(img: Image.Image, n: int) -> tuple[Image.Image, dict]:
    """Фигурка без полей и её запись для geometry.json: все одного роста FIGURE_H, имя — только номер."""
    rgba = img.convert('RGBA')
    if rgba.getchannel('A').getextrema()[0] == 255:
        raise ValueError(f'Фигурка {n}: у листа нет прозрачного фона')
    fig = trim(clean_alpha(rgba))[0]
    return fig, {'src': f'rg-{n:02d}.webp', 'w': rnd(fig.width * FIGURE_H / fig.height), 'h': FIGURE_H}


def cells(sheet: Image.Image, cols: int, rows: int) -> list[Image.Image]:
    cw, ch = sheet.width // cols, sheet.height // rows
    return [trim(clean_alpha(sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))))[0] for r in range(rows) for c in range(cols)]


def rnd(v: float) -> float:
    return round(v, 1)


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    sizes: dict[str, int] = {}
    geo: dict = {'scene': {'w': SCENE_W, 'h': SCENE_H}}

    # Фон — во весь кадр.
    sizes['bg.webp'] = save_webp(job_image('bg').convert('RGB'), 'bg.webp', SCENE_W, quality=80)

    # Фасад: проёмы по маске, вырезаем, обрезаем по силуэту, ставим по эскизу.
    house_src = job_image('house')
    holes = find_windows(house_src)
    house, (tx0, ty0, tx1, ty1) = trim(clean_alpha(key_out_magenta(house_src)))
    k = HOUSE_W / house.width
    hx, hy = HOUSE_CX - HOUSE_W / 2, HOUSE_BOTTOM - house.height * k
    to_scene = lambda x, y: (hx + (x - tx0) * k, hy + (y - ty0) * k)  # noqa: E731
    geo['house'] = {'x': rnd(hx), 'y': rnd(hy), 'w': HOUSE_W, 'h': rnd(house.height * k)}
    geo['windows'] = []
    for date, r in zip(DAYS, holes):
        x, y = to_scene(r.x, r.y)
        geo['windows'].append({'date': date, 'x': rnd(x), 'y': rnd(y), 'w': rnd(r.w * k), 'h': rnd(r.h * k), 'wide': r.wide})
    a = np.array(house_src).astype(int)
    red = (a[..., 0] > 170) & (a[..., 1] < 70) & (a[..., 2] < 70) & (a[..., 3] > 200)
    red[int(house_src.height * 0.35):, :] = False
    plate = max(components(red, 500), key=lambda c: c[4])
    sx0, sy0 = to_scene(plate[0], plate[1])
    sx1, sy1 = to_scene(plate[2] + 1, plate[3] + 1)
    geo['sign'] = {'x': rnd(sx0), 'y': rnd(sy0), 'w': rnd(sx1 - sx0), 'h': rnd(sy1 - sy0)}
    cx, cy = to_scene(*CHIMNEY_IN_HOUSE)
    geo['chimney'] = {'x': rnd(cx), 'y': rnd(cy)}
    sizes['house.webp'] = save_webp(house, 'house.webp', HOUSE_W)

    # Интерьеры: обычный — центр 1.12:1, витрина — центральная полоса 6:1.
    reg = geo['windows'][0]
    wide = next(w for w in geo['windows'] if w['wide'])
    inter = job_image('interior').convert('RGB')
    cw = round(inter.height * 1.12)
    inter = inter.crop(((inter.width - cw) // 2, 0, (inter.width + cw) // 2, inter.height))
    sizes['interior.webp'] = save_webp(inter, 'interior.webp', reg['w'], quality=80)
    iw = job_image('interior_wide').convert('RGB')
    bh = round(iw.width / 6)
    iw = iw.crop((0, (iw.height - bh) // 2, iw.width, (iw.height + bh) // 2))
    sizes['interior-wide.webp'] = save_webp(iw, 'interior-wide.webp', wide['w'], quality=80)

    # Ставни: 4 ячейки (красная Л/П, зелёная Л/П) и длинные ставни витрины (Л/П).
    half = reg['w'] / 2
    for img, name in zip(cells(job_image('shutters'), 4, 1), ['shutter-red-l', 'shutter-red-r', 'shutter-green-l', 'shutter-green-r']):
        sizes[f'{name}.webp'] = save_webp(img, f'{name}.webp', half)
    for img, name in zip(cells(job_image('showcase'), 1, 2), ['shutter-wide-l', 'shutter-wide-r']):
        sizes[f'{name}.webp'] = save_webp(img, f'{name}.webp', wide['w'] / 2)

    # Снеговик.
    snowman = trim(clean_alpha(job_image('snowman')))[0]
    sw = snowman.width * SNOWMAN_H / snowman.height
    geo['snowman'] = {'x': SNOWMAN_LEFT, 'y': SNOWMAN_BOTTOM - SNOWMAN_H, 'w': rnd(sw), 'h': SNOWMAN_H}
    sizes['snowman.webp'] = save_webp(snowman, 'snowman.webp', sw)

    # Ящик, флажок, письмо — из листа 3×1; ось флажка совмещается с кнопкой на боку ящика.
    sheet = clean_alpha(job_image('mailbox'))
    cw3 = sheet.width // 3
    box, (bx0, by0, _, _) = trim(sheet.crop((0, 0, cw3, sheet.height)))
    flag, (fx0, fy0, _, _) = trim(sheet.crop((cw3, 0, 2 * cw3, sheet.height)))
    letter = trim(sheet.crop((2 * cw3, 0, 3 * cw3, sheet.height)))[0]
    mk = MAILBOX_H / box.height
    mx, my = MAILBOX_CX - box.width * mk / 2, MAILBOX_BOTTOM - MAILBOX_H
    knob = (mx + (MAILBOX_KNOB_IN_SHEET[0] - bx0) * mk, my + (MAILBOX_KNOB_IN_SHEET[1] - by0) * mk)
    pivot_in_flag = (FLAG_PIVOT_IN_SHEET[0] - cw3 - fx0, FLAG_PIVOT_IN_SHEET[1] - fy0)
    geo['mailbox'] = {
        'x': rnd(mx), 'y': rnd(my), 'w': rnd(box.width * mk), 'h': MAILBOX_H,
        'flag': {'x': rnd(knob[0] - pivot_in_flag[0] * mk), 'y': rnd(knob[1] - pivot_in_flag[1] * mk), 'w': rnd(flag.width * mk), 'h': rnd(flag.height * mk),
                 'pivotX': rnd(pivot_in_flag[0] * mk), 'pivotY': rnd(pivot_in_flag[1] * mk)},
        'letter': {'w': rnd(letter.width * mk * 0.55), 'h': rnd(letter.height * mk * 0.55)},
    }
    sizes['mailbox.webp'] = save_webp(box, 'mailbox.webp', box.width * mk)
    sizes['mailbox-flag.webp'] = save_webp(flag, 'mailbox-flag.webp', flag.width * mk)
    sizes['letter.webp'] = save_webp(letter, 'letter.webp', letter.width * mk * 0.55 * 2)

    # Руководители групп гуляют перед домом.
    geo['leaders'] = []
    for n, job in sorted(LEADERS.items()):
        fig, entry = leader_figure(job_asset(job), n)
        sizes[entry['src']] = save_webp(fig, entry['src'], entry['w'] * FIGURE_MAX_SCALE)
        geo['leaders'].append(entry)

    with open(GEOMETRY, 'w', encoding='utf-8') as f:
        json.dump(geo, f, ensure_ascii=False, indent=1)
    total = sum(sizes.values())
    for name, size in sizes.items():
        print(f'{name:24} {size / 1024:7.1f} КБ')
    print(f'{"всего":24} {total / 1024:7.1f} КБ  ({total / 1024 / 1024:.2f} МБ)')
    print(f'окон в geometry.json: {len(geo["windows"])}')
    if total > 3 * 1024 * 1024:
        sys.exit('Сцена тяжелее 3 МБ — уменьшите качество или размеры.')


if __name__ == '__main__':
    main()
