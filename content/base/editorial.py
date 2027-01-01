"""Типографика и согласование числа с падежом в вариативных заготовках."""
import re
NUM='0123456789'
SUB=str.maketrans(NUM,'₀₁₂₃₄₅₆₇₈₉')
SUP=str.maketrans(NUM+'−+-x()','⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺⁻ˣ⁽⁾')
def grade(n):
    n=abs(int(n))
    if n%100 in (11,12,13,14):return 2
    return 0 if n%10==1 else 1 if n%10 in (2,3,4) else 2
forms={
'плакатов':('плакат','плаката'),'штук':('штука','штуки'),'очков':('очко','очка'),'замен':('замена','замены'),
'вопросов':('вопрос','вопроса'),'деталей':('деталь','детали'),'флажков':('флажок','флажка'),
'минут':('минуту','минуты'),'билетов':('билет','билета'),'мест':('место','места'),
'рядов':('ряд','ряда'),'автобусов':('автобус','автобуса'),'человек':('человек','человека'),
'бусин':('бусина','бусины'),'элементов':('элемент','элемента'),'раз':('раз','раза'),'клеток':('клетку','клетки'),
'ящиков':('ящик','ящика'),'тетрадей':('тетрадь','тетради'),'карандашей':('карандаш','карандаша'),
'решений':('решение','решения'),'долей':('доля','доли')}
def agree(m):
    n,w=m.groups()
    if any(m.string[:m.start()].endswith(x) for x in ('из ','менее ','более ','на ','свыше ')) and w not in ('клеток','минут'):return m[0]
    if w=='минут' and not m.string[:m.start()].endswith('работала '):return f'{n} мин'
    if w=='клеток' and not m.string[:m.start()].endswith('на '):return m[0]
    return n+' '+(*forms[w],w)[grade(n)]
def clean(s):
    if not isinstance(s,str): return s
    if '$' in s:
        parts=s.strip().split('$')
        assert len(parts)%2==1,s
        return '$'.join(raw if j%2 else prettify(raw) for j,raw in enumerate(parts))
    return prettify(s.strip())
def prettify(s):
    s=s.replace('Sₒₛₙ · h','S · h (S — площадь основания)').replace('Sₒₛₙ =','S =')
    s=s.replace('log₀․₅',r'$\log_{0{,}5}$').replace('log₀,₅',r'$\log_{0{,}5}$')
    s=re.sub(r'log_(\d+)',lambda m:'log'+m[1].translate(SUB),s)
    s=re.sub(r'\^\(([0-9x −+\-]+)\)',lambda m:m[1].replace(' ','').translate(SUP),s)
    s=re.sub(r'\^([−\-]?\d+|x)',lambda m:m[1].translate(SUP),s)
    return s
def auto(s):
    s=clean(s)
    s=re.sub(r'(?<![\d,])(\d+) ('+'|'.join(forms)+r')\b',agree,s)
    return s
