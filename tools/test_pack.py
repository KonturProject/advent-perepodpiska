"""Тесты упаковщика картинок: python tools/test_pack.py (pytest не нужен; с ним тоже работает)."""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import pack  # noqa: E402

MAGENTA = (230, 25, 222, 255)
WOOD = (200, 140, 60, 255)


def facade(rects):
    """Синтетический фасад 400×300: дерево и маджента-проёмы в заданных прямоугольниках (x, y, w, h)."""
    img = Image.new('RGBA', (400, 300), WOOD)
    px = img.load()
    for x, y, w, h in rects:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                px[xx, yy] = MAGENTA
    return img


GRID = [(20 + 70 * c, 20, 50, 40) for c in range(5)] + [(20 + 70 * c, 90, 50, 40) for c in range(5)] + [(20, 160, 50, 44), (90, 164, 260, 40)]


def test_find_windows_returns_12_in_calendar_order_and_wide_last():
    rects = pack.find_windows(facade(GRID))
    assert len(rects) == 12
    assert [(r.x, r.y, r.w, r.h) for r in rects[:5]] == [(20, 20, 50, 40), (90, 20, 50, 40), (160, 20, 50, 40), (230, 20, 50, 40), (300, 20, 50, 40)]
    assert (rects[5].x, rects[5].y) == (20, 90)
    assert (rects[10].x, rects[10].y, rects[10].w, rects[10].h) == (20, 160, 50, 44)
    assert (rects[11].x, rects[11].y, rects[11].w, rects[11].h) == (90, 164, 260, 40)
    assert [r.wide for r in rects] == [False] * 11 + [True]


def test_find_windows_rejects_wrong_count():
    try:
        pack.find_windows(facade(GRID[:11]))
    except ValueError as err:
        assert str(err) == 'ожидалось 12 проёмов, найдено 11'
    else:
        raise AssertionError('нет ошибки на 11 проёмах')


def test_find_windows_ignores_specks():
    img = facade(GRID)
    img.putpixel((395, 295), MAGENTA)
    assert len(pack.find_windows(img)) == 12


def test_key_out_magenta_makes_holes_transparent_and_keeps_wood():
    out = np.array(pack.key_out_magenta(facade(GRID)))
    assert out[30, 30, 3] == 0          # внутри проёма
    assert out[10, 10, 3] == 255        # дерево
    assert tuple(out[10, 10, :3]) == WOOD[:3]



def test_leader_figure_trims_to_one_height_and_names_by_number():
    sheet = Image.new('RGBA', (300, 500), (0, 0, 0, 0))
    sheet.paste(Image.new('RGBA', (60, 236), (40, 90, 200, 255)), (100, 200))
    img, fig = pack.leader_figure(sheet, 3)
    assert img.size == (60, 236)
    assert fig == {'src': 'rg-03.webp', 'w': 30.0, 'h': pack.FIGURE_H}


def test_leader_figure_without_alpha_is_rejected():
    try:
        pack.leader_figure(Image.new('RGB', (300, 500), (255, 255, 255)), 1)
    except ValueError as err:
        assert 'прозрачн' in str(err)
    else:
        raise AssertionError('непрозрачный лист должен отклоняться')

if __name__ == '__main__':
    tests = [(name, fn) for name, fn in sorted(globals().items()) if name.startswith('test_')]
    failed = 0
    for name, fn in tests:
        try:
            fn()
            print('ok  ', name)
        except Exception as err:  # noqa: BLE001
            failed += 1
            print('FAIL', name, '-', type(err).__name__, err)
    print(f'{len(tests) - failed} passed, {failed} failed')
    sys.exit(1 if failed else 0)
