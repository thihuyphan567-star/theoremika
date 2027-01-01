"""Независимый пересчёт коротких ответов профиля по готовым условиям.

Запуск: python3 -B content/profile/verify_geometry.py
Нужна только стандартная библиотека Python 3.10+. Данные читаются из
course.json, без импорта генераторов, моделей решений или их параметров.
Проверяются выбранные семейства геометрии, тригонометрии, графиков и анализа.
Текст каждого условия и график при наличии разбираются отдельно от ключа.
Форма записи изданных задач существенна: после её изменения нужен повторный
разбор. Это не символьный решатель произвольной задачи.
"""
import json
import math
import re
from fractions import Fraction as F
from pathlib import Path

FAMILIES = ('solid-', 'tri-', 'quad-', 'vec-', 'circle-', 'der-', 'func-', 'int-', 'extr-', 'trig-', 'chart-')


def number(x):
    return F(x.replace('−', '-').replace(',', '.'))


def parse(q):
    p = q['prompt']
    k = q['familyId']
    n = list(map(number, re.findall('[−-]?[0-9]+(?:[.,][0-9]+)?', p)))
    pairs = [(number(x), number(y)) for x, y in re.findall('\\(([−\\-0-9]+); ([−\\-0-9]+)\\)', p)]
    if q.get('figure'):
        diagrams = [[(x['x'], x['y']) for x in s['points']] for s in q['figure']['series']]
        if k == 'chart-two-vectors':
            a, b, c = pairs
            assert diagrams == [[a, b], [a, c]]
            return sum((b[i] - a[i]) * (c[i] - a[i]) for i in [0, 1])
        if k == 'chart-vector-sum':
            a, b, c, d = pairs
            assert diagrams == [[a, b], [c, d]]
            return sum((b[i] - a[i] + d[i] - c[i]) ** 2 for i in [0, 1])
        assert diagrams == [pairs]
    # Планиметрия: высоты, подобие и вписанные углы.
    if k == 'tri-right-incircle':
        a, b = n[-2:]
        return (a + b - math.hypot(a, b)) / 2
    if k == 'tri-isosceles-altitude':
        s, b = n
        return b * math.sqrt(s * s - b * b / 4) / 2
    if k == 'tri-cosine-law':
        a, b, c = n
        return a * a + b * b - 2 * a * b * math.cos(math.radians(c))
    if k == 'tri-similar-areas':
        a, b, c = n
        r = (a / (a + b)) ** 2
        return c * r / (1 - r) if 'MBCN' in p else c / r
    if k == 'tri-bisector-ratio':
        a, b, c = n
        assert abs(a - b) < c < a + b
        return c * a / (a + b)
    if k == 'tri-angle-area':
        a, b, c = n
        return a * b * math.sin(math.radians(c)) / 2
    if k == 'tri-high-foot':
        h, b, a = n
        return abs(b - a) * h / 2
    if k == 'quad-trapezoid-midline':
        a, b = n
        return b / a
    if k == 'quad-parallelogram-height':
        a, b, h = n
        assert h <= min(a, b)
        return h * max(a, b) / min(a, b)
    if k == 'quad-rhombus':
        m, d = n
        return math.sqrt(m * m / 4 - d * d)
    if k == 'circle-chord-angle':
        a, = n
        assert 0 < a < 180
        return a / 2 if 'большей' in p else (360 - a) / 2
    if k == 'circle-chords-product':
        a, b, c = n
        return a * b / c
    if k == 'circle-power':
        a, b = n
        return math.sqrt(a * (a + b)) if 'Найдите PT' in p else a * a / b - b
    if k == 'circle-cyclic-angle':
        a, = n
        return (180 - a) / 2
    if k == 'circle-chord-distance':
        r, b = n
        return math.sqrt(r * r - b * b / 4)

    # Векторы и тела.
    if k == 'vec-dot':
        a, b, c, d = n
        return a * c + b * d
    if k == 'vec-displacement-length':
        a, b, c, d = n
        return math.hypot(c - a, d - b)
    if k == 'vec-angle-dot':
        if 'a + b' in p:
            g, a, b = n
            return a * a + a * b * math.cos(math.radians(g))
        a, b, g = n
        return a * b * math.cos(math.radians(g)) - b * b
    if k == 'vec-perpendicular':
        a, b, c = n[-3:]
        return -a * c / b + (n[0] if 'm −' in p else 0)
    if k == 'vec-linear-norm':
        a, b, c, d, u = n
        return (u * a - c) ** 2 + (u * b - d) ** 2 if '2a − b' in p else (a + u * c) ** 2 + (b + u * d) ** 2
    if k == 'solid-diagonal':
        return math.sqrt(sum((x * x for x in n)))
    if k == 'solid-triangular-prism':
        a, b, h = n
        return h * (a + b + math.hypot(a, b))
    if k == 'solid-pyramid-slant':
        a, m = n[::-1] if p.startswith('Апофема') else n
        return a * a * math.sqrt(m * m - a * a / 4) / 3
    if k == 'solid-open-box':
        a, b, h = n
        return a * b + 2 * (a + b) * h
    if k == 'solid-prism-slice':
        a, b, h = n
        return math.hypot(a, b) * h
    if k == 'solid-rotation':
        d, h = n
        return (d * d - h * h) * h / 4
    if k == 'solid-cone-surface':
        h, r = n
        return r * math.hypot(h, r)
    if k == 'solid-scale-cone':
        v, = n
        return v * (F(2, 5) ** 3 if 'двух пятых' in p else 1 - F(1, 2) ** 3)
    if k == 'solid-sphere-section':
        r, d = n
        return r * r - d * d
    if k == 'solid-sphere-scale':
        return (n[0] / n[1]) ** 2

    # Восстановление функций и вычисления по графику.
    if k == 'func-line-reconstruct':
        a, b, c, d, t = n
        slope = (d - b) / (c - a)
        intercept = b - slope * a
        return (intercept + t) / (1 - slope) if 'абсциссу' in p else slope * t + intercept
    if k == 'func-parabola-vertex':
        h, k2, p2, q2, t = n
        u = (q2 - k2) / (p2 - h) ** 2
        return math.sqrt((t - k2) / u) + h if 'большем' in p else (t - h) ** 2 * u + k2
    if k == 'func-reciprocal-shift':
        if 'проходит' in p:
            z, x1, y1, x2, y2, t = n
            z = -z
        else:
            z, y1, x1, y2, x2, t = n
        k0 = (y1 - y2) / (1 / (x1 + z) - 1 / (x2 + z))
        b0 = y1 - k0 / (x1 + z)
        return k0 / (t + z) + b0
    if k == 'func-exp-scale':
        a, b, c, d, t = n[-5:]
        return b * float(d / b) ** float((t - a) / (c - a))
    if k == 'func-axis-zeros':
        a, b, c, d, t = n
        return a + (t - b) * (c - a) / (d - b)
    if k == 'der-tangent-points':
        (a, b), (c, d) = pairs
        return (d - b) / (c - a)
    if k == 'der-sign-chart':
        signs = [(x, y) for x, y in pairs if y]
        roots = [x0 - y0 * (x1 - x0) / (y1 - y0) for (x0, y0), (x1, y1) in zip(signs, signs[1:]) if y0 < 0 < y1]
        assert len(roots) == 1
        return roots[0]
    if k == 'der-polynomial':
        a, b, c, t = n
        return 3 * t * t - 2 * a * t + b
    if k == 'der-tangent-parallel':
        a, b, slope, d = n
        return (slope + a) / 2
    if k == 'der-tangent-intercept':
        t, x, y, v, k0 = n
        assert t == x == v
        return y - x * k0
    if k == 'int-area-piecewise':
        return n[-2] + sum((F((c - a) * (b + d), 2) for (a, b), (c, d) in zip(pairs, pairs[1:])))
    if k == 'int-find-constant':
        a, b, x, y, t = n
        return y + (t - x) * (b + a * (t + x) / 2)
    if k == 'int-geometric-area':
        z, a, b = n
        assert a < z < b
        return ((z - a) ** 2 + (b - z) ** 2) / 2
    if k == 'int-difference':
        return n[5] - n[3]
    if k == 'int-reverse-derivative':
        a, b, t = n
        return 3 * a * t * t - b

    # Экстремумы и тригонометрия.
    if k == 'extr-cubic-endpoints':
        k0, b, a, d = n
        return min((x ** 3 - k0 * x * x + b for x in (a, d, 0, 2 * k0 / 3) if a <= x <= d))
    if k == 'extr-logarithmic':
        if 'отрезке' in p:
            a, b, z, l, r = n
            x = b / a - z
            assert l <= x <= r
            return a * x - b * math.log(x + z)
        a, z = n
        return a - z
    if k == 'extr-exponential':
        a, b = n[-2:]
        scale = n[0] if len(n) == 3 else 1
        assert scale > 0
        return a - 1 if 'точку' in p else scale * math.exp(a - 1 + b)
    if k == 'extr-rational':
        c, a, b = n
        return max(a + c / a, b + c / b)
    if k == 'extr-rectangle':
        m, a = n
        u = min(m / 4, a)
        return u * (m / 2 - u)
    if k == 'trig-double-product':
        sin = n[0] / n[1] if 'второй' in p else n[0]
        return -2 * n[-2] * sin * math.sqrt(1 - sin * sin)
    if k == 'trig-sum':
        a, b, c, d, e = n
        assert b == d and c == e
        return a * math.sin(math.radians(b + c))
    if k == 'trig-pythagorean':
        a, b, u = n
        return u * (1 - (a / b) ** 2)
    if k == 'trig-cotangent':
        t, a = n
        return a / (1 + t * t)
    if k == 'trig-angle-reduction':
        a, t = n
        return a * math.cos(math.radians(t))
    raise NotImplementedError(k)


