"""Motor paketi içindeki ikili dosyaların ve veri klasörlerinin yolları.

Sürücü paketin kendi Python'uyla çalıştığı için sys.prefix paket köküdür.
conda düzeni: Windows'ta ikililer Library/bin, diğerlerinde bin altında.
"""
import json
import os
import sys

PREFIX = sys.prefix
IS_WIN = os.name == 'nt'


# Windows'ta xtb için paketin molview-xtb klasöründeki resmi Windows yapısı kullanılır
# (conda-forge Windows yapısı ilk adımda çöküyor; bkz. .github/workflows/engines.yml).
OWN = {'xtb': os.path.join(PREFIX, 'molview-xtb')}


def bin_path(name):
    cands = []
    if IS_WIN and name in OWN:
        cands.append(os.path.join(OWN[name], 'bin', name + '.exe'))
    if IS_WIN:
        cands += [os.path.join(PREFIX, 'Library', 'bin', name + '.exe'), os.path.join(PREFIX, 'Scripts', name + '.exe'),
                  os.path.join(PREFIX, name + '.exe')]
    else:
        cands.append(os.path.join(PREFIX, 'bin', name))
    for c in cands:
        if os.path.isfile(c):
            return c
    return None


def lib_path(name):
    """Paylaşımlı kitaplık (Linux ve Mac paketlerinde bulunur). Windows'ta yok: program çağrılır."""
    if IS_WIN:
        return None
    p = os.path.join(PREFIX, 'lib', 'lib' + name + ('.dylib' if sys.platform == 'darwin' else '.so'))
    return p if os.path.isfile(p) else None


def share_dir(name):
    own = [os.path.join(OWN[name], 'share', name)] if IS_WIN and name in OWN else []
    for c in own + ([os.path.join(PREFIX, 'Library', 'share', name)] if IS_WIN else []) + [os.path.join(PREFIX, 'share', name)]:
        if os.path.isdir(c):
            return c
    return None


def pack_info():
    """CI'ın paket köküne yazdığı molview-pack.json ({packVersion, platform, built}); yoksa boş."""
    p = os.path.join(PREFIX, 'molview-pack.json')
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def child_env(threads=1):
    """Motor ikilileri (xtb, mopac) için ortam: iş parçacığı ve parametre klasörleri."""
    env = dict(os.environ)
    t = str(max(1, int(threads)))
    env.update({'OMP_NUM_THREADS': t + ',1', 'OPENBLAS_NUM_THREADS': '1', 'MKL_NUM_THREADS': '1',
                'OMP_STACKSIZE': '1G', 'OMP_MAX_ACTIVE_LEVELS': '1'})
    xp = share_dir('xtb')
    if xp:
        env['XTBPATH'] = xp
    return env
