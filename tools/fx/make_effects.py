"""Descreve os efeitos do jogo e grava os projetos do Effekseer (.efkproj), que também abrem no editor do Effekseer.
Uso: python3 make_effects.py PASTA   (a pasta precisa ter fire.png, smoke.png e atlas.png)
Medidas em metros e quadros (60 por segundo). O eixo +Y é "para fora": para cima na explosão, a frente do cano no
disparo e a normal da parede no impacto. Quem toca o efeito gira ele para a direção certa."""
import sys, os
from xml.sax.saxutils import escape

out = sys.argv[1]
def xml(tag, v):
    if v is None: return ''
    if isinstance(v, dict): return f'<{tag}>' + ''.join(xml(k, x) for k, x in v.items()) + f'</{tag}>'
    if isinstance(v, list): return f'<{tag}>' + ''.join(v) + f'</{tag}>'
    if isinstance(v, bool): v = 'True' if v else 'False'
    if isinstance(v, float): v = f'{v:.6g}'
    return f'<{tag}>{escape(str(v))}</{tag}>'

def rnd(a, b=None):            # valor entre a e b
    b = a if b is None else b
    return {'Center': (a + b) / 2, 'Max': max(a, b), 'Min': min(a, b)}
def irnd(a, b=None):
    b = a if b is None else b
    return {'Center': (a + b) // 2, 'Max': b, 'Min': a}
def vec(x, y, z):              # cada eixo: número ou (min, max)
    f = lambda q: rnd(*q) if isinstance(q, tuple) else rnd(q)
    return {'X': f(x), 'Y': f(y), 'Z': f(z)}
def rgba(c): return dict(zip('RGBA', c))
def crnd(c, d=None):
    d = d or c
    return {k: irnd(min(a, b), max(a, b)) for k, a, b in zip('RGBA', c, d)}

CELL = {k: (i % 4 * 128, i // 4 * 128) for i, k in enumerate(['glow', 'flash', 'ring', 'streak', 'chunk', 'plume', 'dust', 'flame'])}

def node(name, n, life, size, tex, color, color2=None, *, add=False, over=1, delay=0, size2=None, grow=(20, -30), pos=None, sphere=None, circle=None,
         vel=None, acc=None, drag=0, gravity=0, spin=None, turn=None, board=3, fade_in=0, fade_out=None, stretch=1, prio=0, lerp=True, ramp=(0, 0), flat=False):
    """uma camada do efeito
    n: quantas partículas; over: em quantos quadros elas nascem; size/size2: tamanho no início e no fim;
    board: 3 vira para a câmera, 4 acompanha a direção do movimento, 2 fixo no espaço"""
    sz = size if isinstance(size, tuple) else (size, size)
    s2 = sz if size2 is None else size2 if isinstance(size2, tuple) else (size2, size2)
    common = {'MaxGeneration': {'Value': n}, 'LocationEffectType': 1, 'RotationEffectType': 1, 'ScaleEffectType': 1,
              'Life': irnd(*life) if isinstance(life, tuple) else irnd(life),
              'Generation': {'GenerationTime': rnd(max(over / n, .00002)), 'GenerationTimeOffset': rnd(delay)}}
    d = {'CommonValues': common}
    if vel or acc or pos:
        d['LocationValues'] = {'Type': 1, 'PVA': {'Location': vec(*(pos or (0, 0, 0))), 'Velocity': vec(*(vel or (0, 0, 0))), 'Acceleration': vec(*(acc or (0, 0, 0)))}}
    if sphere: d['GenerationLocationValues'] = {'EffectsRotation': True, 'Type': 1, 'Sphere': {'Radius': rnd(*sphere['r']), 'RotationX': rnd(*sphere.get('x', (0, 360))), 'RotationY': rnd(*sphere.get('y', (0, 360)))}}
    if circle: d['GenerationLocationValues'] = {'EffectsRotation': True, 'Type': 3, 'Circle': {'AxisDirection': 1, 'Radius': rnd(*circle)}}
    if spin or turn or flat:
        d['RotationValues'] = {'Type': 1, 'PVA': {'Rotation': vec(-90 if flat else 0, 0, turn or 0), 'Velocity': vec(0, 0, spin or 0)}}
    # o tamanho muda com aceleração suave: explode rápido e desacelera
    q = lambda v: vec((v[0], v[1]), 0, 0)['X']
    d['ScalingValues'] = {'Type': 2, 'Easing': {'Start': {'X': q(sz), 'Y': {k: x * stretch for k, x in q(sz).items()}, 'Z': rnd(1)}, 'End': {'X': q(s2), 'Y': {k: x * stretch for k, x in q(s2).items()}, 'Z': rnd(1)}, 'StartSpeed': grow[0], 'EndSpeed': grow[1]}}
    fields = []
    if drag: fields.append({'Type': 7, 'Power': drag})
    if gravity: fields.append({'Type': 8, 'Gravity': {'Gravity': {'X': 0, 'Y': -gravity, 'Z': 0}}})
    if fields: d['LocationAbsValues'] = {f'LocalForceField{i + 1}': f for i, f in enumerate(fields)}
    r = {'AlphaBlend': 2 if add else 1, 'ZTest': True, 'ZWrite': False, 'Wrap': 1}
    if fade_in: r |= {'FadeInType': 1, 'FadeIn': {'Frame': fade_in}}
    if fade_out: r |= {'FadeOutType': 1, 'FadeOut': {'Frame': fade_out, 'StartSpeed': ramp[0], 'EndSpeed': ramp[1]}}
    if tex == 'fire':
        L = life[0] if isinstance(life, tuple) else life
        r |= {'ColorTexture': 'fire.png', 'UV': 2, 'UVAnimation': {'AnimationParams': {'Start': {'X': 0, 'Y': 0}, 'Size': {'X': 256, 'Y': 256}, 'FrameLength': {'Value': max(1, L // 16)}, 'FrameCountX': 4, 'FrameCountY': 4, 'LoopType': 0, 'StartSheet': irnd(0, 2)}, 'FlipbookInterpolationType': 1 if lerp else 0}}
    elif tex == 'smoke':       # cada partícula sorteia uma das 4 nuvens e fica nela
        r |= {'ColorTexture': 'smoke.png', 'UV': 2, 'UVAnimation': {'AnimationParams': {'Start': {'X': 0, 'Y': 0}, 'Size': {'X': 256, 'Y': 256}, 'FrameLength': {'Value': 1000}, 'FrameCountX': 2, 'FrameCountY': 2, 'LoopType': 0, 'StartSheet': irnd(0, 3)}}}
    else:
        x, y = CELL[tex]; r |= {'ColorTexture': 'atlas.png', 'UV': 1, 'UVFixed': {'Start': {'X': x + 1, 'Y': y + 1}, 'Size': {'X': 126, 'Y': 126}}}
    d['RendererCommonValues'] = r
    if isinstance(color, list): col = {'Type': 2, 'Easing': {'Start': crnd(color[0]), 'End': crnd(color[1])}}
    elif color2: col = {'Type': 1, 'Random': crnd(color, color2)}
    else: col = {'Type': 0, 'Fixed': rgba(color)}
    d['DrawingValues'] = {'Type': 2, 'ColorAll': col, 'Sprite': {'Billboard': board}}
    if prio: d['DepthValues'] = {'DrawingPriority': prio}
    d['Name'] = name
    return xml('Node', d)

def effect(name, nodes, end=240):
    root = xml('Root', {'Name': 'Root', 'Children': nodes})
    doc = f'<?xml version="1.0" encoding="utf-8"?>\n<EffekseerProject>{root}<ToolVersion>1.80</ToolVersion><Version>3</Version><StartFrame>0</StartFrame><EndFrame>{end}</EndFrame><IsLoop>False</IsLoop></EffekseerProject>'
    open(os.path.join(out, name + '.efkproj'), 'w', encoding='utf-8').write(doc)

ANY = (0, 360)
def explosion(name, k, smoke=True):
    """k = quantidade de partículas (1 = completa, menos = celular fraco)"""
    c = lambda n: max(1, round(n * k))
    effect(name, [n for n in [
        smoke and node('fumaca escura', c(9), (120, 180), (1.6, 2.3), 'smoke', (66, 60, 56, 205), (104, 96, 88, 235), over=12, delay=14, size2=(3.8, 5.4), pos=((-.7, .7), (.9, 1.9), (-.7, .7)), vel=((-.016, .016), (.012, .034), (-.016, .016)), drag=.012, turn=ANY, spin=(-.35, .35), fade_in=20, fade_out=100, prio=-3),
        node('bola de fogo', c(10), (56, 74), (1.5, 2.3), 'fire', (255, 255, 255, 255), over=4, size2=(3.7, 5.0), pos=((-.7, .7), (.5, 1.5), (-.7, .7)), vel=((-.045, .045), (.012, .055), (-.045, .045)), drag=.045, turn=ANY, spin=(-.6, .6), fade_out=18),
        node('labaredas', c(8), (36, 50), (.7, 1.1), 'fire', (255, 246, 232, 255), over=3, delay=1, size2=(1.7, 2.6), pos=((-.4, .4), (.4, 1.0), (-.4, .4)), vel=((-.15, .15), (.05, .15), (-.15, .15)), drag=.06, gravity=.002, turn=ANY, spin=(-2, 2), fade_out=12, prio=1),
        node('clarao', 1, 9, 2.2, 'glow', (255, 206, 130, 235), add=True, pos=(0, .7, 0), size2=9.5, fade_out=8, prio=4),
        node('nucleo', 1, 6, 1.6, 'flash', (255, 244, 214, 255), add=True, pos=(0, .7, 0), size2=5.2, turn=ANY, fade_out=5, prio=5),
        node('onda de choque', 1, 14, .8, 'ring', (255, 226, 180, 38), add=True, size2=9.5, grow=(30, -30), fade_out=13, prio=3),
        node('faiscas', c(34), (22, 52), (.05, .10), 'streak', (255, 206, 120, 255), (255, 150, 56, 255), add=True, over=2, size2=.015, stretch=8, board=4, sphere={'r': (.1, .4)}, vel=((-.30, .30), (.04, .40), (-.30, .30)), drag=.035, gravity=.0065, fade_out=14, prio=2),
        node('estilhacos', c(12), (48, 80), (.05, .13), 'chunk', (44, 38, 34, 255), (78, 68, 58, 255), over=2, vel=((-.17, .17), (.09, .27), (-.17, .17)), drag=.012, gravity=.0062, turn=ANY, spin=(-14, 14), fade_out=8, prio=1),
        node('brasas', c(14), (70, 140), (.03, .06), 'glow', [(255, 190, 90, 255), (255, 70, 20, 0)], add=True, over=14, delay=6, sphere={'r': (.3, 1.3)}, vel=((-.03, .03), (.012, .055), (-.03, .03)), drag=.015, prio=2),
    ] if n])

explosion('explosion', 1); explosion('explosion_lite', .5)
# poeira rente ao chão: só quando a granada estoura perto dele
def ground(name, k):
    c = lambda n: max(1, round(n * k))
    effect(name, [
        node('poeira', c(16), (60, 105), (.7, 1.1), 'smoke', (150, 134, 110, 120), (186, 170, 144, 160), over=3, size2=(2.0, 3.0), pos=(0, (.3, .6), 0), circle=(.5, 1.0), vel=((-.10, .10), (.006, .02), (-.10, .10)), drag=.055, turn=ANY, spin=(-.4, .4), fade_in=4, fade_out=55, prio=-2),
        node('terra', c(8), (30, 48), (.5, .8), 'dust', (92, 78, 62, 225), (128, 110, 88, 245), over=2, delay=2, size2=(1.3, 2.0), pos=(0, .4, 0), vel=((-.09, .09), (.08, .17), (-.09, .09)), drag=.05, gravity=.005, turn=ANY, spin=(-3, 3), fade_out=24, prio=-1),
        node('luz no chao', 1, 16, 4, 'glow', (255, 160, 70, 150), add=True, size2=13, pos=(0, .05, 0), flat=True, board=2, grow=(30, -30), fade_out=14, prio=-3),
        node('anel', 1, 20, 1.0, 'ring', (255, 236, 206, 150), size2=11, pos=(0, .06, 0), flat=True, board=2, grow=(30, -30), fade_out=18, prio=-2),
    ])
ground('ground', 1); ground('ground_lite', .5)

effect('impact', [       # tiro em parede, chão, madeira…
    node('estalo', 1, 4, .34, 'flash', (255, 220, 150, 235), add=True, size2=.12, turn=ANY, fade_out=3, prio=3),
    node('faiscas', 9, (9, 24), (.012, .024), 'streak', (255, 220, 140, 255), (255, 160, 70, 255), add=True, size2=.004, stretch=9, board=4, vel=((-.055, .055), (.03, .13), (-.055, .055)), drag=.04, gravity=.0045, fade_out=8, prio=2),
    node('jato', 3, (20, 34), (.10, .16), 'plume', (188, 176, 156, 190), (214, 204, 186, 220), size2=(.30, .46), stretch=1.7, board=4, vel=((-.012, .012), (.018, .034), (-.012, .012)), drag=.07, fade_out=20, prio=1),
    node('poeira', 4, (34, 62), (.10, .18), 'smoke', (178, 168, 150, 130), (206, 196, 178, 165), over=3, size2=(.45, .75), vel=((-.010, .010), (.006, .024), (-.010, .010)), drag=.05, turn=ANY, spin=(-.8, .8), fade_in=2, fade_out=36),
    node('lascas', 6, (22, 40), (.012, .03), 'chunk', (104, 96, 84, 255), (150, 140, 124, 255), vel=((-.035, .035), (.03, .085), (-.035, .035)), gravity=.005, turn=ANY, spin=(-16, 16), fade_out=6, prio=1),
], 80)
effect('impact_lite', [
    node('estalo', 1, 4, .32, 'flash', (255, 220, 150, 235), add=True, size2=.12, turn=ANY, fade_out=3, prio=3),
    node('faiscas', 4, (9, 20), (.014, .024), 'streak', (255, 220, 140, 255), (255, 160, 70, 255), add=True, size2=.004, stretch=9, board=4, vel=((-.055, .055), (.03, .13), (-.055, .055)), drag=.04, gravity=.0045, fade_out=8, prio=2),
    node('poeira', 2, (28, 44), (.12, .2), 'smoke', (178, 168, 150, 140), (206, 196, 178, 170), size2=(.45, .7), vel=((-.010, .010), (.008, .024), (-.010, .010)), drag=.05, turn=ANY, fade_in=2, fade_out=28),
], 60)
# acerto em jogador: estilhaço dourado de energia, sem sangue
effect('hit', [
    node('brilho', 1, 8, .16, 'glow', (255, 205, 110, 230), add=True, size2=.62, fade_out=7, prio=1),
    node('estalo', 1, 6, .20, 'flash', (255, 240, 205, 255), add=True, size2=.56, turn=ANY, fade_out=5, prio=3),
    node('anel', 1, 11, .10, 'ring', (255, 206, 120, 80), add=True, size2=.72, grow=(30, -30), fade_out=10, prio=2),
    node('faiscas', 12, (10, 26), (.014, .03), 'streak', (255, 224, 150, 255), (255, 178, 70, 255), add=True, size2=.004, stretch=7, board=4, sphere={'r': (.02, .06)}, vel=((-.06, .06), (-.01, .09), (-.06, .06)), drag=.05, gravity=.003, fade_out=9, prio=2),
], 40)
# disparo visto de fora (adversários), com a frente do cano em +Y
effect('muzzle', [
    node('clarao', 1, 4, .45, 'glow', (255, 186, 98, 235), add=True, size2=.80, fade_out=3, prio=1),
    node('estrela', 1, 3, .42, 'flash', (255, 226, 160, 255), add=True, size2=.56, turn=ANY, fade_out=2, prio=3),
    node('lingua', 2, 4, (.14, .19), 'plume', (255, 206, 124, 255), (255, 160, 70, 255), add=True, size2=(.10, .15), stretch=2.4, board=4, pos=(0, .15, 0), vel=(0, (.02, .035), 0), fade_out=3, prio=2),
    node('fumaca', 2, (18, 30), (.06, .10), 'smoke', (205, 200, 192, 80), (225, 222, 215, 110), size2=(.26, .40), vel=((-.004, .004), (.012, .03), (-.004, .004)), drag=.06, turn=ANY, fade_in=2, fade_out=18),
], 40)
# disparo da própria arma, em primeira pessoa: pequeno e curto, para não tapar a mira
def view(name, s, sparks, smoke):
    effect(name, [n for n in [
        node('clarao', 1, 3, .15 * s, 'glow', (255, 178, 88, 225), add=True, size2=.27 * s, fade_out=2, prio=1),
        node('estrela', 1, 3, .14 * s, 'flash', (255, 226, 164, 245), add=True, size2=.21 * s, turn=ANY, fade_out=2, prio=3),
        node('lingua', 2, 3, (.045 * s, .06 * s), 'plume', (255, 206, 124, 235), (255, 160, 70, 235), add=True, size2=(.035 * s, .05 * s), stretch=2.6, board=4, pos=(0, .05 * s, 0), vel=(0, .006, 0), fade_out=2, prio=2),
        sparks and node('faiscas', sparks, (5, 13), (.0025, .0045), 'streak', (255, 224, 150, 255), (255, 170, 80, 255), add=True, size2=.001, stretch=9, board=4, vel=((-.009, .009), (.014, .040), (-.007, .010)), gravity=.0008, fade_out=5, prio=2),
        smoke and node('fumaca', smoke, (18, 34), (.02, .03), 'smoke', (212, 208, 200, 46), (228, 224, 218, 70), size2=(.08, .13), vel=((-.0012, .0012), (.004, .008), (-.0012, .0012)), acc=(0, 0, 0), drag=.05, turn=ANY, fade_in=3, fade_out=20),
    ] if n], 40)
view('view_small', .85, 4, 1); view('view_auto', 1, 5, 1); view('view_heavy', 1.35, 9, 3); view('view_lite', .8, 0, 0)