def verify():
    if not __debug__:
        raise RuntimeError('Запусти без -O, чтобы работали проверки совпадения исходных данных.')
    document = json.loads(Path(__file__).with_name('course.json').read_text(encoding='utf-8'))
    tested, figures, families, errors = 0, 0, set(), []
    for q in document['tasks']:
        if q['type'] != 'numeric' or not q['familyId'].startswith(FAMILIES):
            continue
        try:
            expected = parse(q)
            keys = list(map(number, q['answers']))
            if not keys or not all(math.isclose(expected, v, rel_tol=0, abs_tol=1e-8) for v in keys):
                raise ValueError(f'из условия: {expected}, в ключах: {keys}')
            tested += 1
            figures += int(bool(q.get('figure')))
            families.add(q['familyId'])
        except (ValueError, KeyError, TypeError, ArithmeticError, AssertionError, NotImplementedError) as err:
            errors.append(f"{q['id']} • {q['familyId']}: {type(err).__name__} {err} | {q['prompt']}")
    if not tested:
        errors.append('Нет проверенных условий')
    if errors:
        raise SystemExit('\n'.join(errors))
    print(f'Профиль: пересчитанные условия — {tested}, семейства — {len(families)}, графики по координатам — {figures}.')


if __name__ == '__main__':
    verify()
